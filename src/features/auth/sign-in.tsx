"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  GoogleAuthProvider,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signOut,
  type Auth,
} from "firebase/auth";
import { firebaseServices } from "@/lib/firebase/client";
import { authenticationError } from "./errors";

export function SignIn() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function login() {
    setBusy(true);
    setError("");
    let auth: Auth | undefined;
    try {
      if (!window.isSecureContext || typeof window.open !== "function") {
        setError(
          "Sign-in requires a secure connection and a browser that supports popups.",
        );
        return;
      }
      auth = firebaseServices().auth;
      // The browser obtains a short-lived token only; the server owns the session.
      await setPersistence(auth, inMemoryPersistence);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: "select_account" });
      const credential = await signInWithPopup(auth, provider);
      const idToken = await credential.user.getIdToken(true);
      const response = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      if (!response.ok) {
        const body = await response.json();
        setError(
          body.error ??
            "Unable to establish a secure session. Please try again.",
        );
        return;
      }
      router.replace("/dashboard");
      router.refresh();
    } catch (error) {
      setError(authenticationError(error));
    } finally {
      // Do not retain a refresh token in browser persistence after cookie exchange.
      if (auth) await signOut(auth).catch(() => undefined);
      setBusy(false);
    }
  }
  return (
    <div>
      <button
        className="button"
        type="button"
        onClick={login}
        disabled={busy}
        aria-busy={busy}
      >
        {busy ? "Signing in…" : "Continue with Google"}
      </button>
      <p className="mt-4 text-sm" role="status" aria-live="polite">
        {busy ? "Complete sign-in in the Google popup." : ""}
      </p>
      {error && (
        <p className="auth-error mt-2 text-sm" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
