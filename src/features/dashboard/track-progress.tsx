"use client";
import Link from "next/link";
import { Badge, ProgressIndicator } from "@/components/shared/visual";
import { PanelEmptyState } from "@/components/shared/panel-section";
import { readableDate } from "@/features/library/record-detail";
import { trackTypeLabels } from "@/features/academic-tracks/track-fields";

export type { DashboardTrackData } from "./track-data";
import type { DashboardTrackData } from "./track-data";
import type { ReactNode } from "react";

export function DashboardTrackProgress({
  data = null,
  loading = false,
  unavailableReason,
  actions,
  children,
}: {
  data?: DashboardTrackData | null;
  loading?: boolean;
  unavailableReason?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section
      className="surface-card ui-stack dashboard-primary-track"
      aria-labelledby="dashboard-track-title"
      aria-busy={loading}
    >
      <header className="dashboard-widget-header">
        <h2 id="dashboard-track-title">
          {!loading && !unavailableReason && data
            ? data.name
            : "Academic Track Progress"}
        </h2>
        <div
          className="dashboard-track-actions"
          role="group"
          aria-label="Track actions"
        >
          {actions}
          {!loading && data && !unavailableReason && (
            <Link
              href={data.href}
              prefetch={false}
              className="button button-primary"
            >
              Open Track
            </Link>
          )}
        </div>
      </header>
      {loading ? (
        <p role="status">Loading workspace track…</p>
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
            title="No workspace track"
            description="Create a track in this workspace to show its self-reported progress here."
          />
        </>
      ) : (
        <div
          className={`dashboard-track-primary${data.progress.percent === null ? " has-no-progress" : ""}`}
        >
          <div className="dashboard-track-copy">
            <div className="dashboard-track-badges">
              <Badge tone="info">{trackTypeLabels[data.type]}</Badge>
              <Badge tone={data.status === "paused" ? "warning" : "neutral"}>
                {data.status === "paused" ? "Paused" : "Active"}
              </Badge>
            </div>
            <div className="dashboard-track-ring">
              {data.progress.percent !== null && (
                <ProgressIndicator
                  value={data.progress.percent}
                  label="Self-reported track completion"
                />
              )}
              <p className="muted-text text-sm">Self-reported progress</p>
            </div>
            <dl className="dashboard-track-metrics">
              <div>
                <dt className="muted-text text-sm">Milestones completed</dt>
                <dd>
                  {data.progress.complete} of {data.progress.total}
                </dd>
              </div>
              <div>
                <dt className="muted-text text-sm">Target completion</dt>
                <dd>
                  {data.targetDate ? (
                    <time dateTime={data.targetDate}>
                      {readableDate(data.targetDate)}
                    </time>
                  ) : (
                    "Not set"
                  )}
                </dd>
              </div>
            </dl>
            {data.progress.percent === null && (
              <p className="muted-text text-sm">
                No active milestones yet. Add milestones in Academic Tracks to
                calculate progress.
              </p>
            )}
            {data.nextMilestone && (
              <div className="dashboard-track-next">
                <p className="muted-text text-sm">Next incomplete milestone</p>
                <p className="dashboard-track-next-title">
                  {data.nextMilestone.title}
                </p>
                <p className="muted-text text-sm">
                  {data.nextMilestone.targetDate ? (
                    <>
                      Target{" "}
                      <time dateTime={data.nextMilestone.targetDate}>
                        {readableDate(data.nextMilestone.targetDate)}
                      </time>
                    </>
                  ) : (
                    "No target date"
                  )}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
      {children}
    </section>
  );
}
