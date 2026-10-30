import Link from "next/link";
import type { ReactNode } from "react";
import { PanelEmptyState } from "@/components/shared/panel-section";
import { WelcomeActions } from "./welcome";
import { Workspaces } from "./workspaces";
import { RecordStatistics } from "./record-statistics";
import { DashboardTasks } from "./tasks";

export function Dashboard({
  displayName,
  summary,
}: {
  displayName: string | null;
  summary?: ReactNode;
}) {
  return (
    <div className="dashboard-foundation ui-stack">
      <WelcomeActions displayName={displayName} />
      {summary ?? <RecordStatistics summary={{ total: null, active: null }} />}
      <div className="dashboard-foundation-grid">
        <section
          className="surface-card ui-stack"
          aria-labelledby="dashboard-track-title"
        >
          <h2 id="dashboard-track-title">Academic Track Progress</h2>
          <PanelEmptyState
            title="Academic track tracking is planned"
            description="A future Track Builder will support your academic goals and a primary Dashboard track. No track progress is calculated yet."
          />
        </section>
        <Workspaces />
        <section
          className="surface-card ui-stack"
          aria-labelledby="dashboard-recent-title"
        >
          <header className="dashboard-widget-header">
            <h2 id="dashboard-recent-title">Recently Updated Records</h2>
            <Link className="text-link" href="/library">
              View All Records
            </Link>
          </header>
          <PanelEmptyState
            title="Recent records are not available yet"
            description="Open Record Library to view and update your academic records."
          />
        </section>
        <DashboardTasks />
      </div>
    </div>
  );
}
