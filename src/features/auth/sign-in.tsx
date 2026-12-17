"use client";
import { useEffect, useState, useCallback, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  GoogleAuthProvider,
  getRedirectResult,
  inMemoryPersistence,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from "firebase/auth";
import { firebaseServices, redirectAuth } from "@/lib/firebase/client";
import { authenticationError } from "./errors";

const marker = "dossierhub.google.return";
const preview =
  "dossierhub-git-feature-concept-d-redesign-admile3s-projects.vercel.app";
export function mobileRedirect(host: string, agent: string, touches: number) {
  return (
    host === preview &&
    (/Android|iPhone|iPad|iPod/i.test(agent) ||
      (/Macintosh/i.test(agent) && touches > 1))
  );
}
function isMobilePreview() {
  return mobileRedirect(
    location.hostname,
    navigator.userAgent,
    navigator.maxTouchPoints,
  );
}
const subscribe = () => () => {};
export function SignIn() {
  const router = useRouter();
  const [step, setStep] = useState<
    "popup" | "redirect" | "return" | "session" | null
  >(null);
  const [error, setError] = useState("");
  const [slow, setSlow] = useState(false);
  const mobile = useSyncExternalStore(subscribe, isMobilePreview, () => false);
  const busy = step !== null;
  const login = useCallback(
    async (mode: "popup" | "redirect" | "return") => {
      setStep(mode);
      setError("");
      setSlow(false);
      let auth: Auth | undefined;
      try {
        if (
          !window.isSecureContext ||
          (mode === "popup" && typeof window.open !== "function")
        ) {
          setError(
            "Sign-in requires a secure connection and a supported browser.",
          );
          return;
        }
        auth = mode === "popup" ? firebaseServices().auth : redirectAuth();
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        if (mode === "redirect") {
          sessionStorage.setItem(marker, "1");
          await signInWithRedirect(auth, provider);
          return;
        }
        if (mode === "popup") await setPersistence(auth, inMemoryPersistence);
        const result =
          mode === "return"
            ? await getRedirectResult(auth)
            : await signInWithPopup(auth, provider);
        if (!result) {
          setError(
            "Google didn’t finish signing you in. Try again or use a popup.",
          );
          return;
        }
        setStep("session");
        const idToken = await result.user.getIdToken(true);
        const response = await fetch("/api/auth/session", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ idToken }),
          signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          setError(
            body?.error ||
              "Unable to establish a secure session. Please try again.",
          );
          return;
        }
        router.replace("/dashboard");
        router.refresh();
      } catch (reason) {
        if (mode === "redirect") {
          try {
            sessionStorage.removeItem(marker);
          } catch {
            /* Storage unavailable. */
          }
        }
        setError(authenticationError(reason));
      } finally {
        if (auth) await signOut(auth).catch(() => undefined);
        setStep(null);
      }
    },
    [router],
  );

  useEffect(() => {
    if (location.hostname !== preview) return;
    function resume() {
      try {
        if (sessionStorage.getItem(marker) !== "1") return;
        // Consume once, including on React Strict Mode remount and browser Back.
        sessionStorage.removeItem(marker);
        void login("return");
      } catch {
        setError(
          "This browser blocked sign-in storage. Try a popup or open the link in Safari.",
        );
      }
    }
    resume();
    window.addEventListener("pageshow", resume);
    return () => window.removeEventListener("pageshow", resume);
  }, [login]);

  useEffect(() => {
    if (!busy) return;
    const timer = window.setTimeout(() => setSlow(true), 15000);
    return () => window.clearTimeout(timer);
  }, [busy]);

  return (
    <div>
      <button
        className="button"
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={() => login(isMobilePreview() ? "redirect" : "popup")}
      >
        {busy ? "Signing in…" : "Continue with Google"}
      </button>
      <p className="mt-4 text-sm" role="status" aria-live="polite">
        {step === "popup"
          ? "Complete sign-in in the Google popup."
          : step === "redirect"
            ? "Opening Google in this tab…"
            : busy
              ? "Finishing sign-in…"
              : ""}
      </p>
      {error && (
        <p className="auth-error mt-2 text-sm" role="alert">
          {error}
        </p>
      )}
      {busy && slow && (
        <button
          className="underline mt-4"
          type="button"
          onClick={() => location.reload()}
        >
          Sign-in stuck? Reload to retry
        </button>
      )}
      {!busy && mobile && (
        <button
          className="underline mt-4 text-sm"
          type="button"
          onClick={() => login("popup")}
        >
          Use a popup instead
        </button>
      )}
    </div>
  );
}
