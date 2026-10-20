"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { BriefcaseBusiness, X } from "lucide-react";
import { keepDialogFocus } from "@/components/shared/dialog-focus";
import { workspaceTypes } from "@/schemas/academic-workspace";
import { useAcademicWorkspaces } from "./workspace-context";

export function WorkspaceSwitcher({ sidebar = false }: { sidebar?: boolean }) {
  const context = useAcademicWorkspaces();
  const panel = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const pathname = usePathname();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    panel.current?.close();
  }, [pathname]);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const close = () => {
      if (media.matches !== sidebar) panel.current?.close();
    };
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, [sidebar]);
  if (!context) return null;
  const title = context.loading
    ? "Loading workspaces…"
    : context.error
      ? "Workspace unavailable"
      : (context.selected?.name ??
        (context.workspaces.length
          ? "Choose workspace"
          : "Create a workspace"));
  return (
    <div className="academic-workspace-switcher">
      <button
        ref={trigger}
        type="button"
        className="button button-secondary academic-workspace-trigger"
        aria-label={`Academic workspace: ${title}`}
        title={`Academic workspace: ${title}`}
        aria-haspopup="dialog"
        aria-controls={id}
        onClick={() => {
          setNotice("");
          panel.current?.showModal();
        }}
      >
        <BriefcaseBusiness size={20} aria-hidden="true" />
        <span className={sidebar ? "workspace-label" : undefined}>{title}</span>
      </button>
      <dialog
        ref={panel}
        id={id}
        className="appearance-dialog"
        aria-labelledby={`${id}-title`}
        onKeyDown={keepDialogFocus}
        onClose={() => trigger.current?.focus()}
      >
        <header className="appearance-panel-header">
          <h2 id={`${id}-title`} className="text-xl font-semibold">
            Academic workspace
          </h2>
          <button
            type="button"
            className="workspace-icon-button"
            aria-label="Close workspace switcher"
            onClick={() => panel.current?.close()}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <p className="muted-text text-sm">
          Choose your PhD Defense or Tenure context. Record Library remains
          account-wide.
        </p>
        {context.loading ? (
          <p role="status">Loading academic workspaces…</p>
        ) : (
          <>
            <div className="form-field">
              <label htmlFor={`${id}-selection`}>Current workspace</label>
              <select
                id={`${id}-selection`}
                disabled={context.busy || Boolean(context.error)}
                value={context.selected?.id ?? ""}
                onChange={async (event) => {
                  setNotice("");
                  try {
                    await context.select(event.target.value || null);
                    setNotice("Workspace selection saved.");
                  } catch {
                    /* Context reports the failure. */
                  }
                }}
              >
                <option value="">No workspace selected</option>
                {context.selected &&
                  !context.workspaces.some(
                    (item) => item.id === context.selected!.id,
                  ) && (
                    <option value={context.selected.id}>
                      {context.selected.name} —{" "}
                      {workspaceTypes[context.selected.type]}
                    </option>
                  )}
                {context.workspaces.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} — {workspaceTypes[item.type]}
                  </option>
                ))}
              </select>
            </div>
            {!context.error && context.workspaces.length === 0 && (
              <p>Create your first academic workspace to get started.</p>
            )}
            {context.nextCursor && (
              <button
                className="button"
                type="button"
                disabled={context.busy}
                onClick={() => void context.loadMore()}
              >
                Load more workspaces
              </button>
            )}
          </>
        )}
        {context.error && (
          <div role="alert">
            <p>{context.error}</p>
            <button
              className="button"
              type="button"
              disabled={context.busy}
              onClick={() => void context.refresh().catch(() => {})}
            >
              Retry loading workspaces
            </button>
          </div>
        )}
        <p role="status" className="text-sm">
          {context.busy ? "Saving or loading workspaces…" : notice}
        </p>
        <footer className="appearance-panel-footer">
          <Link
            className="button button-secondary"
            href="/academic-workspaces"
            onClick={() => panel.current?.close()}
          >
            Manage academic workspaces
          </Link>
          <button
            className="button"
            type="button"
            onClick={() => panel.current?.close()}
          >
            Done
          </button>
        </footer>
      </dialog>
    </div>
  );
}
