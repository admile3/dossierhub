import type { ReactNode } from "react";
import { WelcomeActions } from "./welcome";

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
      <div className="campus-columns">
        <div className="campus-column">
          <DashboardTasks />
          {recent ?? <RecentRecords records={null} />}
          {summary ?? (
            <RecordStatistics summary={{ total: null, active: null }} />
          )}
        </div>
        <div className="campus-column">
          <UpcomingEvents />
          {track ?? <DashboardTrackProgress loading />}
        </div>
      </div>
    </div>
  );
}
