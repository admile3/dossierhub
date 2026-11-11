import "server-only";
import { adminServices } from "@/lib/firebase/admin";
import { currentSession } from "@/lib/auth/session";
import { ownProfile } from "./user-profile";
import { RecordAccessError } from "./record-errors";
import { workspaceIdSchema } from "@/schemas/academic-workspace";

/** Selection is context only: every operation independently verifies ownership/lifecycle. */
export async function selectedWorkspaceId(identity?: {
  uid: string;
}): Promise<string | null> {
  const verified = identity ? null : await currentSession();
  if (!identity && !verified)
    throw new RecordAccessError(401, "Please sign in.");
  if (verified) await ownProfile(verified);
  const session = identity ?? verified!;
  const db = adminServices().db;
  const preference = (
    await db.doc(`users/${session.uid}/preferences/academicWorkspace`).get()
  ).data();
  if (!preference?.workspaceId) return null;
  try {
    return await authorizeWorkspace(session.uid, preference.workspaceId);
  } catch (error) {
    if (error instanceof RecordAccessError && [404, 409].includes(error.status))
      return null;
    throw error;
  }
}
export async function authorizeWorkspace(
  uid: string,
  input: unknown,
  write = false,
) {
  const id = workspaceIdSchema.safeParse(input);
  if (!id.success) throw new RecordAccessError(404, "Workspace unavailable.");
  const data = (
    await adminServices()
      .db.doc(`users/${uid}/academicWorkspaces/${id.data}`)
      .get()
  ).data();
  if (
    !data ||
    data.ownerUid !== uid ||
    data.id !== id.data ||
    data.schemaVersion !== 1 ||
    !["active", "archived"].includes(data.status)
  )
    throw new RecordAccessError(404, "Workspace unavailable.");
  if (data.status !== "active")
    throw new RecordAccessError(
      409,
      write
        ? "Restore this workspace before changing its information."
        : "Choose an active workspace.",
    );
  return id.data;
}
export const WORKSPACE_READ_LIMIT = 200;
export function checkWorkspaceReadSize(size: number) {
  if (size > WORKSPACE_READ_LIMIT)
    throw new RecordAccessError(
      409,
      "This workspace exceeds the bounded read limit. Indexed queries require project-owner approval; no data was removed.",
    );
}
