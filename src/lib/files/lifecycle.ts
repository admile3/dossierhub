import "server-only";
import { createHash, randomBytes } from "node:crypto";
import {
  FieldValue,
  Timestamp,
  type DocumentReference,
} from "firebase-admin/firestore";
import { adminServices } from "@/lib/firebase/admin";
import {
  privateAttachmentBucket,
  attachmentPaths,
  removeAttachmentObjects,
} from "./storage";
import { AttachmentError, validateAttachmentBytes } from "./validate";
import { MAX_ATTACHMENT_BYTES } from "@/schemas/attachment";

export type AttachmentContext = {
  uid: string;
  recordId: string;
  id: string;
  ref: DocumentReference;
};
export function verifyMetadata(
  data: FirebaseFirestore.DocumentData | undefined,
  context: AttachmentContext,
) {
  if (
    !data ||
    data.ownerUid !== context.uid ||
    data.recordId !== context.recordId ||
    data.id !== context.id ||
    data.schemaVersion !== 1
  )
    throw new AttachmentError(404, "Attachment not found.");
  return data;
}
type CleanupPrecondition = {
  state: string;
  operation: unknown;
  cleanupAfter: number;
};
export async function claimAttachment(
  context: AttachmentContext,
  target: "finalizing" | "deleting",
  cleanup?: CleanupPrecondition,
) {
  const operation = randomBytes(16).toString("hex");
  const data = await adminServices().db.runTransaction(async (transaction) => {
    const data = verifyMetadata(
      (await transaction.get(context.ref)).data(),
      context,
    );
    // Maintenance must not delete evidence finalized after its initial due-row read.
    // Check this in the SAME transaction that claims deletion, before any Storage calls.
    if (
      cleanup &&
      (data.state !== cleanup.state ||
        data.operation !== cleanup.operation ||
        data.cleanupAfter?.toMillis?.() !== cleanup.cleanupAfter ||
        cleanup.cleanupAfter > Date.now())
    )
      throw new AttachmentError(
        409,
        "The attachment changed; cleanup was deferred.",
      );
    if (data.state === "deleted")
      throw new AttachmentError(404, "Attachment not found.");
    if (
      ["finalizing", "deleting"].includes(data.state) &&
      data.leaseUntil.toMillis() > Date.now()
    )
      throw new AttachmentError(
        409,
        "An attachment operation is in progress. Please retry shortly.",
      );
    if (target === "finalizing" && data.state === "ready") return data;
    if (
      target === "finalizing" &&
      (data.state === "deleting" ||
        data.state === "failed" ||
        data.cleanupAfter.toMillis() <= Date.now())
    )
      throw new AttachmentError(
        409,
        "This upload cannot be completed. Delete it and upload again.",
      );
    transaction.update(context.ref, {
      state: target,
      operation,
      leaseUntil: Timestamp.fromMillis(Date.now() + 10 * 60 * 1000),
      updatedAt: FieldValue.serverTimestamp(),
      lastError: null,
      ...(target === "deleting"
        ? { cleanupAfter: Timestamp.fromMillis(Date.now() + 60 * 60 * 1000) }
        : {}),
    });
    return data;
  });
  return { operation, data };
}
async function finish(
  context: AttachmentContext,
  operation: string,
  fields: FirebaseFirestore.UpdateData<FirebaseFirestore.DocumentData>,
) {
  await adminServices().db.runTransaction(async (transaction) => {
    const data = verifyMetadata(
      (await transaction.get(context.ref)).data(),
      context,
    );
    if (data.operation !== operation)
      throw new AttachmentError(
        409,
        "The attachment changed. Refresh and try again.",
      );
    // An ambiguous response must not downgrade an already committed terminal state.
    if (data.state === "deleted" && fields.state !== "deleted") return;
    if (
      data.state === "ready" &&
      ["pending", "failed"].includes(String(fields.state))
    )
      return;
    transaction.update(context.ref, {
      ...fields,
      updatedAt: FieldValue.serverTimestamp(),
      leaseUntil: Timestamp.fromMillis(0),
    });
  });
}
export async function completeAttachment(context: AttachmentContext) {
  const { operation, data } = await claimAttachment(context, "finalizing");
  if (data.state === "ready") return { id: context.id };
  const paths = attachmentPaths(context.uid, context.recordId, context.id);
  try {
    const bucket = await privateAttachmentBucket();
    const final = bucket.file(paths.final);
    // A prior copy may have succeeded even when its response/Firestore commit failed.
    const [exists] = await final.exists();
    let candidate = final;
    if (!exists) candidate = bucket.file(paths.staging);
    const [metadata] = await candidate.getMetadata();
    if (metadata.contentEncoding)
      throw new AttachmentError(
        400,
        "Encoded uploads are not supported. Upload the original file.",
      );
    const size = Number(metadata.size);
    if (!Number.isSafeInteger(size) || size <= 0 || size > MAX_ATTACHMENT_BYTES)
      throw new AttachmentError(
        413,
        "The uploaded file exceeds 25 MB or is empty.",
      );
    if (size !== data.size)
      throw new AttachmentError(400, "The uploaded file size does not match.");
    const generation = String(metadata.generation);
    // Read and copy precisely the generation whose bytes were checked.
    const version = bucket.file(candidate.name, { generation });
    const [bytes] = await version.download({
      validation: "crc32c",
      decompress: false,
    });
    const mime = await validateAttachmentBytes(bytes, data.filename, data.size);
    if (!exists)
      await version.copy(final, {
        preconditionOpts: { ifGenerationMatch: 0 },
        contentType: mime,
        cacheControl: "private, no-store",
        contentDisposition: "attachment",
        metadata: { dossierhubAttachmentId: context.id },
      });
    const [stored] = await final.getMetadata();
    await finish(context, operation, {
      state: "ready",
      generation: String(stored.generation),
      mime,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      lastError: null,
    });
    // Staging cleanup is journaled by cleanupAfter; a still-valid POST policy can
    // recreate staging, so the delayed reconciler must run after policy expiry.
    return { id: context.id };
  } catch (error) {
    try {
      await finish(context, operation, {
        state: error instanceof AttachmentError ? "failed" : "pending",
        lastError:
          error instanceof AttachmentError
            ? error.message
            : "Upload verification was interrupted. Retry verification or delete this upload.",
      });
    } catch {
      throw new AttachmentError(
        503,
        "Upload status could not be saved. It remains tracked for recovery; refresh and retry after 10 minutes.",
      );
    }
    if (error instanceof AttachmentError) throw error;
    throw new AttachmentError(
      503,
      "Upload verification failed. Retry verification or delete this upload.",
    );
  }
}
export async function deleteAttachment(
  context: AttachmentContext,
  cleanup?: CleanupPrecondition,
) {
  const { operation } = await claimAttachment(context, "deleting", cleanup);
  try {
    const paths = attachmentPaths(context.uid, context.recordId, context.id);
    await removeAttachmentObjects(paths.base + "/");
    await removeAttachmentObjects(paths.staging);
    // Keep the tombstone so replayed staging uploads remain tracked until expiry.
    await finish(context, operation, {
      state: "deleted",
      lastError: null,
      filename: FieldValue.delete(),
      displayName: FieldValue.delete(),
      sha256: FieldValue.delete(),
      generation: FieldValue.delete(),
    });
    return { ok: true };
  } catch {
    try {
      await finish(context, operation, {
        state: "deleting",
        lastError:
          "Deletion is incomplete. Retry deletion; this attachment cannot be downloaded.",
      });
    } catch {
      throw new AttachmentError(
        503,
        "Deletion is tracked but could not finish. Refresh and retry after 10 minutes.",
      );
    }
    throw new AttachmentError(503, "Deletion is incomplete. Retry deletion.");
  }
}
/** Privileged maintenance only: callers supply an already verified journal row. */
export async function reconcileAttachment(context: AttachmentContext) {
  const data = verifyMetadata((await context.ref.get()).data(), context);
  if (!data.cleanupAfter || data.cleanupAfter.toMillis() > Date.now())
    return "not_due" as const;
  if (
    ["finalizing", "deleting"].includes(data.state) &&
    data.leaseUntil.toMillis() > Date.now()
  )
    return "leased" as const;
  const paths = attachmentPaths(context.uid, context.recordId, context.id);
  if (data.state === "ready") {
    await removeAttachmentObjects(paths.staging);
    await adminServices().db.runTransaction(async (transaction) => {
      const current = verifyMetadata(
        (await transaction.get(context.ref)).data(),
        context,
      );
      if (current.state === data.state && current.operation === data.operation)
        transaction.update(context.ref, { cleanupAfter: FieldValue.delete() });
    });
  } else {
    if (data.state !== "deleted")
      await deleteAttachment(context, {
        state: data.state,
        operation: data.operation,
        cleanupAfter: data.cleanupAfter.toMillis(),
      });
    else {
      await removeAttachmentObjects(paths.base + "/");
      await removeAttachmentObjects(paths.staging);
      await adminServices().db.runTransaction(async (transaction) => {
        const current = verifyMetadata(
          (await transaction.get(context.ref)).data(),
          context,
        );
        if (current.state === "deleted" && current.operation === data.operation)
          transaction.update(context.ref, {
            cleanupAfter: Timestamp.fromMillis(
              Date.now() + 24 * 60 * 60 * 1000,
            ),
          });
      });
    }
  }
  return "processed" as const;
}
