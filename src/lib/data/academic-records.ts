import "server-only";
import { recordEvidencePresence } from "./record-evidence";
import {
  FieldPath,
  FieldValue,
  type DocumentSnapshot,
  type Query,
} from "firebase-admin/firestore";
import { matchesKeyword } from "@/features/library/query";
import { encodeRecordCursor, decodeRecordCursor } from "./record-cursor";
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
  RECORD_SEARCH_SCAN_SIZE,
  type AcademicRecord,
} from "@/schemas/record";

export class RecordAccessError extends Error {
  constructor(
    public status: 400 | 401 | 404 | 409,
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
export async function listAcademicRecords(input: unknown) {
  const { uid, collection } = await ownedCollection();
  const query = recordListSchema.parse(input);
  const field = query.sort === "title" ? "title" : "accomplishmentDate";
  const direction = query.sort === "date-desc" ? "desc" : "asc";
  let selection: Query = collection.where("status", "==", query.status);
  if (query.category)
    selection = selection.where("category", "==", query.category);
  selection = selection
    .orderBy(field, direction)
    .orderBy(FieldPath.documentId(), "asc");
  let cursor;
  try {
    cursor = decodeRecordCursor(uid, query);
  } catch {
    throw new RecordAccessError(
      400,
      "Invalid library cursor. Restart the search.",
    );
  }
  if (cursor) selection = selection.startAfter(cursor.value, cursor.id);
  // Firestore cannot search arbitrary substrings. Search walks every matching
  // candidate, in global sort order, over explicitly bounded continuation requests.
  const budget = query.keyword ? RECORD_SEARCH_SCAN_SIZE : RECORD_PAGE_SIZE;
  const records: AcademicRecord[] = [];
  let inspected = 0;
  let last: AcademicRecord | undefined;
  let more = true;
  while (inspected < budget && records.length < RECORD_PAGE_SIZE && more) {
    const batchSize = Math.min(RECORD_PAGE_SIZE, budget - inspected);
    const snapshot = await selection.limit(batchSize + 1).get();
    let consumed = 0;
    for (const doc of snapshot.docs.slice(0, batchSize)) {
      const record = serialize(doc, uid);
      inspected++;
      consumed++;
      last = record;
      if (matchesKeyword(record, query.keyword)) records.push(record);
      if (records.length === RECORD_PAGE_SIZE) break;
    }
    more = snapshot.docs.length > consumed;
    if (more && last)
      selection = selection.startAfter(
        field === "title" ? last.title : last.accomplishmentDate,
        last.id,
      );
  }
  return {
    records,
    nextCursor:
      last && more
        ? encodeRecordCursor(
            uid,
            query,
            field === "title" ? last.title : last.accomplishmentDate,
            last.id,
          )
        : null,
    ...(query.keyword ? { scanned: inspected } : {}),
    ...(records.length
      ? { evidencePresence: await recordEvidencePresence(uid, records) }
      : {}),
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

/** Account-wide counts, independent of list pagination and current workspace. */
export async function readLibrarySummary() {
  const { uid, collection } = await ownedCollection();
  const owned = collection.where("ownerUid", "==", uid);
  try {
    const [total, active] = await Promise.all([
      owned.count().get(),
      owned.where("status", "==", "active").count().get(),
    ]);
    return { total: total.data().count, active: active.data().count };
  } catch {
    // Index/aggregate outages must not turn an unknown count into a fabricated zero.
    return { total: null, active: null };
  }
}
