import "server-only";
import { progressSchema } from "@/schemas/getting-started";
import type { DecodedIdToken, UserRecord } from "firebase-admin/auth";
import { FieldValue } from "firebase-admin/firestore";
import { adminServices } from "@/lib/firebase/admin";

export class AccountUnavailableError extends Error {}
function profilePath(identity: DecodedIdToken) {
  if (
    !identity.uid ||
    identity.uid.length > 128 ||
    identity.uid.includes("/") ||
    [".", ".."].includes(identity.uid)
  )
    throw new AccountUnavailableError();
  return `users/${identity.uid}`;
}

// Only this path writes identity metadata. Both inputs come from Admin verification,
// never from request profile fields or a client-supplied uid.
export async function syncOwnProfile(
  identity: DecodedIdToken,
  user: UserRecord,
) {
  if (identity.uid !== user.uid || user.disabled)
    throw new AccountUnavailableError();
  const ref = adminServices().db.doc(profilePath(identity));
  await adminServices().db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(ref);
    if (snapshot.exists && snapshot.data()?.accountStatus !== "active")
      throw new AccountUnavailableError();
    const metadata = {
      uid: identity.uid,
      displayName: user.displayName ?? null,
      email: user.email ?? null,
      photoURL: user.photoURL ?? null,
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (snapshot.exists) transaction.update(ref, metadata);
    else
      transaction.create(ref, {
        ...metadata,
        gettingStarted: "welcome",
        createdAt: FieldValue.serverTimestamp(),
        accountStatus: "active",
      });
  });
}

export async function ownProfile(identity: DecodedIdToken) {
  // No caller-selectable document path: the verified session owns this resource.
  const snapshot = await adminServices().db.doc(profilePath(identity)).get();
  if (!snapshot.exists || snapshot.data()?.accountStatus !== "active")
    throw new AccountUnavailableError();
  const progress = progressSchema.safeParse(snapshot.data()?.gettingStarted);
  return {
    ...(progress.success ? { gettingStarted: progress.data } : {}),
    displayName: snapshot.data()?.displayName as string | null,
  };
}

export async function saveGettingStarted(
  identity: DecodedIdToken,
  input: unknown,
) {
  const progress = progressSchema.parse(input);
  const db = adminServices().db;
  const ref = db.doc(profilePath(identity));
  await db.runTransaction(async (transaction) => {
    const profile = await transaction.get(ref);
    if (!profile.exists || profile.data()?.accountStatus !== "active")
      throw new AccountUnavailableError();
    transaction.update(ref, { gettingStarted: progress });
  });
  return { saved: true };
}
