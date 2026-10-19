import "server-only";
import {
  FieldPath,
  FieldValue,
  type DocumentSnapshot,
} from "firebase-admin/firestore";
import { currentSession } from "@/lib/auth/session";
import { ownProfile } from "@/lib/data/user-profile";
import { adminServices } from "@/lib/firebase/admin";
import {
  academicRecordInputSchema,
  recordIdSchema,
  recordListSchema,
  recordStatusInputSchema,
  recordStatusSchema,
  RECORD_PAGE_SIZE,
  type AcademicRecord,
} from "@/schemas/record";

export class RecordAccessError extends Error {
  constructor(
    public status: 401 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}
async function ownedCollection() {
  const identity = await currentSession();
  if (!identity)
    throw new RecordAccessError(401, "Please sign in to access your library.");
  await ownProfile(identity); // Reject missing/inactive accounts on every operation.
  return {
    uid: identity.uid,
    collection: adminServices().db.collection(
      `users/${identity.uid}/academicRecords`,
    ),
  };
}
function serialize(snapshot: DocumentSnapshot, uid: string): AcademicRecord {
  const data = snapshot.data();
  if (!data) throw new RecordAccessError(404, "Record not found.");
  if (data.ownerUid !== uid || data.id !== snapshot.id)
    throw new RecordAccessError(404, "Record not found.");
  if (data.schemaVersion !== 1)
    throw new RecordAccessError(
      409,
      "This record requires a newer version of DossierHub.",
    );
  // Select only the documented public fields, preserving future server-only fields.
  const fields = Object.fromEntries(
    Object.keys(academicRecordInputSchema.shape).map((key) => [key, data[key]]),
  );
  const parsed = academicRecordInputSchema.safeParse(fields);
  const status = recordStatusSchema.safeParse(data.status);
  if (!parsed.success || !status.success)
    throw new Error("Stored record is invalid.");
  return {
    ...parsed.data,
    id: snapshot.id,
    ownerUid: uid,
    schemaVersion: 1,
    status: status.data,
    createdAt: data.createdAt.toDate().toISOString(),
    updatedAt: data.updatedAt.toDate().toISOString(),
  };
}
export async function listAcademicRecords(query: unknown) {
  const { uid, collection } = await ownedCollection();
  const { status, cursor } = recordListSchema.parse(query);
  let selection = collection
    .where("status", "==", status)
    .orderBy(FieldPath.documentId())
    .limit(RECORD_PAGE_SIZE + 1);
  if (cursor) selection = selection.startAfter(cursor);
  const snapshot = await selection.get();
  const records = snapshot.docs
    .slice(0, RECORD_PAGE_SIZE)
    .map((doc) => serialize(doc, uid));
  return {
    records,
    nextCursor:
      snapshot.docs.length > RECORD_PAGE_SIZE
        ? records[records.length - 1].id
        : null,
  };
}
export async function readAcademicRecord(id: unknown) {
  const { uid, collection } = await ownedCollection();
  return serialize(await collection.doc(recordIdSchema.parse(id)).get(), uid);
}
export async function createAcademicRecord(input: unknown) {
  const { uid, collection } = await ownedCollection();
  const fields = academicRecordInputSchema.parse(input);
  const ref = collection.doc();
  await ref.create({
    ...fields,
    id: ref.id,
    ownerUid: uid,
    schemaVersion: 1,
    status: "active",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  return { id: ref.id };
}
async function changeRecord(id: unknown, input: unknown, statusOnly: boolean) {
  const { uid, collection } = await ownedCollection();
  const fields = statusOnly
    ? recordStatusInputSchema.parse(input)
    : academicRecordInputSchema.parse(input);
  const ref = collection.doc(recordIdSchema.parse(id));
  await adminServices().db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    serialize(snapshot, uid); // Enforce existence, ownership, and supported version before writing.
    transaction.update(ref, {
      ...fields,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { id: ref.id };
}
export async function updateAcademicRecord(id: unknown, input: unknown) {
  return changeRecord(id, input, false);
}
export async function setAcademicRecordStatus(id: unknown, input: unknown) {
  return changeRecord(id, input, true);
}
