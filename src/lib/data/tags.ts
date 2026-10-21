import "server-only";
import { createHash } from "node:crypto";
import {
  FieldPath,
  FieldValue,
  type DocumentSnapshot,
  type Transaction,
} from "firebase-admin/firestore";
import { currentSession } from "@/lib/auth/session";
import { ownProfile } from "./user-profile";
import { adminServices } from "@/lib/firebase/admin";
import {
  tagIdSchema,
  tagNameSchema,
  tagInputSchema,
  tagChangeSchema,
  tagListSchema,
  tagStatusSchema,
  normalizeTagName,
  type GlobalTag,
  type TagLabel,
} from "@/schemas/tag";
import type { AcademicRecord } from "@/schemas/record";
export class TagAccessError extends Error {
  constructor(
    public status: 400 | 401 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}
async function owned() {
  const identity = await currentSession();
  if (!identity)
    throw new TagAccessError(401, "Please sign in to access tags.");
  await ownProfile(identity);
  return identity.uid;
}
const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
function tagRef(uid: string, id: string) {
  return adminServices().db.doc(`users/${uid}/tags/${tagIdSchema.parse(id)}`);
}
function nameRef(uid: string, name: string) {
  return adminServices().db.doc(`users/${uid}/tagNames/${digest(name)}`);
}
function serialize(doc: DocumentSnapshot, uid: string): GlobalTag {
  const data = doc.data();
  if (!data || data.ownerUid !== uid || data.id !== doc.id)
    throw new TagAccessError(404, "Tag unavailable.");
  const name = tagNameSchema.parse(data.name);
  if (
    data.schemaVersion !== 1 ||
    data.normalizedName !== normalizeTagName(name)
  )
    throw new TagAccessError(409, "Stored tag requires attention.");
  return {
    id: tagIdSchema.parse(doc.id),
    name,
    normalizedName: data.normalizedName,
    status: tagStatusSchema.parse(data.status),
    createdAt: data.createdAt.toDate().toISOString(),
    updatedAt: data.updatedAt.toDate().toISOString(),
  };
}
export async function listTags(input: unknown) {
  const uid = await owned(),
    params = tagListSchema.parse(input);
  const q = normalizeTagName(params.q);
  const scope = digest(JSON.stringify([uid, q, params.status]));
  let query: FirebaseFirestore.Query = adminServices().db.collection(
    `users/${uid}/tags`,
  );
  if (params.status !== "all")
    query = query.where("status", "==", params.status);
  if (q)
    query = query
      .where("normalizedName", ">=", q)
      .where("normalizedName", "<=", q + "\u{10ffff}");
  query = query.orderBy("normalizedName").orderBy(FieldPath.documentId());
  if (params.cursor) {
    try {
      const cursor = JSON.parse(
        Buffer.from(params.cursor, "base64url").toString("utf8"),
      );
      if (
        cursor.scope !== scope ||
        typeof cursor.name !== "string" ||
        cursor.name.length > 128 ||
        !tagIdSchema.safeParse(cursor.id).success
      )
        throw Error();
      query = query.startAfter(cursor.name, cursor.id);
    } catch {
      throw new TagAccessError(400, "Invalid tag cursor. Restart the list.");
    }
  }
  const snapshot = await query.limit(26).get();
  const tags = snapshot.docs.slice(0, 25).map((doc) => serialize(doc, uid));
  const last = tags.at(-1);
  return {
    tags,
    nextCursor:
      snapshot.docs.length > 25 && last
        ? Buffer.from(
            JSON.stringify({ scope, name: last.normalizedName, id: last.id }),
          ).toString("base64url")
        : null,
  };
}
export async function createTag(input: unknown) {
  const uid = await owned(),
    { name } = tagInputSchema.parse(input),
    normalizedName = normalizeTagName(name);
  const db = adminServices().db,
    claim = nameRef(uid, normalizedName),
    ref = db.collection(`users/${uid}/tags`).doc();
  const id = await db.runTransaction(async (tx) => {
    const existing = (await tx.get(claim)).data();
    if (existing) {
      if (existing.normalizedName !== normalizedName)
        throw new TagAccessError(409, "Tag name requires attention.");
      const tag = serialize(await tx.get(tagRef(uid, existing.tagId)), uid);
      if (tag.normalizedName !== normalizedName)
        throw new TagAccessError(409, "Tag name requires attention.");
      if (tag.status !== "active")
        throw new TagAccessError(
          409,
          "That tag is archived. Restore it in Manage tags.",
        );
      return tag.id;
    }
    tx.create(claim, { normalizedName, tagId: ref.id });
    tx.create(ref, {
      id: ref.id,
      ownerUid: uid,
      schemaVersion: 1,
      name,
      normalizedName,
      status: "active",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return ref.id;
  });
  return serialize(await tagRef(uid, id).get(), uid);
}
export async function changeTag(id: unknown, input: unknown) {
  const uid = await owned(),
    parsed = tagChangeSchema.parse(input),
    ref = tagRef(uid, tagIdSchema.parse(id));
  await adminServices().db.runTransaction(async (tx) => {
    const current = serialize(await tx.get(ref), uid);
    const oldClaim = nameRef(uid, current.normalizedName);
    const nextName =
      "name" in parsed ? normalizeTagName(parsed.name) : current.normalizedName;
    const newClaim = nameRef(uid, nextName);
    const old = (await tx.get(oldClaim)).data();
    const next =
      nextName === current.normalizedName
        ? old
        : (await tx.get(newClaim)).data();
    if (
      old?.tagId !== current.id ||
      old.normalizedName !== current.normalizedName
    )
      throw new TagAccessError(409, "Tag name requires attention.");
    if (next && (next.tagId !== current.id || next.normalizedName !== nextName))
      throw new TagAccessError(
        409,
        "A tag already uses that name, including archived tags.",
      );
    if (nextName !== current.normalizedName) {
      tx.delete(oldClaim);
      tx.create(newClaim, { normalizedName: nextName, tagId: current.id });
    }
    tx.update(ref, {
      ...parsed,
      normalizedName: nextName,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return serialize(await ref.get(), uid);
}
/** Internal helpers: callers have already verified the owner/profile. Never accept a request UID. */
export async function validateTagAssignments(
  tx: Transaction,
  uid: string,
  ids: string[],
  previous: string[] = [],
) {
  if (!ids.length) return;
  const docs = await tx.getAll(...ids.map((id) => tagRef(uid, id)));
  for (const doc of docs) {
    const tag = serialize(doc, uid);
    if (tag.status !== "active" && !previous.includes(tag.id))
      throw new TagAccessError(409, "Archived tags cannot be newly assigned.");
  }
}
export async function resolveRecordTags(
  uid: string,
  records: AcademicRecord[],
  cache = new Map<string, TagLabel>(),
) {
  const ids = [...new Set(records.flatMap((record) => record.tags))].filter(
    (id) => !cache.has(id),
  );
  if (ids.length) {
    const docs = await adminServices().db.getAll(
      ...ids.map((id) => tagRef(uid, id)),
    );
    for (const doc of docs) {
      if (!doc.exists) {
        cache.set(doc.id, {
          id: doc.id,
          name: "Unavailable tag",
          status: "unavailable",
        });
        continue;
      }
      const tag = serialize(doc, uid);
      cache.set(tag.id, { id: tag.id, name: tag.name, status: tag.status });
    }
  }
  return records.map((record) => ({
    ...record,
    resolvedTags: record.tags.map((id) => cache.get(id)!),
  }));
}
export async function authorizeTagFilter(uid: string, id: string) {
  serialize(await tagRef(uid, id).get(), uid);
}

/** Exact account-scoped registry lookup; archived tags remain resolvable. */
export async function resolveSearchTagNames(names: string[]) {
  const uid = await owned();
  const normalized = names.map((name) =>
    normalizeTagName(tagNameSchema.parse(name)),
  );
  if (normalized.length > 5)
    throw new TagAccessError(400, "Use at most five tag references.");
  if (!normalized.length)
    return { uid, tags: [] as GlobalTag[], unresolved: [] as string[] };
  const claims = await adminServices().db.getAll(
    ...normalized.map((name) => nameRef(uid, name)),
  );
  const refs = claims.flatMap((claim, index) => {
    const data = claim.data();
    if (!data) return [];
    if (data.normalizedName !== normalized[index])
      throw new TagAccessError(409, "Tag name requires attention.");
    return [tagRef(uid, data.tagId)];
  });
  const docs = refs.length ? await adminServices().db.getAll(...refs) : [];
  const tags = docs.map((doc) => serialize(doc, uid));
  if (tags.some((tag) => !normalized.includes(tag.normalizedName)))
    throw new TagAccessError(409, "Tag name requires attention.");
  return {
    uid,
    tags,
    unresolved: names.filter(
      (_, index) =>
        !tags.some((tag) => tag.normalizedName === normalized[index]),
    ),
  };
}
