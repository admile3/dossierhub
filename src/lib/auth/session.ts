import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { DecodedIdToken } from "firebase-admin/auth";
import { adminServices } from "@/lib/firebase/admin";

export const SESSION_SECONDS = 60 * 60 * 24 * 5;
export const sessionCookieName =
  process.env.NODE_ENV === "production"
    ? "__Host-dossierhub-session"
    : "dossierhub-session";
export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_SECONDS,
};

export function isInvalidCredential(error: unknown) {
  const code = (error as { code?: string })?.code;
  return [
    "auth/argument-error",
    "auth/invalid-id-token",
    "auth/id-token-expired",
    "auth/id-token-revoked",
    "auth/invalid-session-cookie",
    "auth/session-cookie-expired",
    "auth/session-cookie-revoked",
    "auth/user-disabled",
    "auth/user-not-found",
  ].includes(code ?? "");
}

export async function currentSession(): Promise<DecodedIdToken | null> {
  const value = (await cookies()).get(sessionCookieName)?.value;
  if (!value) return null;
  try {
    // Revocation checking also rejects disabled/deleted Firebase users.
    const identity = await adminServices().auth.verifySessionCookie(
      value,
      true,
    );
    return identity.email_verified &&
      identity.firebase.sign_in_provider === "google.com"
      ? identity
      : null;
  } catch (error) {
    if (isInvalidCredential(error)) return null;
    throw error; // Operational/configuration failures must not look like successful authentication.
  }
}

export async function requireSession() {
  const session = await currentSession();
  if (!session) redirect("/login");
  return session;
}
