import "server-only";
import { z } from "zod";
import { FieldPath, FieldValue } from "firebase-admin/firestore";
import { adminServices } from "@/lib/firebase/admin";
import { currentSession } from "@/lib/auth/session";
import { ownProfile } from "./user-profile";
import { RecordAccessError, serializeAcademicRecord } from "./academic-records";
import { recordIdSchema } from "@/schemas/record";
async function owner() {
  const session = await currentSession();
  if (!session) throw new RecordAccessError(401, "Please sign in.");
  await ownProfile(session);
  return { uid: session.uid, db: adminServices().db };
}
/** Explicit owner-only metadata catalog, never a record/attachment read bypass. */
export async function listAssociationCatalog(input: unknown) {
  const query = z
    .object({ cursor: recordIdSchema.optional() })
    .strict()
    .parse(input);
  const { uid, db } = await owner();
  let selection = db
    .collection(`users/${uid}/academicRecords`)
    .orderBy(FieldPath.documentId());
  if (query.cursor) selection = selection.startAfter(query.cursor);
  const docs = (await selection.limit(26).get()).docs;
  const rows = docs
    .slice(0, 25)
    .map((doc) => serializeAcademicRecord(doc, uid));
  return {
    records: rows.map((r) => ({
      id: r.id,
      title: r.title,
      category: r.category,
      status: r.status,
      workspaceIds: r.workspaceIds ?? [],
      revision: r.workspaceAssociationRevision ?? 0,
    })),
    nextCursor: docs.length > 25 ? rows.at(-1)!.id : null,
  };
}
export async function changeRecordAssociation(
  recordId: unknown,
  input: unknown,
) {
  const fields = z
    .object({
      workspaceId: recordIdSchema,
      action: z.enum(["add", "remove"]),
      revision: z.number().int().nonnegative(),
    })
    .strict()
    .parse(input);
  const { uid, db } = await owner();
  const ref = db.doc(
    `users/${uid}/academicRecords/${recordIdSchema.parse(recordId)}`,
  );
  return db.runTransaction(async (tx) => {
    const [r, w] = await Promise.all([
      tx.get(ref),
      tx.get(db.doc(`users/${uid}/academicWorkspaces/${fields.workspaceId}`)),
    ]);
    const workspace = w.data();
    if (
      !workspace ||
      workspace.ownerUid !== uid ||
      workspace.id !== fields.workspaceId ||
      workspace.schemaVersion !== 1 ||
      workspace.status !== "active"
    )
      throw new RecordAccessError(404, "Active workspace unavailable.");
    const record = serializeAcademicRecord(r, uid),
      ids = record.workspaceIds ?? [];
    const present = ids.includes(fields.workspaceId);
    if (present === (fields.action === "add"))
      return {
        id: record.id,
        revision: record.workspaceAssociationRevision ?? 0,
      };
    if (fields.revision !== (record.workspaceAssociationRevision ?? 0))
      throw new RecordAccessError(
        409,
        "Associations changed elsewhere. Reload before retrying.",
      );
    const next =
      fields.action === "add"
        ? [...ids, fields.workspaceId].sort()
        : ids.filter((id) => id !== fields.workspaceId);
    if (next.length > 100)
      throw new RecordAccessError(
        409,
        "A record can be associated with up to 100 workspaces.",
      );
    const revision = fields.revision + 1;
    tx.update(ref, {
      workspaceIds: next,
      workspaceAssociationRevision: revision,
      workspaceAssociationUpdatedAt: FieldValue.serverTimestamp(),
    });
    return { id: record.id, revision };
  });
}
