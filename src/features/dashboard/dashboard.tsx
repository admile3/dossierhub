import type { ReactNode } from "react";
import { WelcomeActions } from "./welcome";
import { Workspaces } from "./workspaces";
import { RecordStatistics } from "./record-statistics";
import { UpcomingEvents } from "./upcoming-events";
import { RecentRecords } from "./recent-records";
import { Target } from "lucide-react";
import { DashboardTasks } from "./tasks";

export function Dashboard({
  displayName,
  summary,
  recent,
}: {
  displayName: string | null;
  summary?: ReactNode;
  recent?: ReactNode;
}) {
  return (
    <div className="dashboard-foundation ui-stack">
      <WelcomeActions displayName={displayName} />
      <div className="dashboard-kpis">
        {summary ?? (
          <RecordStatistics summary={{ total: null, active: null }} />
        )}
        <UpcomingEvents />
      </div>
      <div className="dashboard-foundation-grid">
        <section
          className="surface-card ui-stack"
          aria-labelledby="dashboard-track-title"
        >
          <h2 id="dashboard-track-title">Academic Track Progress</h2>
          <div className="dashboard-track-planned">
            <div className="dashboard-track-illustration" aria-hidden="true">
              <Target size={44} />
            </div>
            <div>
              <h3>Academic Track Builder</h3>
              <p className="muted-text text-sm">
                Configure PhD, tenure, or professional-development tracks and
                monitor progress toward your goals.
              </p>
              <p className="text-sm font-semibold">
                Track configuration coming soon.
              </p>
            </div>
          </div>
        </section>
        <Workspaces />
        {recent ?? <RecentRecords records={null} />}
        <DashboardTasks />
      </div>
    </div>
  );
}
