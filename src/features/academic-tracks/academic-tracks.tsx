"use client";
import { useCallback, useEffect, useRef, useState, useId } from "react";
import { Plus, ChevronUp, ChevronDown, RefreshCw } from "lucide-react";
import { PageHeader, ModuleToolbar } from "@/components/shared/page-header";
import { WorkspaceFrame } from "@/components/shared/workspace-frame";
import { PanelEmptyState } from "@/components/shared/panel-section";
import { SegmentedControl } from "@/components/shared/visual";
import { RecordModal } from "@/features/library/record-modal";
import { type Confirmation } from "@/components/shared/confirmation";
import { useToast } from "@/components/shared/toast-provider";
import {
  useAcademicWorkspaces,
  workspaceMutation,
} from "@/features/workspaces/workspace-context";
import {
  TRACK_LIMITS,
  type AcademicTrack,
  type TrackInput,
  milestoneFieldsSchema,
} from "@/schemas/academic-track";
import { recordIdSchema } from "@/schemas/record";
import {
  TrackRequestError,
  trackRequest,
  trackURL,
  type TrackPage,
} from "./track-fields";
import { TrackOverview, TrackDetail } from "./track-views";
import {
  CreateTrackEditor,
  TrackEditor,
  MilestoneEditor,
} from "./track-editors";
import { useTrackOverviewPreference } from "./overview-preference";
import { useTrackNavigation, parseTrackLocation } from "./track-navigation";

