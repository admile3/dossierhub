import "server-only";
import {
  FieldPath,
  FieldValue,
  type DocumentSnapshot,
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
export async function listAcademicWorkspaces(input: unknown) {
  const { uid, collection, preference } = await ownedWorkspaceContext();
  const query = workspaceListSchema.parse(input);
  let selection = collection
    .where("status", "==", query.status)
    .orderBy(FieldPath.documentId());
  if (query.cursor) selection = selection.startAfter(query.cursor);
  const [snapshot, settings] = await Promise.all([
    selection.limit(26).get(),
    preference.get(),
  ]);
  let selectedWorkspace: AcademicWorkspace | null = null;
  const selectedId = workspaceIdSchema.safeParse(settings.data()?.workspaceId);
  if (selectedId.success) {
    const selected = await collection.doc(selectedId.data).get();
    if (selected.exists) {
      const workspace = serialize(selected, uid);
      if (workspace.status === "active") selectedWorkspace = workspace;
    }
  }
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
  const { uid, db, collection, preference } = await ownedWorkspaceContext();
  const fields = workspaceChangeSchema.parse(input);
  const ref = collection.doc(workspaceIdSchema.parse(id));
  await db.runTransaction(async (transaction) => {
    serialize(await transaction.get(ref), uid);
    const settings = await transaction.get(preference);
    transaction.update(ref, {
      ...fields,
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (
      "status" in fields &&
      fields.status === "archived" &&
      settings.data()?.workspaceId === ref.id
    )
      transaction.set(preference, {
        workspaceId: null,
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
