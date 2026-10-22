import {
  Badge,
  ProgressIndicator,
  SelectableRow,
} from "@/components/shared/visual";
import { readableDate } from "@/features/library/record-detail";
import {
  taskProgress,
  requirementStatuses,
  type Requirement,
} from "@/schemas/requirement";

export function overviewData(requirements: Requirement[], today: string) {
  const active = requirements.filter((item) => !item.archived);
  const open = active.filter((item) => item.status !== "fulfilled");
  const deadlines = open
    .filter((item) => item.targetDate && item.targetDate >= today)
    .sort(
      (a, b) =>
        a.targetDate.localeCompare(b.targetDate) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id),
    );
  const attention = open.filter(
    (item) =>
      (item.targetDate && item.targetDate < today) ||
      item.priority === "high" ||
      item.tasks.some(
        (task) =>
          task.status !== "complete" && task.dueDate && task.dueDate < today,
      ),
  );
  return {
    deadlines,
    attention,
    areas: [...new Set(active.map((item) => item.area))].sort().map((area) => {
      const items = active.filter((item) => item.area === area);
      return {
        area,
        total: items.length,
        fulfilled: items.filter((item) => item.status === "fulfilled").length,
        tasks: taskProgress(items.flatMap((item) => item.tasks)),
      };
    }),
  };
}
export function RequirementsOverview({
  requirements,
  disabled,
  onSelect,
  selectedId,
}: {
  requirements: Requirement[];
  disabled: boolean;
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const { deadlines, attention, areas } = overviewData(requirements, today);
  return (
    <div className="requirements-overview ui-stack">
      <div className="ui-grid requirements-overview-columns">
        {[
          {
            title: "Upcoming requirement deadlines",
            items: deadlines,
            empty: "No upcoming deadlines in loaded requirements.",
          },
          {
            title: "Requirements needing attention",
            items: attention,
            empty: "No attention items in loaded requirements.",
          },
        ].map((section) => (
          <section key={section.title} className="surface-card ui-stack">
            <h2>{section.title}</h2>
            <p className="muted-text text-sm">
              {section.title.startsWith("Upcoming")
                ? "Open targets from today onward, earliest first."
                : "Open requirements with high priority, overdue targets, or overdue incomplete tasks."}
            </p>
            {section.items.length ? (
              section.items.map((item) => (
                <SelectableRow
                  key={item.id}
                  selected={selectedId === item.id}
                  title={item.title}
                  description={`${item.area}${item.targetDate ? ` · Target ${readableDate(item.targetDate)}` : ""}`}
                  disabled={disabled}
                  onSelect={() => onSelect(item.id)}
                >
                  <Badge tone="info">{requirementStatuses[item.status]}</Badge>
                </SelectableRow>
              ))
            ) : (
              <p className="muted-text">{section.empty}</p>
            )}
          </section>
        ))}
      </div>
      <section className="surface-card ui-stack">
        <h2>Progress by academic area</h2>
        {!areas.length && (
          <p className="muted-text">
            Create a requirement to start tracking academic progress.
          </p>
        )}
        {areas.map((area) => (
          <div key={area.area} className="ui-stack">
            <strong>{area.area}</strong>
            <p className="muted-text text-sm">
              {area.fulfilled} of {area.total} requirements fulfilled ·{" "}
              {area.tasks.complete} of {area.tasks.total} tasks complete
            </p>
            <ProgressIndicator
              label={`${area.area} requirement fulfillment`}
              value={Math.round((area.fulfilled / area.total) * 100)}
              tone="success"
            />
          </div>
        ))}
      </section>
    </div>
  );
}
