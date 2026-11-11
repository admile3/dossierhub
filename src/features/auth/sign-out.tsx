"use client";
import { requestPanelNavigation } from "@/components/shared/use-panel-draft";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function SignOut({ sidebar = false }: { sidebar?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function logout(permitted = false) {
    if (!permitted && !requestPanelNavigation(() => void logout(true))) return;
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
        onClick={() => void logout()}
        disabled={busy}
        aria-busy={busy}
        title={sidebar ? (busy ? "Signing out…" : "Sign out") : undefined}
      >
        {sidebar && <LogOut aria-hidden="true" size={20} />}
        <span className={sidebar ? "workspace-label" : undefined}>
          {busy ? "Signing out…" : "Sign out"}
        </span>
      </button>
      {error && (
        <p role="alert" className="auth-error mt-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
