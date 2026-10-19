"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function SignOut() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/session", {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!response.ok) throw new Error("Sign-out failed");
      // Full navigation discards private client/router state and the current page.
      window.location.replace("/login");
    } catch {
      setError("Unable to sign out. Check your connection and try again.");
      setBusy(false);
      router.refresh();
    }
  }
  return (
    <div>
      <button
        className="button"
        type="button"
        onClick={logout}
        disabled={busy}
        aria-busy={busy}
      >
        {busy ? "Signing out…" : "Sign out"}
      </button>
      {error && (
        <p role="alert" className="auth-error mt-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
