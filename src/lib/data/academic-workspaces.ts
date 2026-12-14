import "server-only";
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
  workspaceIdSchema,
  workspaceInputSchema,
  workspaceChangeSchema,
  workspaceListSchema,
  workspaceSelectionSchema,
  workspaceStatusSchema,
  type AcademicWorkspace,
} from "@/schemas/academic-workspace";

export class WorkspaceAccessError extends Error {
  constructor(
    public status: 401 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}
async function ownedWorkspaceContext() {
  const identity = await currentSession();
  if (!identity)
    throw new WorkspaceAccessError(
      401,
      "Please sign in to access your academic workspaces.",
    );
  await ownProfile(identity);
  const db = adminServices().db;
  return {
    uid: identity.uid,
    db,
    collection: db.collection(`users/${identity.uid}/academicWorkspaces`),
    preference: db.doc(`users/${identity.uid}/preferences/academicWorkspace`),
  };
}
function serialize(snapshot: DocumentSnapshot, uid: string): AcademicWorkspace {
  const data = snapshot.data();
  if (!data || data.ownerUid !== uid || data.id !== snapshot.id)
    throw new WorkspaceAccessError(404, "Workspace not found.");
  if (data.schemaVersion !== 1)
    throw new WorkspaceAccessError(
      409,
      "This workspace requires a newer version of DossierHub.",
    );
  const fields = workspaceInputSchema.safeParse({
    name: data.name,
    type: data.type,
  });
  const status = workspaceStatusSchema.safeParse(data.status);
  if (!fields.success || !status.success)
    throw new Error("Stored workspace is invalid.");
  return {
    ...fields.data,
    id: snapshot.id,
    ownerUid: uid,
    schemaVersion: 1,
    status: status.data,
    createdAt: data.createdAt.toDate().toISOString(),
    updatedAt: data.updatedAt.toDate().toISOString(),
  };
}
// Repair context under the same transaction as an archive/restore. The bounded
// query includes at most the excluded workspace and its first replacement.
async function resolveSelection(
  context: Awaited<ReturnType<typeof ownedWorkspaceContext>>,
  transaction: Transaction,
  options: { excludeId?: string; restored?: AcademicWorkspace } = {},
) {
  const { uid, collection, preference } = context;
  const settings = await transaction.get(preference);
  const saved = settings.data()?.workspaceId;
  const parsed = workspaceIdSchema.safeParse(saved);
  if (parsed.success && parsed.data !== options.excludeId) {
    const snapshot = await transaction.get(collection.doc(parsed.data));
    if (snapshot.exists) {
      const workspace = serialize(snapshot, uid);
      if (workspace.status === "active") return workspace;
      if (options.restored?.id === workspace.id) return options.restored;
    }
  }
  // An explicit clear remains an opt-out on ordinary reads. Restoring is an
  // explicit action that may reestablish context when no valid selection exists.
  if (saved === null && !options.restored) return null;
  const candidates = await transaction.get(
    collection
      .where("status", "==", "active")
      .orderBy(FieldPath.documentId())
      .limit(2),
  );
  const eligible = candidates.docs
    .filter((doc) => doc.id !== options.excludeId)
    .map((doc) => serialize(doc, uid));
  if (
    options.restored &&
    !eligible.some((item) => item.id === options.restored!.id)
  )
    eligible.push(options.restored);
  eligible.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const replacement = eligible[0] ?? null;
  // Do not create an empty preference for a new account with no workspaces.
  if (replacement || saved !== undefined)
    transaction.set(preference, {
      workspaceId: replacement?.id ?? null,
      updatedAt: FieldValue.serverTimestamp(),
    });
  return replacement;
}
export async function listAcademicWorkspaces(input: unknown) {
  const context = await ownedWorkspaceContext();
  const { uid, collection, db } = context;
  const query = workspaceListSchema.parse(input);
  let selection = (
    query.status === "all"
      ? collection
      : collection.where("status", "==", query.status)
  ).orderBy(FieldPath.documentId());
  if (query.cursor) selection = selection.startAfter(query.cursor);
  const [snapshot, selectedWorkspace] = await Promise.all([
    selection.limit(26).get(),
    db.runTransaction((transaction) => resolveSelection(context, transaction)),
  ]);
  const rows = snapshot.docs.slice(0, 25);
  return {
    workspaces: rows.map((row) => serialize(row, uid)),
    nextCursor: snapshot.docs.length > 25 ? rows.at(-1)!.id : null,
    selectedWorkspace,
  };
}
export async function createAcademicWorkspace(input: unknown) {
  const { uid, collection } = await ownedWorkspaceContext();
  const fields = workspaceInputSchema.parse(input);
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
export async function changeAcademicWorkspace(id: unknown, input: unknown) {
  const context = await ownedWorkspaceContext();
  const { uid, db, collection } = context;
  const fields = workspaceChangeSchema.parse(input);
  const ref = collection.doc(workspaceIdSchema.parse(id));
  await db.runTransaction(async (transaction) => {
    const workspace = serialize(await transaction.get(ref), uid);
    // A primary academic goal must not silently revive when a workspace is restored.
    const primaryRef = db.doc(`users/${uid}/preferences/academicTrack`);
    const primary =
      "status" in fields && fields.status === "archived"
        ? (await transaction.get(primaryRef)).data()
        : null;
    if ("status" in fields)
      await resolveSelection(
        context,
        transaction,
        fields.status === "archived"
          ? { excludeId: ref.id }
          : { restored: { ...workspace, status: "active" } },
      );
    transaction.update(ref, {
      ...fields,
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (primary?.workspaceId === ref.id)
      transaction.set(primaryRef, {
        workspaceId: null,
        trackId: null,
        updatedAt: FieldValue.serverTimestamp(),
      });
  });
  return { id: ref.id };
}
export async function selectAcademicWorkspace(input: unknown) {
  const { uid, db, collection, preference } = await ownedWorkspaceContext();
  const { workspaceId } = workspaceSelectionSchema.parse(input);
  await db.runTransaction(async (transaction) => {
    if (workspaceId !== null) {
      const workspace = serialize(
        await transaction.get(collection.doc(workspaceId)),
        uid,
      );
      if (workspace.status !== "active")
        throw new WorkspaceAccessError(
          409,
          "Restore this workspace before selecting it.",
        );
    }
    transaction.set(preference, {
      workspaceId,
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  return { workspaceId };
}
