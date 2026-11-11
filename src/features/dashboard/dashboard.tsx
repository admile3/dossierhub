import type { ReactNode } from "react";
import { WelcomeActions } from "./welcome";
import { Workspaces } from "./workspaces";
import { RecordStatistics } from "./record-statistics";
import { UpcomingEvents } from "./upcoming-events";
import { RecentRecords } from "./recent-records";
import { DashboardTrackProgress } from "./track-progress";
import { DashboardTasks } from "./tasks";

export function Dashboard({
  displayName,
  summary,
  recent,
  track,
}: {
  displayName: string | null;
  summary?: ReactNode;
  recent?: ReactNode;
  track?: ReactNode;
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
        {track ?? <DashboardTrackProgress loading />}
        <Workspaces />
        {recent ?? <RecentRecords records={null} />}
        <DashboardTasks />
      </div>
    </div>
  );
}
