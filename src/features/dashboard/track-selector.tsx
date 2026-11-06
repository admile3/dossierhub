"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useAcademicWorkspaces } from "@/features/workspaces/workspace-context";
import {
  trackRequest,
  trackTypeLabels,
  trackURL,
  type TrackPage,
  type TrackSummary,
} from "@/features/academic-tracks/track-fields";

type Selection = {
  busy: boolean;
  onSelect: (target: { workspaceId: string; trackId: string }) => void;
};
/** Choose a scope without changing the user's ambient workspace preference. */
export function PrimaryTrackSelector(props: Selection) {
  const context = useAcademicWorkspaces();
  const [scope, setScope] = useState("");
  const id = useId();
  const workspaces =
    context?.workspaces.filter((workspace) => workspace.status === "active") ??
    [];
  const fallback =
    workspaces.find((w) => w.id === context?.selected?.id)?.id ??
    workspaces[0]?.id ??
    "";
  const selected = workspaces.find((w) => w.id === (scope || fallback));
  if (context?.loading)
    return <p role="status">Loading available workspaces…</p>;
  if (context?.error)
    return (
      <div className="ui-stack">
        <p role="alert">Workspaces could not be loaded.</p>
        <button
          className="button button-secondary"
          disabled={props.busy || context.busy}
          onClick={() => void context.refresh().catch(() => {})}
        >
          Retry workspaces
        </button>
      </div>
    );
  return (
    <div className="dashboard-track-selector ui-stack">
      {workspaces.length > 0 && (
        <div className="form-field">
          <label htmlFor={id}>Workspace</label>
          <select
            id={id}
            value={selected?.id ?? ""}
            disabled={props.busy}
            onChange={(e) => setScope(e.target.value)}
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {context?.nextCursor && (
        <button
          className="button button-text"
          disabled={props.busy || context.busy}
          onClick={() => void context.loadMore()}
        >
          Load more workspaces
        </button>
      )}
      {selected ? (
        <ScopeTrackChoices
          key={selected.id}
          workspaceId={selected.id}
          workspaceName={selected.name}
          {...props}
        />
      ) : (
        <>
          <p className="muted-text text-sm">
            Choose an active workspace in Academic Tracks to create a track.
          </p>
          <div>
            <Link className="button button-primary" href="/academic-tracks">
              Create Academic Track
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
function ScopeTrackChoices({
  workspaceId,
  workspaceName,
  busy,
  onSelect,
}: Selection & { workspaceId: string; workspaceName: string }) {
  const [page, setPage] = useState<TrackPage | null>(null);
  const [choice, setChoice] = useState("");
  const [reading, setReading] = useState(true);
  const [error, setError] = useState("");
  const id = useId(),
    mounted = useRef(true),
    operation = useRef(false);
  async function load(cursor?: string, signal?: AbortSignal) {
    if (operation.current) return;
    operation.current = true;
    setReading(true);
    setError("");
    try {
      const result = await trackRequest<TrackPage>(
        `/api/academic-workspaces/${workspaceId}/tracks?${new URLSearchParams({ archived: "active", ...(cursor ? { cursor } : {}) })}`,
        { signal },
      );
      if (!mounted.current || signal?.aborted) return;
      setPage((previous) => ({
        ...result,
        tracks: cursor
          ? [
              ...(previous?.tracks ?? []),
              ...result.tracks.filter(
                (t) => !previous?.tracks.some((p) => p.id === t.id),
              ),
            ]
          : result.tracks,
      }));
    } catch {
      if (mounted.current && !signal?.aborted)
        setError(
          "Available tracks could not be loaded. Retry to check access and availability.",
        );
    } finally {
      if (!signal?.aborted) operation.current = false;
      if (mounted.current && !signal?.aborted) setReading(false);
    }
  }
  useEffect(() => {
    mounted.current = true;
    const abort = new AbortController();
    void Promise.resolve().then(() => {
      if (!abort.signal.aborted) void load(undefined, abort.signal);
    });
    return () => {
      mounted.current = false;
      abort.abort();
      operation.current = false;
    };
    // The keyed scope component owns one workspace for its entire lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const tracks =
    page?.tracks.filter((t) => !t.archived && t.workspaceId === workspaceId) ??
    [];
  const only = tracks.length === 1 && !page?.nextCursor ? tracks[0] : undefined;
  const selected: TrackSummary | undefined =
    only ?? tracks.find((t) => t.id === choice);
  return (
    <div className="ui-stack" aria-busy={reading || busy}>
      <p className="muted-text text-sm">
        Available tracks in {workspaceName}. This selects your account primary
        track.
      </p>
      {reading && <p role="status">Loading available tracks…</p>}
      {error && <p role="alert">{error}</p>}
      {error && (
        <div>
          <button
            className="button button-secondary"
            disabled={reading || busy}
            onClick={() => void load(page?.nextCursor ?? undefined)}
          >
            Retry tracks
          </button>
        </div>
      )}
      {!reading && page && tracks.length === 0 && !page.nextCursor && (
        <>
          <p>No available tracks in this workspace.</p>
          <div>
            <Link
              className="button button-primary"
              href={trackURL(workspaceId)}
            >
              Create Academic Track
            </Link>
          </div>
        </>
      )}
      {only ? (
        <p>
          <strong>{only.name}</strong>{" "}
          <span className="muted-text text-sm">
            {trackTypeLabels[only.type]}
          </span>
        </p>
      ) : (
        tracks.length > 0 && (
          <div className="form-field">
            <label htmlFor={id}>Primary academic track</label>
            <select
              id={id}
              value={choice}
              disabled={busy || reading}
              onChange={(e) => setChoice(e.target.value)}
            >
              <option value="">Select a track…</option>
              {tracks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} — {trackTypeLabels[t.type]}
                </option>
              ))}
            </select>
          </div>
        )
      )}
      {page?.nextCursor && (
        <div>
          <button
            className="button button-secondary"
            disabled={reading || busy}
            onClick={() => void load(page.nextCursor!)}
          >
            Load more tracks
          </button>
        </div>
      )}
      {tracks.length > 0 && (
        <div>
          <button
            className="button button-primary"
            disabled={!selected || busy || reading || !!error}
            onClick={() =>
              selected && onSelect({ workspaceId, trackId: selected.id })
            }
          >
            {busy ? "Saving…" : "Set as Primary"}
          </button>
        </div>
      )}
    </div>
  );
}
