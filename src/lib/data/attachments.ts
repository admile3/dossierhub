import "server-only";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { FieldPath, FieldValue, Timestamp } from "firebase-admin/firestore";
import { readAcademicRecord } from "./academic-records";
import { adminServices } from "@/lib/firebase/admin";
import { attachmentPaths, privateAttachmentBucket } from "@/lib/files/storage";
import { AttachmentError } from "@/lib/files/validate";
import {
  completeAttachment,
  deleteAttachment,
  verifyMetadata,
} from "@/lib/files/lifecycle";
import {
  attachmentIdSchema,
  attachmentNameSchema,
  uploadAttachmentSchema,
  renameAttachmentSchema,
  attachmentTypes,
  extension,
  type Attachment,
  MAX_ATTACHMENT_BYTES,
} from "@/schemas/attachment";

async function collectionFor(recordId: unknown) {
  const record = await readAcademicRecord(recordId);
  return {
    record,
    collection: adminServices().db.collection(
      `users/${record.ownerUid}/academicRecords/${record.id}/attachments`,
    ),
  };
}
async function contextFor(recordId: unknown, attachmentId: unknown) {
  const { record, collection } = await collectionFor(recordId);
  const id = attachmentIdSchema.parse(attachmentId);
  return {
    uid: record.ownerUid,
    recordId: record.id,
    id,
    ref: collection.doc(id),
  };
}
export async function listAttachments(recordId: unknown, cursor?: unknown) {
  const { record, collection } = await collectionFor(recordId);
  let query = collection.orderBy(FieldPath.documentId()).limit(26);
  if (cursor !== undefined)
    query = query.startAfter(attachmentIdSchema.parse(cursor));
  const snapshot = await query.get();
  const rows = snapshot.docs.slice(0, 25);
  const attachments: Attachment[] = rows.flatMap((doc) => {
    const data = verifyMetadata(doc.data(), {
      uid: record.ownerUid,
      recordId: record.id,
      id: doc.id,
      ref: doc.ref,
    });
    if (data.state === "deleted") return [];
    return [
      {
        id: doc.id,
        recordId: record.id,
        displayName: data.displayName,
        filename: data.filename,
        size: data.size,
        mime: data.mime,
        state: data.state,
        createdAt: data.createdAt.toDate().toISOString(),
        error: data.lastError ?? null,
      },
    ];
  });
  return {
    attachments,
    nextCursor: snapshot.docs.length > 25 ? rows.at(-1)!.id : null,
  };
}
// Metadata-only lookup for references. Parent authorization and the existing
// identity/version check are shared with attachment operations. No Storage call.
export async function readAttachmentReference(
  recordId: unknown,
  attachmentId: unknown,
) {
  const { record, collection } = await collectionFor(recordId);
  const id = attachmentIdSchema.parse(attachmentId);
  const ref = collection.doc(id);
  const context = { uid: record.ownerUid, recordId: record.id, id, ref };
  let data;
  try {
    data = verifyMetadata((await ref.get()).data(), context);
  } catch (error) {
    if (error instanceof AttachmentError && error.status === 404)
      return { record, attachment: null };
    throw error;
  }
  if (
    ["pending", "finalizing", "failed", "deleting", "deleted"].includes(
      data.state,
    )
  )
    return { record, attachment: null };
  const fields = z
    .object({
      displayName: attachmentNameSchema,
      filename: attachmentNameSchema,
      size: z.number().int().min(1).max(MAX_ATTACHMENT_BYTES),
      mime: z.enum(Object.values(attachmentTypes)),
      state: z.literal("ready"),
      version: z.literal(1),
    })
    .safeParse({
      displayName: data.displayName,
      filename: data.filename,
      size: data.size,
      mime: data.mime,
      state: data.state,
      version: data.version,
    });
  if (!fields.success)
    throw new Error("Stored attachment metadata is invalid.");
  const attachment: Attachment = {
    id,
    recordId: record.id,
    displayName: fields.data.displayName,
    filename: fields.data.filename,
    size: fields.data.size,
    mime: fields.data.mime,
    state: "ready",
    createdAt: data.createdAt.toDate().toISOString(),
    error: null,
  };
  return { record, attachment };
}
export async function reserveAttachment(recordId: unknown, input: unknown) {
  const { record, collection } = await collectionFor(recordId);
  const { filename, size } = uploadAttachmentSchema.parse(input);
  const bucket = await privateAttachmentBucket();
  const id = randomBytes(16).toString("hex");
  const ext = extension(filename)!;
  const mime = attachmentTypes[ext];
  const expires = Date.now() + 5 * 60 * 1000;
  const ref = collection.doc(id);
  // Persist the journal before granting any ability to create an object.
  await ref.create({
    id,
    ownerUid: record.ownerUid,
    recordId: record.id,
    schemaVersion: 1,
    version: 1,
    filename,
    displayName: filename.slice(0, -ext.length - 1).trim(),
    size,
    mime,
    state: "pending",
    lastError: null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    uploadExpiresAt: Timestamp.fromMillis(expires),
    cleanupAfter: Timestamp.fromMillis(expires + 60 * 60 * 1000),
  });
  try {
    const [upload] = await bucket
      .file(attachmentPaths(record.ownerUid, record.id, id).staging)
      .generateSignedPostPolicyV4({
        expires,
        conditions: [["content-length-range", 1, MAX_ATTACHMENT_BYTES]],
        fields: {
          "Content-Type": mime,
          "Cache-Control": "private, no-store",
          success_action_status: "201",
          "x-goog-meta-firebaseStorageDownloadTokens": "",
        },
      });
    return { id, mime, upload, expiresAt: new Date(expires).toISOString() };
  } catch {
    // No signed grant reached the client; keep a recoverable journal even if this
    // status write fails. Maintenance will expire any pending row.
    try {
      await ref.update({
        state: "failed",
        lastError: "Upload could not start. Delete this entry and try again.",
      });
    } catch {
      /* pending is tracked */
    }
    throw new AttachmentError(
      503,
      "Upload could not start. Refresh attachments and try again.",
    );
  }
}
export async function finalizeAttachment(recordId: unknown, id: unknown) {
  return completeAttachment(await contextFor(recordId, id));
}
export async function removeAttachment(recordId: unknown, id: unknown) {
  return deleteAttachment(await contextFor(recordId, id));
}
export async function renameAttachment(
  recordId: unknown,
  id: unknown,
  input: unknown,
) {
  const context = await contextFor(recordId, id);
  const fields = renameAttachmentSchema.parse(input);
  await adminServices().db.runTransaction(async (transaction) => {
    const data = verifyMetadata(
      (await transaction.get(context.ref)).data(),
      context,
    );
    if (data.state !== "ready")
      throw new AttachmentError(
        409,
        "Only completed attachments can be renamed.",
      );
    transaction.update(context.ref, {
      ...fields,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { ok: true };
}
export async function attachmentDownload(
  recordId: unknown,
  id: unknown,
  mode: "view" | "download",
) {
  const context = await contextFor(recordId, id);
  const data = verifyMetadata((await context.ref.get()).data(), context);
  if (data.state !== "ready" || !data.generation)
    throw new AttachmentError(
      409,
      "This attachment is not available for download.",
    );
  const bucket = await privateAttachmentBucket();
  const file = bucket.file(
    attachmentPaths(context.uid, context.recordId, context.id).final,
    { generation: data.generation },
  );
  const [metadata] = await file.getMetadata();
  if (
    String(metadata.generation) !== data.generation ||
    Number(metadata.size) !== data.size
  )
    throw new AttachmentError(
      503,
      "This attachment needs administrative recovery.",
    );
  const ext = extension(data.filename)!;
  const filename = `${data.displayName}.${ext}`;
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (value) => `%${value.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  const inline =
    mode === "view" &&
    ["application/pdf", "image/png", "image/jpeg"].includes(data.mime);
  const [url] = await file.getSignedUrl({
    version: "v4",
    action: "read",
    expires: Date.now() + 60 * 1000,
    responseType: data.mime,
    responseDisposition: `${inline ? "inline" : "attachment"}; filename="attachment.${ext}"; filename*=UTF-8''${encoded}`,
    queryParams: { generation: data.generation },
  });
  return url;
}
