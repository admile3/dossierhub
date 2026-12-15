"use client";
import { useState } from "react";
import {
  GraduationCap,
  Layers,
  TrendingUp,
  Target,
  Star,
  ArrowUp,
  ArrowDown,
  Plus,
  Pencil,
} from "lucide-react";
import {
  Badge,
  ProgressIndicator,
  ExpandableGroup,
  Tabs,
} from "@/components/shared/visual";
import { ActionMore } from "@/components/shared/action-more";
import { PanelEmptyState } from "@/components/shared/panel-section";
import { readableDate, LocalTimestamp } from "@/features/library/record-detail";
import {
  TRACK_LIMITS,
  trackProgress,
  type AcademicTrack,
} from "@/schemas/academic-track";
import {
  trackTypeLabels,
  institutionalLabels,
  type TrackSummary,
} from "./track-fields";
const icons = {
  phd_completion: GraduationCap,
  tenure: Layers,
  promotion: TrendingUp,
  certification: Target,
  custom: Target,
};
export function TrackType({ type }: { type: AcademicTrack["type"] }) {
  return (
    <span className={`record-badge track-type-${type}`}>
      {trackTypeLabels[type]}
    </span>
  );
}
export function TrackStatus({
  track,
}: {
  track: Pick<AcademicTrack, "archived" | "status">;
}) {
  return (
    <Badge
      tone={track.archived || track.status === "paused" ? "neutral" : "success"}
    >
      {track.archived
        ? "Archived"
        : track.status === "paused"
          ? "Paused"
          : "Active"}
    </Badge>
  );
}
export function CurrentTrackBadge() {
  return (
    <Badge tone="info">
      <Star size={12} aria-hidden="true" />
      Current
    </Badge>
  );
}
type Actions = {
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onArchive: (
    track: Pick<AcademicTrack, "id" | "revision" | "archived" | "name">,
  ) => void;
  busy: boolean;
};
export function TrackOverview({
  tracks,
  currentId,
  selectedId,
  ...actions
}: Actions & {
  tracks: TrackSummary[];
  currentId: string | null;
  selectedId?: string | null;
}) {
  return (
    <div className="surface-card track-directory">
      <table className="track-table">
        <caption className="sr-only">Academic tracks in this workspace</caption>
        <thead>
          <tr>
            {[
              "Track",
              "Type",
              "Progress (Self-Reported)",
              "Milestones",
              "Target Completion",
              "Status",
              "Actions",
            ].map((label) => (
              <th scope="col" key={label}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tracks.map((track) => {
            const Icon = icons[track.type];
            return (
              <tr
                key={track.id}
                className={`${track.id === currentId ? "is-primary" : ""} ${track.id === selectedId ? "is-selected" : ""}`}
              >
                <th scope="row" data-label="Track">
                  <button
                    className="track-name"
                    aria-current={track.id === selectedId ? "true" : undefined}
                    disabled={actions.busy}
                    onClick={() => actions.onOpen(track.id)}
                  >
                    <span className="track-icon">
                      <Icon size={24} aria-hidden="true" />
                    </span>
                    <span>
                      <strong>{track.name}</strong>
                      {track.description && <small>{track.description}</small>}
                    </span>
                  </button>
                </th>
                <td data-label="Type">
                  <TrackType type={track.type} />
                </td>
                <td data-label="Progress (Self-Reported)">
                  {track.archived ? (
                    <span className="muted-text">Archived</span>
                  ) : track.progress.percent === null ? (
                    <span className="muted-text">No milestones</span>
                  ) : (
                    <ProgressIndicator
                      value={track.progress.percent}
                      label={`${track.name}: self-reported completion`}
                    />
                  )}
                </td>
                <td data-label="Milestones">
                  {track.progress.complete} / {track.progress.total}
                </td>
                <td data-label="Target Completion">
                  {track.targetDate ? (
                    readableDate(track.targetDate)
                  ) : (
                    <span className="muted-text">Not set</span>
                  )}
                </td>
                <td data-label="Status">
                  <div className="track-badges">
                    {track.id === currentId && <CurrentTrackBadge />}
                    <TrackStatus track={track} />
                  </div>
                </td>
                <td data-label="Actions">
                  <ActionMore title={track.name}>
                    <button
                      disabled={actions.busy}
                      onClick={() => actions.onOpen(track.id)}
                    >
                      Open Track
                    </button>
                    {!track.archived && (
                      <>
                        <button
                          disabled={actions.busy}
                          onClick={() => actions.onEdit(track.id)}
                        >
                          Edit Track
                        </button>
                      </>
                    )}
                    <button
                      disabled={actions.busy}
                      onClick={() => actions.onArchive(track)}
                    >
                      {track.archived ? "Restore Track" : "Archive Track"}
                    </button>
                  </ActionMore>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
export function TrackDetail({
  track,
  workspaceName,
  current,
  onEdit,
  onArchive,
  busy,
  onMilestone,
  onAdd,
  onComplete,
  onMove,
  onDelete,
}: {
  track: AcademicTrack;
  workspaceName: string;
  current: boolean;
  onMilestone: (id: string) => void;
  onAdd: () => void;
  onComplete: (id: string) => void;
  onMove: (id: string, direction: number) => void;
  onDelete: (id: string) => void;
} & Omit<Actions, "onOpen" | "onEdit"> & { onEdit: () => void }) {
  const [tab, setTab] = useState("Milestones"),
    progress = trackProgress(track.milestones, track.archived);
  const groups = [...track.phases, { id: null, name: "Ungrouped" }].filter(
    (group) =>
      group.id !== null || track.milestones.some((m) => m.phaseId === null),
  );
  const next =
    !track.archived &&
    track.milestones.find(
      (milestone) =>
        !milestone.archived && milestone.completionStatus !== "completed",
    );
  return (
    <>
      <div className="track-detail-identity surface-card">
        <div className="track-detail-heading">
          <h2 id="selected-track-heading" tabIndex={-1}>
            {track.name}
          </h2>
          <div className="track-badges">
            <TrackType type={track.type} />
            {current && <CurrentTrackBadge />}
            <TrackStatus track={track} />
            <span className="muted-text text-sm">
              {workspaceName} workspace
            </span>
          </div>
        </div>
        <div className="track-detail-actions">
          {!track.archived && (
            <button
              className="button button-secondary"
              disabled={busy}
              onClick={onEdit}
            >
              <Pencil size={16} aria-hidden="true" />
              Edit Track
            </button>
          )}
          <ActionMore title={`${track.name} details`}>
            <button disabled={busy} onClick={() => onArchive(track)}>
              {track.archived ? "Restore Track" : "Archive Track"}
            </button>
          </ActionMore>
        </div>
      </div>
      <section
        className="surface-card track-progress-summary"
        aria-label="Track progress summary"
      >
        <div className="track-progress-copy">
          <strong className="muted-text text-sm">Self-reported progress</strong>
          <p className="track-progress-count">
            {progress.total
              ? `${progress.complete} of ${progress.total} milestones completed`
              : "Add milestones to calculate progress."}
          </p>
          {progress.percent !== null && (
            <div
              className="track-steps"
              role="progressbar"
              aria-label="Self-reported track completion"
              aria-valuenow={progress.percent}
            >
              <span aria-hidden="true">
                {Array.from({ length: progress.total }, (_, i) => (
                  <i key={i} data-complete={i < progress.complete} />
                ))}
              </span>
              {progress.percent}%
            </div>
          )}
          {track.archived && (
            <p className="muted-text text-sm">
              Archived: historical progress, not an active progress item.
            </p>
          )}
        </div>
        {next && (
          <div className="track-next">
            <span className="muted-text text-sm">
              Next incomplete milestone
            </span>
            <button
              type="button"
              className="text-link"
              disabled={busy}
              aria-label={`Edit next milestone: ${next.title}`}
              onClick={() => onMilestone(next.id)}
            >
              {next.title}
            </button>
            {next.targetDate && (
              <small>Target {readableDate(next.targetDate)}</small>
            )}
          </div>
        )}
        <div className="track-target">
          <span className="muted-text text-sm">Target Completion</span>
          <strong>
            {track.targetDate ? readableDate(track.targetDate) : "Not set"}
          </strong>
        </div>
      </section>
      <div className="track-detail-toolbar">
        <Tabs
          label="Track sections"
          options={["Milestones", "Details"]}
          value={tab}
          onChange={setTab}
          panelId="track-content"
        />
        {!track.archived && (
          <button
            className="button"
            disabled={
              busy || track.milestones.length >= TRACK_LIMITS.milestones
            }
            onClick={onAdd}
          >
            <Plus size={16} aria-hidden="true" />
            Add Milestone
          </button>
        )}
      </div>
      <section
        id="track-content"
        role="tabpanel"
        aria-label={tab}
        className="ui-stack"
      >
        {tab === "Details" ? (
          <div className="surface-card ui-stack">
            <h2>Track Details</h2>
            <p className="record-description">
              {track.description || "No description provided."}
            </p>
            <dl className="track-details-grid">
              <div>
                <dt>Start date</dt>
                <dd>
                  {track.startDate ? readableDate(track.startDate) : "Not set"}
                </dd>
              </div>
              <div>
                <dt>Target completion</dt>
                <dd>
                  {track.targetDate
                    ? readableDate(track.targetDate)
                    : "Not set"}
                </dd>
              </div>
              <div>
                <dt>Created</dt>
                <dd>
                  <LocalTimestamp value={track.createdAt} />
                </dd>
              </div>
              <div>
                <dt>Updated</dt>
                <dd>
                  <LocalTimestamp value={track.updatedAt} />
                </dd>
              </div>
            </dl>
            <p className="muted-text text-sm">
              Completion and institutional decisions are user reported.
              DossierHub does not independently verify them.
            </p>
          </div>
        ) : (
          <>
            <p className="muted-text text-sm">
              Completion is self-reported. Institutional Status badges are user
              reported, not independent verification.
            </p>
            {track.milestones.length >= TRACK_LIMITS.milestones && (
              <p role="status">
                This track has reached the {TRACK_LIMITS.milestones}-milestone
                limit. Remove a milestone before adding another.
              </p>
            )}
            {!track.milestones.length ? (
              <PanelEmptyState
                title="No milestones yet"
                description="Add your first milestone, or customize phase groups in Edit Track."
              />
            ) : (
              groups.map((group, index) => {
                const milestones = track.milestones.filter(
                  (m) => m.phaseId === group.id,
                );
                const phase = trackProgress(milestones);
                return (
                  <ExpandableGroup
                    key={group.id ?? "ungrouped"}
                    title={group.name}
                    description={`${milestones.length} milestone${milestones.length === 1 ? "" : "s"}`}
                    summaryContent={
                      phase.total ? (
                        <span className="phase-count">
                          {phase.complete} of {phase.total} complete
                        </span>
                      ) : undefined
                    }
                    initialOpen={index === 0}
                  >
                    <ul
                      className="track-milestone-list"
                      onClickCapture={(event) => {
                        const button = (
                          event.target as Element
                        ).closest<HTMLButtonElement>(
                          ".attachment-more-actions button",
                        );
                        if (button && !button.disabled)
                          button.closest("details")?.removeAttribute("open");
                      }}
                    >
                      {milestones.map((milestone, position) => (
                        <li
                          key={milestone.id}
                          className={milestone.archived ? "is-archived" : ""}
                          onClick={(event) => {
                            const target = event.target as Element;
                            if (
                              !busy &&
                              !target.closest(
                                "button,input,label,summary,.attachment-more,a,select,textarea",
                              )
                            ) {
                              event.currentTarget
                                .querySelector<HTMLButtonElement>(
                                  ".track-milestone-title",
                                )
                                ?.focus();
                              onMilestone(milestone.id);
                            }
                          }}
                        >
                          <label className="track-completion-toggle">
                            <input
                              type="checkbox"
                              checked={
                                milestone.completionStatus === "completed"
                              }
                              disabled={
                                busy || track.archived || milestone.archived
                              }
                              aria-label={`Mark ${milestone.title} ${milestone.completionStatus === "completed" ? "not completed" : "completed"} (self-reported)`}
                              onChange={() => onComplete(milestone.id)}
                            />
                          </label>
                          <button
                            className="track-milestone-title"
                            disabled={busy}
                            onClick={() => onMilestone(milestone.id)}
                          >
                            {milestone.title}
                            {milestone.archived && (
                              <small>Archived milestone</small>
                            )}
                          </button>
                          <span title="Institutional Status (User Reported)">
                            <span className="sr-only">
                              Institutional Status (User Reported):{" "}
                            </span>
                            <Badge
                              tone={
                                milestone.institutionalStatus === "accepted"
                                  ? "success"
                                  : milestone.institutionalStatus === "rejected"
                                    ? "danger"
                                    : milestone.institutionalStatus ===
                                        "revisions_requested"
                                      ? "warning"
                                      : milestone.institutionalStatus ===
                                          "pending_review"
                                        ? "info"
                                        : "neutral"
                              }
                            >
                              {
                                institutionalLabels[
                                  milestone.institutionalStatus
                                ]
                              }
                            </Badge>
                          </span>
                          <span className="muted-text text-sm">
                            {milestone.targetDate
                              ? readableDate(milestone.targetDate)
                              : "No target date"}
                          </span>
                          <ActionMore title={milestone.title} viewportAware>
                            <button
                              disabled={busy}
                              onClick={() => onMilestone(milestone.id)}
                            >
                              {track.archived
                                ? "View Milestone"
                                : "Edit Milestone"}
                            </button>
                            {!track.archived && (
                              <>
                                <button
                                  disabled={busy || !position}
                                  onClick={() => onMove(milestone.id, -1)}
                                >
                                  <ArrowUp size={14} aria-hidden="true" />
                                  Move up in phase
                                </button>
                                <button
                                  disabled={
                                    busy || position === milestones.length - 1
                                  }
                                  onClick={() => onMove(milestone.id, 1)}
                                >
                                  <ArrowDown size={14} aria-hidden="true" />
                                  Move down in phase
                                </button>
                                <button
                                  disabled={busy}
                                  onClick={() => onDelete(milestone.id)}
                                >
                                  Delete Milestone
                                </button>
                              </>
                            )}
                          </ActionMore>
                        </li>
                      ))}
                    </ul>
                    {!milestones.length && (
                      <p className="muted-text text-sm">
                        No milestones in this phase.
                      </p>
                    )}
                  </ExpandableGroup>
                );
              })
            )}
          </>
        )}
      </section>
    </>
  );
}
