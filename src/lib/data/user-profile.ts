import "server-only";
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

// This is the only profile write path. Both inputs come from Admin verification,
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
  return { displayName: snapshot.data()?.displayName as string | null };
}
