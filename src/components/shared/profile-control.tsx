"use client";
import { useEffect, useId, useRef } from "react";
import { UserRound, X } from "lucide-react";
import { SignOut } from "@/features/auth/sign-out";
import { keepDialogFocus } from "./dialog-focus";

/** Existing session actions only; no profile data is fetched or invented. */
export function ProfileControl({
  sidebar = false,
  onSampleSignOut,
}: {
  sidebar?: boolean;
  onSampleSignOut?: () => void;
}) {
  const panel = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeWhenHidden = () => {
      if (desktop.matches !== sidebar) panel.current?.close();
    };
    desktop.addEventListener("change", closeWhenHidden);
    return () => desktop.removeEventListener("change", closeWhenHidden);
  }, [sidebar]);
  return (
    <>
      <button
        type="button"
        className="button workspace-nav-item"
        title="Profile"
        aria-haspopup="dialog"
        aria-controls={id}
        onClick={() => panel.current?.showModal()}
      >
        <UserRound size={20} aria-hidden="true" />
        <span className={sidebar ? "workspace-label" : undefined}>Profile</span>
      </button>
      <dialog
        ref={panel}
        id={id}
        className="appearance-dialog profile-dialog"
        aria-labelledby={`${id}-title`}
        onKeyDown={keepDialogFocus}
      >
        <header className="appearance-panel-header">
          <h2 id={`${id}-title`}>Profile</h2>
          <button
            type="button"
            className="workspace-icon-button"
            aria-label="Close profile"
            onClick={() => panel.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <p className="muted-text">
          Account actions for your signed-in session.
        </p>
        {onSampleSignOut ? (
          <>
            <p className="muted-text text-sm">
              Local demonstration only. Your real session is unchanged.
            </p>
            <button type="button" className="button" onClick={onSampleSignOut}>
              Sample sign out
            </button>
          </>
        ) : (
          <SignOut />
        )}
        <footer className="appearance-panel-footer">
          <button
            type="button"
            className="appearance-done"
            onClick={() => panel.current?.close()}
          >
            Done
          </button>
        </footer>
      </dialog>
    </>
  );
}
