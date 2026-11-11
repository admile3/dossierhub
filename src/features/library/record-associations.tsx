"use client";
import { useEffect, useId, useRef, useState } from "react";
import { RecordModal } from "./record-modal";
import {
  useAcademicWorkspaces,
  workspaceMutation,
} from "@/features/workspaces/workspace-context";
import { trackRequest } from "@/features/academic-tracks/track-fields";
type Row = {
  id: string;
  title: string;
  status: string;
  workspaceIds: string[];
  revision: number;
};
export function RecordAssociations({
  onChanged,
  disabled,
}: {
  onChanged: () => void;
  disabled: boolean;
}) {
  const context = useAcademicWorkspaces(),
    workspace = context?.selected;
  const [open, setOpen] = useState(false),
    [rows, setRows] = useState<Row[]>([]),
    [cursor, setCursor] = useState<string | null>(null),
    [loading, setLoading] = useState(false),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const title = useId(),
    busy = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function load(after?: string) {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError("");
    try {
      const r = await trackRequest<{
        records: Row[];
        nextCursor: string | null;
      }>(
        `/api/academic-records/associations${after ? `?cursor=${after}` : ""}`,
      );
      if (mounted.current) {
        setRows((old) => (after ? [...old, ...r.records] : r.records));
        setCursor(r.nextCursor);
      }
    } catch {
      if (mounted.current)
        setError("Existing records could not be loaded. Retry.");
    } finally {
      busy.current = false;
      if (mounted.current) setLoading(false);
    }
  }
  async function change(row: Row) {
    if (!workspace || busy.current) return;
    busy.current = true;
    setSaving(true);
    setError("");
    const present = row.workspaceIds.includes(workspace.id);
    try {
      const result = await trackRequest<{ revision: number }>(
        `/api/academic-records/${row.id}/workspaces`,
        workspaceMutation({
          workspaceId: workspace.id,
          action: present ? "remove" : "add",
          revision: row.revision,
        }),
      );
      if (mounted.current) {
        setRows((old) =>
          old.map((r) =>
            r.id === row.id
              ? {
                  ...r,
                  revision: result.revision,
                  workspaceIds: present
                    ? r.workspaceIds.filter((id) => id !== workspace.id)
                    : [...r.workspaceIds, workspace.id],
                }
              : r,
          ),
        );
        onChanged();
      }
    } catch {
      if (mounted.current)
        setError(
          "The association could not be confirmed. Reload records before retrying.",
        );
    } finally {
      busy.current = false;
      if (mounted.current) setSaving(false);
    }
  }
  return (
    <>
      <button
        className="button button-secondary"
        disabled={disabled || !workspace}
        onClick={() => {
          setOpen(true);
          void load();
        }}
      >
        Existing records
      </button>
      {open && (
        <RecordModal
          className="record-association-modal"
          closeLabel="Close existing records"
          titleId={title}
          message=""
          onAfterClose={() => setOpen(false)}
          eyebrow="SHARED RECORDS"
          onRequestClose={() => !busy.current && setOpen(false)}
          footer={
            <button
              className="button button-secondary"
              disabled={saving || loading}
              onClick={() => setOpen(false)}
            >
              Done
            </button>
          }
        >
          <div className="grid min-w-0 ui-grid">
            <h2 id={title} className="text-xl font-semibold">
              Records for {workspace?.name}
            </h2>
            <p>
              Add an existing record to this workspace without copying it or its
              attachments. Editing a shared record updates it in every
              associated workspace.
            </p>
            <p className="muted-text text-sm">
              Removing an association keeps the record and attachments. Existing
              evidence links in this workspace become unavailable until it is
              added again.
            </p>
            {error && <p role="alert">{error}</p>}
            {loading && <p role="status">Loading existing records…</p>}
            {!loading && !rows.length && (
              <p>
                No existing records yet. Close this dialog and Add Record to
                create one here.
              </p>
            )}
            <ul className="reference-picker-results grid min-w-0 ui-inline">
              {rows.map((r) => (
                <li key={r.id} className="surface-card grid min-w-0 ui-tight">
                  <strong>{r.title}</strong>
                  <p className="muted-text text-sm">
                    {r.status} ·{" "}
                    {r.workspaceIds.length
                      ? "Shared canonical record"
                      : "Not assigned to a workspace"}
                  </p>
                  <button
                    className="button button-secondary"
                    disabled={saving || loading}
                    onClick={() => void change(r)}
                  >
                    {r.workspaceIds.includes(workspace?.id ?? "")
                      ? "Remove from workspace"
                      : "Add to workspace"}
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap ui-inline">
              <button
                className="button button-secondary"
                disabled={saving || loading}
                onClick={() => void load()}
              >
                Reload records
              </button>
              {cursor && (
                <button
                  className="button button-secondary"
                  disabled={saving || loading}
                  onClick={() => void load(cursor)}
                >
                  Load more
                </button>
              )}
            </div>
          </div>
        </RecordModal>
      )}
    </>
  );
}
