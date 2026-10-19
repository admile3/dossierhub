import { NextResponse } from "next/server";
import { z } from "zod";
import { adminServices } from "@/lib/firebase/admin";
import { isSameOrigin } from "@/lib/auth/origin";
import {
  isInvalidCredential,
  SESSION_SECONDS,
  sessionCookieName,
  sessionCookieOptions,
} from "@/lib/auth/session";
import {
  AccountUnavailableError,
  syncOwnProfile,
} from "@/lib/data/user-profile";

export const runtime = "nodejs";
const tokenBody = z.object({ idToken: z.string().min(1).max(16000) }).strict();
function errorResponse(message: string, status: number) {
  return NextResponse.json(
    { error: message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  if (!isSameOrigin(request))
    return errorResponse("Request origin is not allowed.", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return errorResponse("Expected JSON.", 415);
  // Bound the stream before parsing; Content-Length alone is not trustworthy.
  const reader = request.body?.getReader();
  if (!reader) return errorResponse("Missing sign-in token.", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 18000) {
        await reader.cancel();
        return errorResponse("Request is too large.", 413);
      }
      chunks.push(value);
    }
  } catch {
    return errorResponse("Unable to read sign-in request.", 400);
  }
  let body;
  try {
    body = tokenBody.safeParse(
      JSON.parse(Buffer.concat(chunks).toString("utf8")),
    );
  } catch {
    return errorResponse("Invalid sign-in request.", 400);
  }
  if (!body.success) return errorResponse("Invalid sign-in request.", 400);
  try {
    const { auth } = adminServices();
    const identity = await auth.verifyIdToken(body.data.idToken, true);
    const now = Math.floor(Date.now() / 1000);
    if (
      identity.firebase.sign_in_provider !== "google.com" ||
      !identity.email_verified ||
      !Number.isFinite(identity.auth_time) ||
      now - identity.auth_time > 300 ||
      identity.auth_time > now + 30
    ) {
      return errorResponse("Please sign in again with Google.", 401);
    }
    const user = await auth.getUser(identity.uid);
    if (
      !user.emailVerified ||
      !user.providerData.some(
        (provider) => provider.providerId === "google.com",
      )
    ) {
      return errorResponse("A verified Google account is required.", 401);
    }
    await syncOwnProfile(identity, user);
    const cookie = await auth.createSessionCookie(body.data.idToken, {
      expiresIn: SESSION_SECONDS * 1000,
    });
    const response = NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(sessionCookieName, cookie, sessionCookieOptions);
    return response;
  } catch (error) {
    if (isInvalidCredential(error))
      return errorResponse(
        "Your sign-in expired or is invalid. Please try again.",
        401,
      );
    if (error instanceof AccountUnavailableError)
      return errorResponse("This account is unavailable.", 403);
    return errorResponse(
      "Sign-in is temporarily unavailable. Please try again later.",
      503,
    );
  }
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request))
    return errorResponse("Request origin is not allowed.", 403);
  // Device-local sign-out: clear even invalid/expired cookies without needing Admin credentials.
  const response = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(sessionCookieName, "", {
    ...sessionCookieOptions,
    maxAge: 0,
    expires: new Date(0),
  });
  return response;
}
