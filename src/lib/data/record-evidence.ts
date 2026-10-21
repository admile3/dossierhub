import "server-only";
import { adminServices } from "@/lib/firebase/admin";
import {
  readyAttachmentReferenceSchema,
  attachmentIdSchema,
} from "@/schemas/attachment";
import type { AcademicRecord } from "@/schemas/record";

export type EvidencePresence = Record<string, boolean | null>;
/** Called only with the session owner and already-authorized current-page records. */
export async function recordEvidencePresence(
  uid: string,
  records: AcademicRecord[],
): Promise<EvidencePresence> {
  if (!records.length) return {};
  if (records.length > 25 || records.some((record) => record.ownerUid !== uid))
    throw new Error("Invalid evidence page scope.");
  const presence: EvidencePresence = Object.fromEntries(
    records.map((record) => [record.id, null]),
  );
  // At most two batched queries / 202 metadata rows, never one request per record.
  for (let batch = 0; batch < 2; batch++) {
    const remaining = records.filter((record) => presence[record.id] !== true);
    if (!remaining.length) break;
    try {
      const snapshot = await adminServices()
        .db.collectionGroup("attachments")
        .where("ownerUid", "==", uid)
        .where(
          "recordId",
          "in",
          remaining.map((record) => record.id),
        )
        .where("state", "==", "ready")
        .limit(101)
        .get();
      // Only a complete bounded result can establish absence. Presence never implies a count.
      if (snapshot.docs.length < 101)
        for (const record of remaining) presence[record.id] = false;
      for (const doc of snapshot.docs) {
        const data = doc.data();
        const recordId = data.recordId;
        if (!Object.hasOwn(presence, recordId)) continue;
        const valid =
          data.ownerUid === uid &&
          data.id === doc.id &&
          data.schemaVersion === 1 &&
          attachmentIdSchema.safeParse(doc.id).success &&
          doc.ref.path ===
            `users/${uid}/academicRecords/${recordId}/attachments/${doc.id}` &&
          readyAttachmentReferenceSchema.safeParse(data).success &&
          typeof data.createdAt?.toDate === "function" &&
          Number.isFinite(data.createdAt.toDate().getTime());
        if (valid) presence[recordId] = true;
        else if (presence[recordId] !== true) presence[recordId] = null;
      }
      if (
        snapshot.docs.length < 101 ||
        remaining.every((record) => presence[record.id] === true)
      )
        break;
      if (
        batch === 1 ||
        !remaining.some((record) => presence[record.id] === true)
      ) {
        console.warn("Record evidence lookup incomplete.", {
          reason: "result-limit",
        });
        break;
      }
    } catch (error) {
      // A malformed timestamp/row can throw after a complete query. Do not let
      // provisional absence survive an interrupted validation pass.
      for (const record of remaining)
        if (presence[record.id] !== true) presence[record.id] = null;
      const code = (error as { code?: unknown } | null)?.code;
      // Do not log SDK messages: they can contain project IDs, paths or index URLs.
      const reason =
        code === 9 || code === "failed-precondition"
          ? "index-or-query-precondition"
          : code === 7 || code === "permission-denied"
            ? "permission-denied"
            : "lookup-failed";
      console.warn("Record evidence lookup unavailable.", { reason });
      break;
    }
  }
  return presence;
}
