"use client";
import Link from "next/link";
import { Badge, ProgressIndicator } from "@/components/shared/visual";
import { PanelEmptyState } from "@/components/shared/panel-section";
import { readableDate } from "@/features/library/record-detail";
import { trackTypeLabels } from "@/features/academic-tracks/track-fields";
import type { AcademicTrack, trackProgress } from "@/schemas/academic-track";

/** Display-only projection; no milestone content, decisions, owner or history. */
export type DashboardTrackData = {
  name: string;
  type: AcademicTrack["type"];
  status: AcademicTrack["status"];
  targetDate: string;
  href: string;
  progress: Pick<
    ReturnType<typeof trackProgress>,
    "percent" | "complete" | "total"
  >;
};

export function DashboardTrackProgress({
  data = null,
  loading = false,
  unavailableReason,
}: {
  data?: DashboardTrackData | null;
  loading?: boolean;
  unavailableReason?: string;
}) {
  return (
    <section
      className="surface-card ui-stack dashboard-primary-track"
      aria-labelledby="dashboard-track-title"
      aria-busy={loading}
    >
      <header className="dashboard-widget-header">
        <h2 id="dashboard-track-title">Academic Track Progress</h2>
        {!loading && data && !unavailableReason && (
          <Link
            href={data.href}
            prefetch={false}
            className="button button-secondary"
          >
            Open Track
          </Link>
        )}
      </header>
      {loading ? (
        <p role="status">Loading primary track…</p>
      ) : unavailableReason ? (
        <>
          <PanelEmptyState
            title="Track progress unavailable"
            description={unavailableReason}
          />
          <div>
            <a href="/dashboard" className="button button-secondary">
              Retry track progress
            </a>
          </div>
        </>
      ) : !data ? (
        <>
          <PanelEmptyState
            title="Choose a primary academic track"
            description="Create a track or choose an existing one in Academic Tracks, then mark it as primary to see your progress here."
          />
          <div>
            <Link
              href="/academic-tracks"
              prefetch={false}
              className="button button-secondary"
            >
              Choose or Create Track
            </Link>
          </div>
        </>
      ) : (
        <div className="dashboard-track-primary">
          {data.progress.percent !== null && (
            <ProgressIndicator
              circular
              value={data.progress.percent}
              label="Self-reported track completion"
            />
          )}
          <div className="dashboard-track-copy">
            <h3>{data.name}</h3>
            <div className="dashboard-track-badges">
              <Badge tone="info">{trackTypeLabels[data.type]}</Badge>
              <Badge tone={data.status === "paused" ? "warning" : "neutral"}>
                {data.status === "paused" ? "Paused" : "Active"}
              </Badge>
            </div>
            <p className="muted-text text-sm">Completion (Self-Reported)</p>
            <p className="dashboard-track-count">
              {data.progress.complete} of {data.progress.total} milestones
              completed
            </p>
            {data.progress.percent === null && (
              <p className="muted-text text-sm">
                No active milestones yet. Add milestones in Academic Tracks to
                calculate progress.
              </p>
            )}
            {data.targetDate && (
              <dl className="dashboard-track-date">
                <dt className="muted-text text-sm">Target completion</dt>
                <dd>
                  <time dateTime={data.targetDate}>
                    {readableDate(data.targetDate)}
                  </time>
                </dd>
              </dl>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
