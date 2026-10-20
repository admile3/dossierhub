import { BookOpen, Paperclip, ListChecks, Target } from "lucide-react";
import { WelcomeActions } from "./welcome";
import { StatisticCard, type StatisticCardData } from "./statistic-card";
import { Workspaces } from "./workspaces";
import { dashboardSectionIds } from "./sections";

const statistics: readonly StatisticCardData[] = [
  {
    id: "academic-records",
    title: "Academic records",
    icon: BookOpen,
    unavailableReason: "Library-wide totals are not available yet.",
  },
  {
    id: "supporting-documents",
    title: "Supporting documents",
    icon: Paperclip,
    unavailableReason: "Document totals are not available yet.",
  },
  {
    id: "outstanding-items",
    title: "Outstanding items",
    icon: ListChecks,
    unavailableReason: "No requirements checklist is connected.",
  },
  {
    id: "requirements-progress",
    title: "Requirements progress",
    icon: Target,
    unavailableReason: "Progress will need defined academic requirements.",
  },
];
export function Dashboard({ displayName }: { displayName: string | null }) {
  return (
    <div className="dashboard-sections">
      <WelcomeActions displayName={displayName} />
      <section
        id={dashboardSectionIds.statistics}
        className="ui-stack"
        aria-labelledby="dashboard-statistics-title"
      >
        <h2 id="dashboard-statistics-title" className="text-xl font-semibold">
          At a glance
        </h2>
        <div className="dashboard-statistic-grid">
          {statistics.map((data) => (
            <StatisticCard key={data.id} data={data} />
          ))}
        </div>
      </section>
      <Workspaces />
      <div className="dashboard-activity-grid">
        <section
          id={dashboardSectionIds.activity}
          className="surface-card ui-stack"
          aria-labelledby="dashboard-activity-title"
        >
          <h2 id="dashboard-activity-title" className="text-xl font-semibold">
            Recent Activity
          </h2>
          <p className="muted-text text-sm">
            An activity feed is not available yet. View and update your records
            in Record Library.
          </p>
        </section>
        <section
          id={dashboardSectionIds.milestones}
          className="surface-card ui-stack"
          aria-labelledby="dashboard-milestones-title"
        >
          <h2 id="dashboard-milestones-title" className="text-xl font-semibold">
            Upcoming Milestones
          </h2>
          <p className="muted-text text-sm">
            No milestone calendar is connected. Academic deadlines and review
            dates are not tracked here yet.
          </p>
        </section>
      </div>
    </div>
  );
}
