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
    <div className="plan-overview">
      <div>
        <section>
          <h2>Requirements needing attention</h2>
          {!attention.length && (
            <p className="muted-text">
              No attention items in loaded requirements.
            </p>
          )}
          {attention.map((item) => {
            const overdue = item.tasks.filter(
              (task) =>
                task.status !== "complete" &&
                task.dueDate &&
                task.dueDate < today,
            ).length;
            const reasons = [
              item.targetDate &&
                item.targetDate < today &&
                "Target overdue · " + readableDate(item.targetDate),
              overdue &&
                `${overdue} overdue ${overdue === 1 ? "task" : "tasks"}`,
              item.priority === "high" && "High priority",
            ].filter(Boolean);
            return (
              <SelectableRow
                key={item.id}
                title={item.title}
                description={reasons.join(" · ")}
                selected={selectedId === item.id}
                disabled={disabled}
                onSelect={() => onSelect(item.id)}
              >
                <Badge tone="info">{item.area}</Badge>
              </SelectableRow>
            );
          })}
        </section>
        <section>
          <h2>Upcoming requirement deadlines</h2>
          {!deadlines.length && (
            <p className="muted-text">
              No upcoming deadlines in loaded requirements.
            </p>
          )}
          {deadlines.map((item) => (
            <div className="plan-deadline" key={item.id}>
              <time
                dateTime={item.targetDate}
                aria-label={readableDate(item.targetDate)}
              >
                {readableDate(item.targetDate).slice(0, 3)}
                <strong>{Number(item.targetDate.slice(-2))}</strong>
              </time>
              <SelectableRow
                title={item.title}
                description={`${item.area} · ${item.targetDate.slice(0, 4)}`}
                selected={selectedId === item.id}
                disabled={disabled}
                onSelect={() => onSelect(item.id)}
              >
                <Badge tone="info">{requirementStatuses[item.status]}</Badge>
              </SelectableRow>
            </div>
          ))}
        </section>
      </div>
      <section className="plan-areas">
        <h2>Progress by academic area</h2>
        {!areas.length && (
          <p className="muted-text">
            Create a requirement to start tracking academic progress.
          </p>
        )}
        {areas.map((area) => (
          <div key={area.area}>
            <strong>{area.area}</strong>
            <ProgressIndicator
              label={`${area.area} requirement fulfillment`}
              value={Math.round((area.fulfilled / area.total) * 100)}
              tone="success"
            />
            <p className="muted-text text-sm">
              {area.fulfilled} of {area.total} fulfilled · {area.tasks.complete}{" "}
              of {area.tasks.total} tasks complete
            </p>
          </div>
        ))}
        {!!areas.length && (
          <p className="muted-text text-sm">
            Mark each requirement fulfilled separately from its tasks.
          </p>
        )}
      </section>
    </div>
  );
}
