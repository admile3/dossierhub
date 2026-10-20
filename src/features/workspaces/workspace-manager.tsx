"use client";
import { useId, useRef, useState } from "react";
import {
  workspaceTypes,
  workspaceInputSchema,
  workspaceNameSchema,
  type AcademicWorkspace,
  type WorkspacePage,
} from "@/schemas/academic-workspace";
import {
  useAcademicWorkspaces,
  workspaceMutation,
  workspaceRequest,
} from "./workspace-context";

export function WorkspaceManager() {
  const context = useAcademicWorkspaces();
  const formId = useId();
  const [status, setStatus] = useState<"active" | "archived">("active");
  const [archived, setArchived] = useState<WorkspacePage | null>(null);
  const [archivedLoading, setArchivedLoading] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<"phd_defense" | "tenure">("phd_defense");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const archivedRevision = useRef(0);
  async function loadArchived(cursor?: string) {
    const current = ++archivedRevision.current;
    setArchivedLoading(true);
    try {
      const page = await workspaceRequest<WorkspacePage>(
        `/api/academic-workspaces?status=archived${cursor ? `&cursor=${cursor}` : ""}`,
      );
      if (current === archivedRevision.current)
        setArchived((old) =>
          cursor && old
            ? {
                ...page,
                workspaces: [
                  ...old.workspaces,
                  ...page.workspaces.filter(
                    (item) =>
                      !old.workspaces.some(
                        (previous) => previous.id === item.id,
                      ),
                  ),
                ],
              }
            : page,
        );
    } catch (error) {
      if (current === archivedRevision.current)
        setError(
          error instanceof Error
            ? error.message
            : "Unable to load archived workspaces.",
        );
    } finally {
      if (current === archivedRevision.current) setArchivedLoading(false);
    }
  }
  if (!context) return null;
  const disabled = busy || context.busy;
  async function change(operation: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await operation();
      setEditing(null);
      await context!.refresh();
      if (status === "archived") await loadArchived();
      setNotice(message);
    } catch (error) {
      setError(
        `${error instanceof Error ? error.message : "Unable to save workspace."} If a save was submitted, reload to confirm its result before retrying.`,
      );
    } finally {
      setBusy(false);
    }
  }
  const rows =
    status === "active" ? context.workspaces : (archived?.workspaces ?? []);
  const loading = status === "active" ? context.loading : archivedLoading;
  const nextCursor =
    status === "active" ? context.nextCursor : archived?.nextCursor;
  return (
    <div className="ui-section grid min-w-0 ui-stack">
      <section
        className="surface-card grid min-w-0 ui-stack"
        aria-labelledby="workspace-create-title"
      >
        <h2 id="workspace-create-title" className="text-xl font-semibold">
          Create an academic workspace
        </h2>
        <p className="muted-text text-sm">
          Keep separate PhD Defense and Tenure contexts, including multiple
          workspaces of the same type. Your records and documents stay in the
          account-wide Library.
        </p>
        <form
          className="grid min-w-0 ui-stack"
          onSubmit={(event) => {
            event.preventDefault();
            const parsed = workspaceInputSchema.safeParse({ name, type });
            if (!parsed.success) {
              setError(
                "Enter a workspace name of 1–150 characters and choose a supported type.",
              );
              return;
            }
            void change(async () => {
              await workspaceRequest(
                "/api/academic-workspaces",
                workspaceMutation(parsed.data, "POST"),
              );
              setName("");
            }, "Workspace created. Select it when you are ready.");
          }}
        >
          <label className="form-field">
            Workspace name
            <input
              required
              maxLength={150}
              value={name}
              disabled={disabled}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. PhD Defense — Biology"
            />
          </label>
          <div className="form-field">
            <label htmlFor={`${formId}-type`}>Workspace type</label>
            <select
              id={`${formId}-type`}
              value={type}
              disabled={disabled}
              onChange={(event) => setType(event.target.value as typeof type)}
            >
              {Object.entries(workspaceTypes).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <button className="button" type="submit" disabled={disabled}>
              {busy ? "Saving…" : "Create workspace"}
            </button>
          </div>
        </form>
      </section>
      <section
        className="grid min-w-0 ui-stack"
        aria-labelledby="workspace-list-title"
      >
        <div className="flex flex-wrap items-center ui-inline">
          <h2 id="workspace-list-title" className="text-xl font-semibold">
            Your academic workspaces
          </h2>
          <div className="form-field">
            <label htmlFor={`${formId}-status`}>Show workspaces</label>
            <select
              id={`${formId}-status`}
              value={status}
              disabled={disabled}
              onChange={(event) => {
                const nextStatus = event.target.value as typeof status;
                archivedRevision.current++;
                setArchivedLoading(false);
                setStatus(nextStatus);
                if (nextStatus === "archived") void loadArchived();
                setEditing(null);
                setError("");
                setNotice("");
              }}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>
        {(error || context.error) && (
          <div role="alert" className="surface-card">
            <p>{error || context.error}</p>
            <button
              className="button"
              type="button"
              disabled={disabled || loading}
              onClick={() => {
                setError("");
                void context.refresh().catch(() => {});
                if (status === "archived") void loadArchived();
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
            {status === "active"
              ? "No active academic workspaces yet. Create one above to get started."
              : "No archived academic workspaces."}
          </p>
        )}
        <div className="grid ui-grid workspace-management-grid">
          {rows.map((item: AcademicWorkspace) => (
            <article
              key={item.id}
              className="surface-card grid min-w-0 ui-stack"
            >
              <div>
                <h3 className="text-lg font-semibold">{item.name}</h3>
                <p className="muted-text text-sm">
                  {workspaceTypes[item.type]} ·{" "}
                  {item.status === "active" ? "Active" : "Archived"}
                  {context.selected?.id === item.id ? " · Selected" : ""}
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
                    );
                  }}
                >
                  <label className="form-field">
                    New workspace name
                    <input
                      required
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
                <div className="flex flex-wrap items-center ui-inline">
                  {status === "active" && (
                    <button
                      className="button"
                      type="button"
                      disabled={disabled || context.selected?.id === item.id}
                      onClick={() =>
                        void change(
                          () => context.select(item.id),
                          "Workspace selection saved.",
                        )
                      }
                    >
                      {context.selected?.id === item.id ? "Selected" : "Select"}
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
                                status === "active" ? "archived" : "active",
                            }),
                          ),
                        status === "active"
                          ? "Workspace archived. If selected, its working context has been cleared."
                          : "Workspace restored. Select it when you are ready.",
                      )
                    }
                  >
                    {status === "active" ? "Archive" : "Restore"}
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
            onClick={() =>
              status === "active"
                ? void context.loadMore()
                : void loadArchived(nextCursor)
            }
          >
            Load more {status} workspaces
          </button>
        )}
        {context.selected && (
          <button
            type="button"
            className="button button-secondary"
            disabled={disabled}
            onClick={() =>
              void change(
                () => context.select(null),
                "No academic workspace selected.",
              )
            }
          >
            Clear current selection
          </button>
        )}
      </section>
    </div>
  );
}
