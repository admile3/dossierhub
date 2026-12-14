import "server-only";
import {
  selectedWorkspaceId,
  checkWorkspaceReadSize,
  WORKSPACE_READ_LIMIT,
} from "./workspace-scope";
import {
  authorizeTagFilter,
  validateTagAssignments,
  resolveRecordTags,
} from "./tags";
import { recordEvidencePresence } from "./record-evidence";
import { z } from "zod";
import { FieldValue, type DocumentSnapshot } from "firebase-admin/firestore";
import { matchesKeyword } from "@/features/library/query";
import { encodeRecordCursor, decodeRecordCursor } from "./record-cursor";
import { currentSession } from "@/lib/auth/session";
import { AccountUnavailableError, ownProfile } from "@/lib/data/user-profile";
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

import { RecordAccessError } from "./record-errors";
export { RecordAccessError } from "./record-errors";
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
export function serializeAcademicRecord(
  snapshot: DocumentSnapshot,
  uid: string,
): AcademicRecord {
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
  if (data.tagEncoding !== undefined && data.tagEncoding !== "registry-v1")
    throw new RecordAccessError(409, "Unsupported tag encoding.");
  const legacySource =
    data.tagEncoding === undefined ? data.tags : data.legacyTags;
  const legacyTags = Array.isArray(legacySource)
    ? legacySource
        .filter((value: unknown): value is string => typeof value === "string")
        .slice(0, 30)
    : [];
  if (data.tagEncoding === undefined) fields.tags = [];
  const parsed = academicRecordInputSchema.safeParse(fields);
  const status = recordStatusSchema.safeParse(data.status);
  if (!parsed.success || !status.success)
    throw new Error("Stored record is invalid.");
  return {
    ...parsed.data,
    ...(legacyTags.length ? { legacyTags } : {}),
    id: snapshot.id,
    ownerUid: uid,
    schemaVersion: 1,
    status: status.data,
    workspaceIds:
      data.workspaceIds === undefined
        ? []
        : z.array(recordIdSchema).max(100).parse(data.workspaceIds),
    workspaceAssociationRevision:
      data.workspaceAssociationRevision === undefined
        ? 0
        : z
            .number()
            .int()
            .nonnegative()
            .parse(data.workspaceAssociationRevision),
    createdAt: data.createdAt.toDate().toISOString(),
    updatedAt: data.updatedAt.toDate().toISOString(),
  };
}
/** Optional matching/evidence controls are server-only, never part of the public query schema. */
/** Single-field membership query; sort/filter only a complete bounded workspace set. */
export async function readWorkspaceRecords() {
  const { uid, collection } = await ownedCollection();
  const workspaceId = await selectedWorkspaceId({ uid });
  if (!workspaceId)
    return { uid, workspaceId, records: [] as AcademicRecord[] };
  const docs = (
    await collection
      .where("workspaceIds", "array-contains", workspaceId)
      .limit(WORKSPACE_READ_LIMIT + 1)
      .get()
  ).docs;
  checkWorkspaceReadSize(docs.length);
  return {
    uid,
    workspaceId,
    records: docs
      .map((doc) => serializeAcademicRecord(doc, uid))
      .filter((r) => r.workspaceIds?.includes(workspaceId)),
  };
}
export async function listAcademicRecords(
  input: unknown,
  options: {
    matches?: (record: AcademicRecord) => boolean;
    includeEvidence?: boolean;
    includeTags?: boolean;
  } = {},
) {
  const { uid, workspaceId, records: all } = await readWorkspaceRecords();
  const query = recordListSchema.parse(input);
  if (query.tag) await authorizeTagFilter(uid, query.tag);
  const scope = `${uid}:${workspaceId ?? "none"}`;
  let cursor;
  try {
    cursor = decodeRecordCursor(scope, query);
  } catch {
    throw new RecordAccessError(
      400,
      "Invalid library cursor. Restart the search.",
    );
  }
  const field = query.sort === "title" ? "title" : "accomplishmentDate";
  const direction = query.sort === "date-desc" ? -1 : 1;
  const sorted = all
    .filter(
      (r) =>
        r.status === query.status &&
        (!query.category || r.category === query.category) &&
        (!query.tag || r.tags.includes(query.tag)),
    )
    .sort(
      (a, b) =>
        (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0) * direction ||
        (a.id < b.id ? -1 : 1),
    );
  const after = cursor
    ? sorted.filter(
        (r) =>
          (r[field] < cursor.value ? -1 : r[field] > cursor.value ? 1 : 0) *
            direction >
            0 ||
          (r[field] === cursor.value && r.id > cursor.id),
      )
    : sorted;
  const tagged =
    options.includeTags === false ? after : await resolveRecordTags(uid, after);
  const matches = tagged.filter((r) =>
    options.matches ? options.matches(r) : matchesKeyword(r, query.keyword),
  );
  const records = matches.slice(0, RECORD_PAGE_SIZE),
    tail = records.at(-1);
  return {
    records,
    nextCursor:
      tail && matches.length > records.length
        ? encodeRecordCursor(scope, query, tail[field], tail.id)
        : null,
    scanned: after.length,
    ...(records.length && options.includeEvidence !== false
      ? { evidencePresence: await recordEvidencePresence(uid, records) }
      : {}),
  };
}
export async function readAcademicRecord(id: unknown) {
  const { uid, collection } = await ownedCollection();
  const record = serializeAcademicRecord(
    await collection.doc(recordIdSchema.parse(id)).get(),
    uid,
  );
  const workspaceId = await selectedWorkspaceId({ uid });
  if (!workspaceId || !record.workspaceIds?.includes(workspaceId))
    throw new RecordAccessError(
      404,
      "Record unavailable in this workspace. Add its association through Existing records.",
    );
  return (await resolveRecordTags(uid, [record]))[0];
}
export async function createAcademicRecord(input: unknown) {
  const { uid, collection } = await ownedCollection();
  const fields = academicRecordInputSchema.parse(input);
  const workspaceId = await selectedWorkspaceId({ uid });
  if (!workspaceId)
    throw new RecordAccessError(
      409,
      "Choose an active workspace before creating a record.",
    );
  const ref = collection.doc();
  await adminServices().db.runTransaction(async (transaction) => {
    const workspace = (
      await transaction.get(
        adminServices().db.doc(
          `users/${uid}/academicWorkspaces/${workspaceId}`,
        ),
      )
    ).data();
    if (
      !workspace ||
      workspace.ownerUid !== uid ||
      workspace.id !== workspaceId ||
      workspace.schemaVersion !== 1 ||
      workspace.status !== "active"
    )
      throw new RecordAccessError(409, "Workspace unavailable.");
    await validateTagAssignments(transaction, uid, fields.tags);
    transaction.create(ref, {
      ...fields,
      workspaceIds: [workspaceId],
      workspaceAssociationRevision: 1,
      id: ref.id,
      ownerUid: uid,
      schemaVersion: 1,
      status: "active",
      tagEncoding: "registry-v1",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { id: ref.id };
}
async function changeRecord(id: unknown, input: unknown, statusOnly: boolean) {
  const { uid, collection } = await ownedCollection();
  const fields = statusOnly
    ? recordStatusInputSchema.parse(input)
    : academicRecordInputSchema.parse(input);
  const ref = collection.doc(recordIdSchema.parse(id));
  const workspaceId = await selectedWorkspaceId({ uid });
  await adminServices().db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    const previous = serializeAcademicRecord(snapshot, uid); // Enforce existence and ownership.
    if (!workspaceId || !previous.workspaceIds?.includes(workspaceId))
      throw new RecordAccessError(404, "Record unavailable in this workspace.");
    const workspace = (
      await transaction.get(
        adminServices().db.doc(
          `users/${uid}/academicWorkspaces/${workspaceId}`,
        ),
      )
    ).data();
    if (
      !workspace ||
      workspace.id !== workspaceId ||
      workspace.ownerUid !== uid ||
      workspace.schemaVersion !== 1 ||
      workspace.status !== "active"
    )
      throw new RecordAccessError(409, "Workspace unavailable.");
    if (!statusOnly)
      await validateTagAssignments(
        transaction,
        uid,
        (fields as { tags: string[] }).tags,
        previous.tags,
      );
    transaction.update(ref, {
      ...fields,
      ...(!statusOnly
        ? { tagEncoding: "registry-v1", legacyTags: previous.legacyTags ?? [] }
        : {}),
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

/** Complete selected-workspace counts, independent of list pagination. */
export async function readLibrarySummary() {
  try {
    const { records } = await readWorkspaceRecords();
    return {
      total: records.length,
      active: records.filter((r) => r.status === "active").length,
    };
  } catch (error) {
    if (
      error instanceof RecordAccessError ||
      error instanceof AccountUnavailableError
    )
      throw error;
    return { total: null, active: null };
  }
}
export async function readRecentAcademicRecords() {
  const { records } = await readWorkspaceRecords();
  return records
    .filter((r) => r.status === "active")
    .sort(
      (a, b) =>
        b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id),
    )
    .slice(0, 5);
}