type PanelState = (
  | { kind: "create" }
  | { kind: "track"; track: AcademicTrack }
  | { kind: "milestone"; track: AcademicTrack; milestoneId?: string }
) & { epoch?: number };
export function AcademicTracks() {
  const [overviewCollapsed, setOverviewCollapsed] =
    useTrackOverviewPreference();
  const overviewId = useId();
  const historyHeading = useRef<HTMLHeadingElement>(null);
  const context = useAcademicWorkspaces(),
    toast = useToast();
  const [panel, setPanel] = useState<PanelState | null>(null),
    [filter, setFilter] = useState("All"),
    [pageSnapshot, setPage] = useState<(TrackPage & { scope: string }) | null>(
      null,
    ),
    [snapshot, setSelected] = useState<AcademicTrack | null>(null),
    [currentTrackTarget, setCurrentTrack] = useState<{
      workspaceId: string;
      trackId: string;
    } | null>(null);
  const [error, setError] = useState(""),
    [currentError, setCurrentError] = useState(""),
    [busy, setBusy] = useState(false),
    [moreBusy, setMoreBusy] = useState(false),
    [reload, setReload] = useState(0),
    [confirmation, setConfirmation] = useState<Confirmation>();
  const operation = useRef(false),
    mounted = useRef(true),
    opener = useRef<HTMLElement | null>(null),
    main = useRef<HTMLDivElement>(null),
    currentTrack = useRef<AcademicTrack | null>(null),
    sequence = useRef(0),
    listSequence = useRef(0),
    priorWorkspace = useRef<string | null>(null),
    switchingLink = useRef(false);
  const [unavailableTrack, setUnavailableTrack] = useState("");
  const ownRevisions = useRef(new Map<string, number>());
  const panelSerial = useRef(0);
  function showPanel(next: PanelState) {
    setPanel({ ...next, epoch: ++panelSerial.current });
  }
  const closePanel = useCallback(() => setPanel(null), []);
  const isBusy = useCallback(
    () => operation.current || !!confirmation,
    [confirmation],
  );
  const acceptLocation = useCallback(() => {
    setPanel(null);
    setError("");
  }, []);
  const navigation = useTrackNavigation(acceptLocation, isBusy);
  const wid = context?.selected?.id ?? null,
    workspaceName = context?.selected?.name ?? "";
  let target: { workspaceId: string | null; trackId: string | null } = {
      workspaceId: null,
      trackId: null,
    },
    invalid = "";
  try {
    if (navigation.url) target = parseTrackLocation(navigation.url);
  } catch {
    invalid =
      "This Academic Tracks link is invalid. Return to Academic Tracks to continue.";
  }
  const mismatch = !!target.workspaceId && !!wid && target.workspaceId !== wid,
    trackId =
      target.trackId ??
      (currentTrackTarget?.workspaceId === wid
        ? currentTrackTarget.trackId
        : null);
  const locationReady = !!navigation.url;
  const listScope = `${wid}:${filter}`;
  const page = pageSnapshot?.scope === listScope ? pageSnapshot : null;
  const selected =
    snapshot?.id === trackId && snapshot.workspaceId === wid ? snapshot : null;
  const focusTrackId = selected?.id ?? null;
  const focusInitialized = useRef(false);
  useEffect(() => {
    if (!focusInitialized.current) {
      focusInitialized.current = true;
      return;
    }
    const heading = main.current?.querySelector<HTMLElement>(
      focusTrackId ? "#selected-track-heading" : "h1",
    );
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }, [focusTrackId]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (
      priorWorkspace.current &&
      wid !== priorWorkspace.current &&
      !switchingLink.current
    )
      navigation.navigate(wid ? trackURL(wid) : "/academic-tracks", true);
    if (wid !== priorWorkspace.current) switchingLink.current = false;
    priorWorkspace.current = wid;
  });
  function captureFocus() {
    const element = document.activeElement as HTMLElement | null;
    opener.current =
      element?.closest(".attachment-more")?.querySelector("summary") ?? element;
  }
  function restoreFocus() {
    if (opener.current?.isConnected) {
      opener.current.focus();
      return;
    }
    const heading = main.current?.querySelector<HTMLElement>("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }
  const readCurrent = useCallback(
    (signal?: AbortSignal) => {
      if (!wid) return Promise.resolve();
      return trackRequest<{ state: string; track: AcademicTrack | null }>(
        `/api/academic-workspaces/${wid}/tracks/current`,
        { signal },
      )
        .then((result) => {
          if (signal?.aborted || !mounted.current) return;
          setCurrentTrack(
            result.track
              ? { workspaceId: wid, trackId: result.track.id }
              : null,
          );
          setCurrentError(
            result.state === "conflict"
              ? "This workspace has multiple nonarchived tracks. Review and explicitly archive alternatives; nothing has been changed automatically."
              : "",
          );
          if (!target.trackId && result.track) setSelected(result.track);
        })
        .catch((error) => {
          if (!signal?.aborted && mounted.current) {
            setCurrentTrack(null);
            setCurrentError(error.message ?? "Workspace track unavailable.");
          }
        });
    },
    [wid, target.trackId],
  );
  useEffect(() => {
    if (!wid || invalid || mismatch || !locationReady) return;
    const abort = new AbortController(),
      ticket = ++listSequence.current;
    void trackRequest<TrackPage>(
      `/api/academic-workspaces/${wid}/tracks?${new URLSearchParams({ archived: filter === "All" ? "all" : filter === "Archived" ? "archived" : "active" })}`,
      { signal: abort.signal },
    )
      .then((value) => {
        if (!abort.signal.aborted && ticket === listSequence.current)
          setPage({ ...value, scope: listScope });
      })
      .catch((error) => {
        if (!abort.signal.aborted && ticket === listSequence.current)
          setError(error.message);
      });
    void readCurrent(abort.signal);
    return () => abort.abort();
  }, [
    wid,
    filter,
    reload,
    invalid,
    mismatch,
    readCurrent,
    locationReady,
    listScope,
  ]);
  const readSelected = useCallback(
    (id: string, signal?: AbortSignal) => {
      if (!wid) return Promise.resolve();
      const ticket = ++sequence.current;
      return trackRequest<AcademicTrack>(
        `/api/academic-workspaces/${wid}/tracks/${id}`,
        { signal },
      )
        .then((track) => {
          if (
            ticket === sequence.current &&
            !signal?.aborted &&
            mounted.current
          ) {
            setUnavailableTrack("");
            currentTrack.current = track;
            setSelected(track);
          }
        })
        .catch((error) => {
          if (
            ticket === sequence.current &&
            !signal?.aborted &&
            mounted.current
          ) {
            if (
              error instanceof TrackRequestError &&
              [401, 403, 404].includes(error.status)
            )
              setUnavailableTrack(`${wid}:${id}`);
            currentTrack.current = null;
            setSelected(null);
            setError(
              error instanceof Error ? error.message : "Track unavailable.",
            );
          }
        });
    },
    [wid],
  );
  useEffect(() => {
    currentTrack.current = null;
    sequence.current++;
    if (!trackId || invalid || mismatch) return;
    const abort = new AbortController();
    void readSelected(trackId, abort.signal);
    return () => abort.abort();
  }, [trackId, invalid, mismatch, readSelected]);
  const refresh = () => {
    setError("");
    setReload((v) => v + 1);
    if (trackId) void readSelected(trackId);
  };
  function guarded(action: () => void) {
    navigation.request(action);
  }
  function openPanel(next: PanelState) {
    captureFocus();
    guarded(() => showPanel(next));
  }
  function go(id?: string) {
    if (wid) navigation.navigate(trackURL(wid, id));
  }
  async function patch(
    id: string,
    change: { revision: number; action: string; [key: string]: unknown },
  ) {
    if (!wid) throw Error("Choose an active workspace.");
    let result: { id: string; milestoneId?: string };
    try {
      result = await trackRequest<{ id: string; milestoneId?: string }>(
        `/api/academic-workspaces/${wid}/tracks/${id}`,
        workspaceMutation(change),
      );
    } catch (error) {
      if (
        error instanceof TrackRequestError &&
        [401, 403, 404].includes(error.status)
      ) {
        setUnavailableTrack(`${wid}:${id}`);
        currentTrack.current = null;
        setSelected(null);
      }
      throw error;
    }
    ownRevisions.current.set(`${wid}:${id}`, change.revision + 1);
    setReload((v) => v + 1);
    if (trackId === id) await readSelected(id);
    toast.success("Track updated.");
    return result;
  }
  function perform(action: () => Promise<void>) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    setError("");
    void action()
      .catch((error) => {
        if (mounted.current) {
          setError(
            error.message ??
              "The change could not be confirmed. Reload before retrying.",
          );
          toast.error(error.message ?? "Unable to update track.");
        }
      })
      .finally(() => {
        operation.current = false;
        if (mounted.current) setBusy(false);
      });
  }
  function editTrack(id: string) {
    captureFocus();
    guarded(() => {
      setPanel(null);
      perform(async () => {
        const track = await trackRequest<AcademicTrack>(
          `/api/academic-workspaces/${wid}/tracks/${id}`,
        );
        if (track.archived) throw Error("Restore this track before editing.");
        showPanel({ kind: "track", track });
      });
    });
  }
  function confirmAction(
    title: string,
    description: string,
    label: string,
    action: () => Promise<void>,
  ) {
    setConfirmation({
      title,
      description,
      confirmLabel: label,
      cancelLabel: "Cancel",
      onCancel: () => {
        if (!operation.current) setConfirmation(undefined);
      },
      onConfirm: () => {
        if (operation.current) return;
        operation.current = true;
        setBusy(true);
        setConfirmation((old) =>
          old ? { ...old, busy: true, error: undefined } : old,
        );
        void action()
          .then(() => setConfirmation(undefined))
          .catch((error) => {
            setConfirmation((old) =>
              old
                ? {
                    ...old,
                    busy: false,
                    error:
                      error.message ??
                      "Unable to save. Reload and review before retrying.",
                  }
                : old,
            );
            toast.error(error.message ?? "Unable to update track.");
          })
          .finally(() => {
            operation.current = false;
            if (mounted.current) setBusy(false);
          });
      },
    });
  }
  function archive(
    track: Pick<AcademicTrack, "id" | "revision" | "archived" | "name">,
  ) {
    guarded(() =>
      confirmAction(
        track.archived ? "Restore this track?" : "Archive this track?",
        track.archived
          ? "Restore this track only when the workspace has no other nonarchived track."
          : "Milestones and history are preserved. You can then create a replacement track for this workspace.",
        track.archived ? "Restore Track" : "Archive Track",
        async () => {
          await patch(track.id, {
            action: "archive",
            revision: Math.max(
              track.revision,
              ownRevisions.current.get(`${wid}:${track.id}`) ?? track.revision,
            ),
            archived: !track.archived,
          });
          setPanel(null);
          await readCurrent();
        },
      ),
    );
  }
  function deleteMilestone(id: string, revision?: number) {
    const track =
      currentTrack.current ??
      (panel && panel.kind !== "create" ? panel.track : null);
    if (!track) return;
    confirmAction(
      "Delete this milestone?",
      "This removes the milestone from the current track and may change progress. History and linked resources are preserved. Unsaved edits to this milestone will be discarded.",
      "Delete Milestone",
      async () => {
        await patch(track.id, {
          action: "milestone-remove",
          revision: revision ?? track.revision,
          milestoneId: id,
        });
        setPanel(null);
      },
    );
  }
  function changeMilestone(
    id: string,
    action: "complete" | "move",
    direction = 0,
  ) {
    guarded(() => {
      setPanel(null);
      perform(async () => {
        const track = currentTrack.current;
        if (!track || track.archived)
          throw Error("Reload an active track before editing milestones.");
        const milestone = track.milestones.find((m) => m.id === id);
        if (!milestone) throw Error("Milestone unavailable.");
        if (action === "complete")
          await patch(track.id, {
            action: "milestone-save",
            revision: track.revision,
            milestoneId: id,
            fields: {
              ...milestoneFieldsSchema.parse(
                Object.fromEntries(
                  Object.keys(milestoneFieldsSchema.shape).map((key) => [
                    key,
                    milestone[key as keyof typeof milestone],
                  ]),
                ),
              ),
              completionStatus:
                milestone.completionStatus === "completed"
                  ? "not_completed"
                  : "completed",
            },
          });
        else {
          const siblings = track.milestones.filter(
              (m) => m.phaseId === milestone.phaseId,
            ),
            index = siblings.findIndex((m) => m.id === id),
            other = siblings[index + direction];
          if (!other) return;
          const ids = track.milestones.map((m) => m.id),
            a = ids.indexOf(id),
            b = ids.indexOf(other.id);
          [ids[a], ids[b]] = [ids[b], ids[a]];
          await patch(track.id, {
            action: "milestone-reorder",
            revision: track.revision,
            milestoneIds: ids,
          });
        }
      });
    });
  }
  async function loadMore() {
    if (!wid || !page?.nextCursor || moreBusy) return;
    const ticket = listSequence.current;
    setMoreBusy(true);
    try {
      const next = await trackRequest<TrackPage>(
        `/api/academic-workspaces/${wid}/tracks?${new URLSearchParams({ archived: filter === "All" ? "all" : filter === "Archived" ? "archived" : "active", cursor: page.nextCursor })}`,
      );
      if (ticket === listSequence.current)
        setPage((old) =>
          old
            ? {
                scope: listScope,
                tracks: [
                  ...new Map(
                    [...old.tracks, ...next.tracks].map((t) => [t.id, t]),
                  ).values(),
                ],
                nextCursor: next.nextCursor,
              }
            : { ...next, scope: listScope },
        );
    } catch (error) {
      if (mounted.current && ticket === listSequence.current)
        setError(
          error instanceof Error
            ? error.message
            : "Unable to load more tracks.",
        );
    } finally {
      if (mounted.current) setMoreBusy(false);
    }
  }
  const shared = {
    onGuard: navigation.setGuard,
    onClose: closePanel,
    onAfterClose: restoreFocus,
    onReload: () =>
      guarded(() => {
        closePanel();
        refresh();
      }),
    externalBusy: busy || !!confirmation,
    readOnly:
      !!panel &&
      panel.kind !== "create" &&
      (panel.track.archived || unavailableTrack === `${wid}:${panel.track.id}`),
  };
  let editor = null;
  if (panel && wid) {
    if (panel.kind === "create")
      editor = (
        <CreateTrackEditor
          key={`create-${panel.epoch}`}
          {...shared}
          workspaceName={workspaceName}
          onCreate={async (value) => {
            const result = await trackRequest<{ id: string }>(
              `/api/academic-workspaces/${wid}/tracks`,
              workspaceMutation(value, "POST"),
            );
            recordIdSchema.parse(result.id);
            setReload((v) => v + 1);
            toast.success("Track created.");
            return result;
          }}
          onCreated={(id) => navigation.navigate(trackURL(wid, id), true)}
        />
      );
    if (panel.kind === "track")
      editor = (
        <TrackEditor
          key={`track-${panel.track.id}-${panel.epoch}`}
          {...shared}
          track={panel.track}
          workspaceName={workspaceName}
          onSave={async (fields: TrackInput, revision: number) => {
            await patch(panel.track.id, { action: "edit", revision, fields });
          }}
        />
      );
    if (panel.kind === "milestone")
      editor = (
        <MilestoneEditor
          key={`milestone-${panel.track.id}-${panel.milestoneId ?? "new"}-${panel.epoch}`}
          {...shared}
          track={panel.track}
          milestoneId={panel.milestoneId}
          onSave={async (fields, revision, milestoneId) => {
            const result = await patch(panel.track.id, {
              action: "milestone-save",
              revision,
              milestoneId,
              fields,
            });
            return { milestoneId: recordIdSchema.parse(result.milestoneId) };
          }}
          onDelete={(revision, id) => deleteMilestone(id, revision)}
          onManagePhases={() => editTrack(panel.track.id)}
        />
      );
  }
  const header = (
    <PageHeader title="Academic Tracks" eyebrow="ACADEMIC TRACKS">
      {selected && !mismatch && !invalid && (
        <button
          type="button"
          className="text-link"
          onClick={() => {
            if (overviewCollapsed) setOverviewCollapsed(false);
            historyHeading.current?.focus();
          }}
        >
          Track history
        </button>
      )}
      {wid && !mismatch && !invalid && (
        <button
          className="button"
          disabled={busy || !!currentTrackTarget || !!currentError || !page}
          onClick={() => openPanel({ kind: "create" })}
        >
          <Plus size={18} aria-hidden="true" />
          Create Track
        </button>
      )}
    </PageHeader>
  );
  return (
    <div className="academic-tracks" ref={main}>
      <WorkspaceFrame resizable panel={editor}>
        <div className="ui-stack">
          {header}
          {!navigation.url || context?.loading ? (
            <p role="status">Loading academic workspace…</p>
          ) : context?.error ? (
            <div role="alert">
              {context.error}
              <button
                className="button button-secondary"
                onClick={() => void context.refresh().catch(() => {})}
              >
                Retry workspace
              </button>
            </div>
          ) : invalid ? (
            <div role="alert">
              {invalid}
              <button
                className="button button-secondary"
                onClick={() => navigation.navigate("/academic-tracks")}
              >
                Return to Academic Tracks
              </button>
            </div>
          ) : !wid ? (
            <PanelEmptyState
              title="Choose an academic workspace"
              description="Select an active workspace in the sidebar, or create one in Manage workspaces to start building tracks."
            />
          ) : mismatch ? (
            <div className="surface-card ui-stack">
              <p>
                This track belongs to another workspace. Switch context to open
                it.
              </p>
              <button
                className="button"
                onClick={() => {
                  switchingLink.current = true;
                  void context?.select(target.workspaceId).catch((error) => {
                    switchingLink.current = false;
                    setError(error.message);
                  });
                }}
              >
                Switch workspace to open track
              </button>
            </div>
          ) : (
            <>
              {busy && <p role="status">Updating academic track…</p>}
              {error && (
                <div role="alert" className="surface-card ui-stack">
                  <p className="auth-error">{error}</p>
                  <button
                    className="button button-secondary"
                    disabled={busy}
                    onClick={() =>
                      guarded(() => {
                        closePanel();
                        refresh();
                      })
                    }
                  >
                    <RefreshCw size={16} aria-hidden="true" />
                    Reload current data
                  </button>
                </div>
              )}
              {currentError && <p role="alert">{currentError}</p>}

              <section
                className="track-selected-section ui-stack"
                aria-label="Selected track"
              >
                {trackId ? (
                  !selected && !error ? (
                    <p role="status">Loading selected track…</p>
                  ) : selected ? (
                    <TrackDetail
                      key={selected.id}
                      track={selected}
                      workspaceName={workspaceName}
                      current={
                        currentTrackTarget?.workspaceId === wid &&
                        currentTrackTarget.trackId === selected.id
                      }
                      busy={busy}
                      onEdit={() => editTrack(selected.id)}
                      onArchive={archive}
                      onMilestone={(id) =>
                        openPanel({
                          kind: "milestone",
                          track: selected,
                          milestoneId: id,
                        })
                      }
                      onAdd={() => {
                        if (
                          selected.milestones.length < TRACK_LIMITS.milestones
                        )
                          openPanel({ kind: "milestone", track: selected });
                      }}
                      onComplete={(id) => changeMilestone(id, "complete")}
                      onMove={(id, direction) =>
                        changeMilestone(id, "move", direction)
                      }
                      onDelete={(id) => guarded(() => deleteMilestone(id))}
                    />
                  ) : (
                    <PanelEmptyState
                      title="Selected track unavailable"
                      description="Select another track below or reload current data. No stale editable details are shown."
                    />
                  )
                ) : (
                  <PanelEmptyState
                    title="Select a track"
                    description="Choose a track below to view its progress and edit milestones in this workspace."
                  />
                )}
              </section>
              <section
                className="track-overview-section ui-stack"
                aria-label="Workspace Track & History"
              >
                <header className="track-overview-heading">
                  <h2 ref={historyHeading} tabIndex={-1}>
                    Workspace Track & History
                  </h2>
                  <button
                    type="button"
                    className="button button-secondary"
                    aria-expanded={!overviewCollapsed}
                    aria-controls={overviewId}
                    onClick={() => setOverviewCollapsed(!overviewCollapsed)}
                  >
                    {overviewCollapsed ? (
                      <ChevronDown size={16} aria-hidden="true" />
                    ) : (
                      <ChevronUp size={16} aria-hidden="true" />
                    )}
                    {overviewCollapsed
                      ? "Expand Track List"
                      : "Collapse Track List"}
                  </button>
                </header>
                {overviewCollapsed && (
                  <p className="track-overview-summary muted-text text-sm">
                    Selected track:{" "}
                    <strong>
                      {selected?.name ??
                        (trackId
                          ? "Selected track unavailable or loading"
                          : "No track selected")}
                    </strong>
                  </p>
                )}
                <div
                  id={overviewId}
                  hidden={overviewCollapsed}
                  className="track-overview-content ui-stack"
                >
                  <ModuleToolbar label="Track controls">
                    <SegmentedControl
                      label="Show tracks"
                      options={["All", "Active", "Archived"]}
                      value={filter}
                      onChange={(value) =>
                        guarded(() => {
                          closePanel();
                          setFilter(value);
                        })
                      }
                    />
                    <span className="muted-text text-sm">
                      {workspaceName} · workspace-owned tracks
                    </span>
                  </ModuleToolbar>
                  {!page && !error ? (
                    <p role="status">Loading tracks…</p>
                  ) : page?.tracks.length ? (
                    <TrackOverview
                      tracks={page.tracks}
                      selectedId={trackId}
                      currentId={
                        currentTrackTarget?.workspaceId === wid
                          ? currentTrackTarget.trackId
                          : null
                      }
                      busy={busy}
                      onOpen={(id) => {
                        if (id === selected?.id)
                          main.current
                            ?.querySelector<HTMLElement>(
                              "#selected-track-heading",
                            )
                            ?.focus();
                        go(id);
                      }}
                      onEdit={editTrack}
                      onArchive={archive}
                    />
                  ) : page ? (
                    <div className="surface-card ui-stack">
                      <PanelEmptyState
                        title={
                          filter === "Archived"
                            ? "No archived tracks"
                            : "No tracks in this view"
                        }
                        description="Start with a predefined academic pathway or a fully customizable blank track."
                      />
                      <button
                        className="button"
                        disabled={
                          busy || !!currentTrackTarget || !!currentError
                        }
                        onClick={() => openPanel({ kind: "create" })}
                      >
                        Create Track
                      </button>
                    </div>
                  ) : null}
                  {page?.nextCursor && (
                    <button
                      className="button button-secondary"
                      disabled={busy || moreBusy}
                      onClick={() => void loadMore()}
                    >
                      {moreBusy ? "Loading…" : "Load More Tracks"}
                    </button>
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </WorkspaceFrame>
      {confirmation && (
        <RecordModal
          titleId="app-confirmation-title"
          eyebrow="ACADEMIC TRACK"
          closeLabel="Cancel confirmation"
          onRequestClose={confirmation.onCancel}
          onAfterClose={() => {}}
          message=""
          confirmation={confirmation}
        >
          <span />
        </RecordModal>
      )}
    </div>
  );
}
