import { FirebaseConfigurationError } from "@/lib/firebase/client";
export function authenticationError(error: unknown): string {
  if (error instanceof FirebaseConfigurationError) return error.message;
  const code = (error as { code?: string })?.code;
  switch (code) {
    case "auth/popup-blocked":
      return "Your browser blocked the sign-in popup. Allow popups for this site and try again.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Sign-in was cancelled. You can try again when you are ready.";
    case "auth/operation-not-supported-in-this-environment":
    case "auth/web-storage-unsupported":
      return "This browser cannot complete sign-in. Try a supported browser outside private browsing.";
    case "auth/network-request-failed":
      return "Unable to connect. Check your connection and try again.";
    case "auth/unauthorized-domain":
    case "auth/operation-not-allowed":
    case "auth/invalid-api-key":
      return "Sign-in is not configured for this domain. Please contact the administrator.";
    case "auth/user-disabled":
      return "This account is unavailable. Please contact the administrator.";
    default:
      return "Unable to sign in. Please try again.";
  }
}
