import type { LucideIcon } from "lucide-react";

export type StatisticCardData = {
  id: string;
  title: string;
  icon: LucideIcon;
  value?: number | null;
  unavailableReason: string;
  dataState?: "ready" | "loading" | "unavailable";
  statusBreakdown?: readonly { label: string; count: number }[];
  completionPercentage?: number | null;
  progressLabel?: string;
};
const validCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
export function StatisticCard({ data }: { data: StatisticCardData }) {
  const { icon: Icon, dataState = "ready" } = data;
  const ready = dataState === "ready";
  const progress = data.completionPercentage;
  const showProgress =
    ready &&
    typeof progress === "number" &&
    Number.isFinite(progress) &&
    progress >= 0 &&
    progress <= 100 &&
    Boolean(data.progressLabel?.trim());
  const statuses = ready
    ? (data.statusBreakdown?.filter(
        (item) => item.label.trim() && validCount(item.count),
      ) ?? [])
    : [];
  return (
    <article
      className="surface-card dashboard-statistic"
      aria-labelledby={`${data.id}-title`}
    >
      <div className="category-card-heading">
        <Icon size={20} aria-hidden="true" />
        <h3 id={`${data.id}-title`} className="text-sm font-semibold">
          {data.title}
        </h3>
      </div>
      {ready && validCount(data.value) ? (
        <p className="text-2xl font-semibold">{data.value}</p>
      ) : (
        <p
          className="muted-text text-sm"
          role={dataState === "loading" ? "status" : undefined}
        >
          {dataState === "loading"
            ? "Loading summary…"
            : data.unavailableReason}
        </p>
      )}
      {statuses.length > 0 && (
        <ul className="category-statuses">
          {statuses.map((item, index) => (
            <li key={`${item.label}-${index}`} className="text-sm">
              {item.label}: {item.count}
            </li>
          ))}
        </ul>
      )}
      {showProgress && (
        <div className="category-progress">
          <div className="category-progress-label text-sm">
            <span>{data.progressLabel}</span>
            <span>{progress}%</span>
          </div>
          <progress
            max={100}
            value={progress}
            aria-label={data.progressLabel}
          />
        </div>
      )}
    </article>
  );
}
