import { ProgressIndicator } from "@/components/shared/visual";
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
  progressPresentation?: "linear" | "circular";
  supportingText?: string;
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
      <div className="statistic-main">
        {showProgress && data.progressPresentation === "circular" ? (
          <ProgressIndicator
            value={progress!}
            label={data.progressLabel!}
            circular
            tone="success"
          />
        ) : (
          <span className="statistic-icon">
            <Icon size={24} aria-hidden="true" />
          </span>
        )}
        <div className="statistic-copy">
          {ready && validCount(data.value) && (
            <p className="statistic-value">{data.value}</p>
          )}
          <h3 id={`${data.id}-title`} className="statistic-title">
            {data.title}
          </h3>
          {!(ready && validCount(data.value)) && (
            <p
              className="statistic-message muted-text"
              role={dataState === "loading" ? "status" : undefined}
            >
              {dataState === "loading"
                ? "Loading summary…"
                : data.unavailableReason}
            </p>
          )}
          {ready && data.supportingText?.trim() && (
            <p className="statistic-support muted-text">
              {data.supportingText}
            </p>
          )}
          {statuses.length > 0 && (
            <ul className="statistic-breakdown muted-text">
              {statuses.map((item, index) => (
                <li key={`${item.label}-${index}`}>
                  {item.label}: {item.count}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {showProgress && data.progressPresentation !== "circular" && (
        <div className="category-progress statistic-progress">
          <div className="category-progress-label">
            <span>{data.progressLabel}</span>
            <span>{progress}%</span>
          </div>
          <progress
            max={100}
            value={progress!}
            aria-label={data.progressLabel}
          />
        </div>
      )}
    </article>
  );
}
