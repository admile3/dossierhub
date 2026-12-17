"use client";
import { useToast } from "@/components/shared/toast-provider";
import { useEffect, useRef, useState } from "react";
import {
  workspaceTypes,
  workspaceNameSchema,
  type AcademicWorkspace,
  type WorkspacePage,
} from "@/schemas/academic-workspace";
import { WorkspaceCreate } from "./workspace-create";
import {
  useAcademicWorkspaces,
  workspaceMutation,
  workspaceRequest,
} from "./workspace-context";

function revealAlert(alert: HTMLDivElement | null) {
  alert?.scrollIntoView?.({ block: "nearest" });
}

function focusRename(field: HTMLInputElement | null) {
  field?.focus();
}

export function WorkspaceManager({
  focusCreate = false,
}: {
  focusCreate?: boolean;
}) {
  const toast = useToast();
  const context = useAcademicWorkspaces();
  const [status, setStatus] = useState<"all" | "active" | "archived">("all");
  const [page, setPage] = useState<WorkspacePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const revision = useRef(0);
  useEffect(() => {
    let cancelled = false;
    const current = ++revision.current;
    workspaceRequest<WorkspacePage>("/api/academic-workspaces?status=all")
      .then((result) => {
        if (!cancelled && current === revision.current) {
          setPage(result);
          setLoading(false);
        }
      })
      .catch((error) => {
        if (!cancelled && current === revision.current) {
          setError(
            error instanceof Error
              ? error.message
              : "Unable to load workspaces.",
          );
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);
  async function loadPage(view: typeof status = status, cursor?: string) {
    const current = ++revision.current;
    setLoading(true);
    try {
      const result = await workspaceRequest<WorkspacePage>(
        `/api/academic-workspaces?status=${view}${cursor ? `&cursor=${cursor}` : ""}`,
      );
      if (current === revision.current)
        setPage((old) =>
          cursor && old
            ? {
                ...result,
                workspaces: [
                  ...old.workspaces,
                  ...result.workspaces.filter(
                    (item) =>
                      !old.workspaces.some(
                        (previous) => previous.id === item.id,
                      ),
                  ),
                ],
              }
            : result,
        );
    } catch (error) {
      if (current === revision.current)
        setError(
          error instanceof Error ? error.message : "Unable to load workspaces.",
        );
      throw error;
    } finally {
      if (current === revision.current) setLoading(false);
    }
  }
  if (!context) return null;
  const disabled = busy || context.busy;
  async function change(
    operation: () => Promise<unknown>,
    message: string,
    notification?: string,
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    let saved = false;
    try {
      await operation();
      saved = true;
      if (notification) toast.success(notification);
      setEditing(null);
      await context!.refresh();
      await loadPage();
      setNotice(message);
    } catch (error) {
      if (notification)
        toast.error(
          saved
            ? `${notification}, but refresh failed`
            : "Unable to save workspace",
        );
      setError(
        `${error instanceof Error ? error.message : "Unable to save workspace."} If a save was submitted, reload to confirm its result before retrying.`,
      );
      throw error;
    } finally {
      setBusy(false);
    }
  }
  const selectedId = context.selected?.id;
  const order = (item: AcademicWorkspace) =>
    item.id === selectedId ? 0 : item.status === "active" ? 1 : 2;
  const rows = [...(page?.workspaces ?? [])].sort(
    (a, b) => order(a) - order(b),
  );
  const nextCursor = page?.nextCursor;
  return (
    <div className="ui-section workspace-manager">
      <section
        className="workspace-register"
        aria-labelledby="workspace-list-title"
      >
        <div className="workspace-register-heading">
          <h2 id="workspace-list-title" className="text-xl font-semibold">
            Your workspaces
          </h2>
          <a
            className="workspace-create-jump text-link"
            href="#workspace-create-title"
          >
            New workspace
          </a>
        </div>
        <div
          className="workspace-status-filter"
          role="group"
          aria-label="Filter workspaces"
        >
          {(["all", "active", "archived"] as const).map((view) => (
            <button
              key={view}
              type="button"
              className="workspace-filter-option"
              aria-pressed={status === view}
              disabled={disabled}
              onClick={() => {
                setStatus(view);
                setPage(null);
                setEditing(null);
                setError("");
                setNotice("");
                void loadPage(view).catch(() => {});
              }}
            >
              {view[0].toUpperCase() + view.slice(1)}
            </button>
          ))}
        </div>
        {(error || context.error) && (
          <div role="alert" ref={revealAlert} className="surface-card">
            <p>{error || context.error}</p>
            <button
              className="button"
              type="button"
              disabled={disabled || loading}
              onClick={() => {
                setError("");
                void context.refresh().catch(() => {});
                void loadPage().catch(() => {});
              }}
            >
              Reload workspaces
            </button>
          </div>
        )}
        <p role="status" className="text-sm">
          {notice}
        </p>
        {loading && <p role="status">Loading {status} workspaces…</p>}
        {!loading && !error && !context.error && rows.length === 0 && (
          <p className="surface-card muted-text">
            {status === "all"
              ? "No academic workspaces yet. Choose a path to create your first workspace."
              : status === "active"
                ? "No active academic workspaces. Create one or restore an archived workspace."
                : "No archived academic workspaces."}
          </p>
        )}
        <div className="workspace-management-grid">
          {rows.map((item: AcademicWorkspace) => (
            <article
              key={item.id}
              className="workspace-entry"
              aria-current={selectedId === item.id ? "true" : undefined}
              data-status={item.status}
            >
              <div>
                {selectedId === item.id && (
                  <p className="workspace-current-label">Current workspace</p>
                )}
                <h3>{item.name}</h3>
                <p className="muted-text text-sm">
                  {workspaceTypes[item.type]} ·{" "}
                  {item.status === "active" ? "Active" : "Archived"}
                </p>
              </div>
              {editing === item.id ? (
                <form
                  className="grid min-w-0 ui-stack"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const result = workspaceNameSchema.safeParse(editName);
                    if (!result.success) {
                      setError("Enter a workspace name of 1–150 characters.");
                      return;
                    }
                    void change(
                      () =>
                        workspaceRequest(
                          `/api/academic-workspaces/${item.id}`,
                          workspaceMutation({ name: result.data }),
                        ),
                      "Workspace renamed.",
                      "Workspace saved",
                    ).catch(() => {});
                  }}
                >
                  <label className="form-field">
                    New workspace name
                    <input
                      required
                      ref={focusRename}
                      maxLength={150}
                      value={editName}
                      disabled={disabled}
                      onChange={(event) => setEditName(event.target.value)}
                    />
                  </label>
                  <div className="flex flex-wrap items-center ui-inline">
                    <button
                      className="button"
                      type="submit"
                      disabled={disabled}
                    >
                      Save name
                    </button>
                    <button
                      type="button"
                      className="button button-secondary"
                      disabled={disabled}
                      onClick={() => setEditing(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="workspace-entry-actions">
                  {item.status === "active" && selectedId !== item.id && (
                    <button
                      className="button"
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        void change(
                          () => context.select(item.id),
                          "Workspace selection saved.",
                        ).catch(() => {})
                      }
                    >
                      Select<span className="sr-only"> {item.name}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={disabled}
                    onClick={() => {
                      setEditing(item.id);
                      setEditName(item.name);
                    }}
                  >
                    Rename<span className="sr-only"> {item.name}</span>
                  </button>
                  <button
                    type="button"
                    className="button button-secondary"
                    disabled={disabled}
                    onClick={() =>
                      void change(
                        () =>
                          workspaceRequest(
                            `/api/academic-workspaces/${item.id}`,
                            workspaceMutation({
                              status:
                                item.status === "active"
                                  ? "archived"
                                  : "active",
                            }),
                          ),
                        item.status === "active"
                          ? "Workspace archived. Another active workspace has been selected if available."
                          : "Workspace restored. An existing active selection has been preserved.",
                        item.status === "active"
                          ? "Workspace archived"
                          : "Workspace restored",
                      ).catch(() => {})
                    }
                  >
                    {item.status === "active" ? "Archive" : "Restore"}
                    <span className="sr-only"> {item.name}</span>
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
        {nextCursor && (
          <button
            type="button"
            className="button button-secondary"
            disabled={disabled || loading}
            onClick={() => void loadPage(status, nextCursor).catch(() => {})}
          >
            Load more {status} workspaces
          </button>
        )}
        {context.selected && (
          <button
            type="button"
            className="text-link workspace-clear"
            disabled={disabled}
            onClick={() =>
              void change(
                () => context.select(null),
                "No academic workspace selected.",
              ).catch(() => {})
            }
          >
            Clear current selection
          </button>
        )}
      </section>
      <WorkspaceCreate
        disabled={disabled}
        focusCreate={focusCreate}
        onError={setError}
        onCreate={async (input) => {
          await change(
            () =>
              workspaceRequest(
                "/api/academic-workspaces",
                workspaceMutation(input, "POST"),
              ),
            "Workspace created. Your selection has been updated if needed.",
            "Workspace created",
          );
        }}
      />
    </div>
  );
}
