import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";
import type { CSSProperties } from "react";
import {
  categoryLibraryHref,
  type RecordCategory,
} from "@/features/library/navigation";

export type CategoryCardData = {
  category: RecordCategory;
  title: string;
  description: string;
  icon: LucideIcon;
  accentColor: `var(--category-${RecordCategory})`;
  recordCount?: number | null;
  supportingDocumentCount?: number | null;
  statusBreakdown?: readonly { label: string; count: number }[];
  completionPercentage?: number | null;
  progressLabel?: string;
  dataState?: "ready" | "loading" | "unavailable";
};
function validCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
export function CategoryCard({ data }: { data: CategoryCardData }) {
  const {
    category,
    title,
    description,
    icon: Icon,
    accentColor,
    dataState = "ready",
  } = data;
  const titleId = `dashboard-category-${category}-title`;
  const descriptionId = `dashboard-category-${category}-description`;
  const metrics = [
    { label: "Records", value: data.recordCount },
    { label: "Supporting documents", value: data.supportingDocumentCount },
  ].filter((metric) => validCount(metric.value));
  const statuses =
    data.statusBreakdown?.filter(
      (status) => status.label.trim() && validCount(status.count),
    ) ?? [];
  const progress = data.completionPercentage;
  const showProgress =
    typeof progress === "number" &&
    Number.isFinite(progress) &&
    progress >= 0 &&
    progress <= 100 &&
    Boolean(data.progressLabel?.trim());
  return (
    <Link
      href={categoryLibraryHref(category)}
      prefetch={false}
      className="surface-card dashboard-category-card"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      style={{ "--category-accent": accentColor } as CSSProperties}
    >
      <div className="category-card-content">
        <div className="category-card-heading">
          <span className="category-icon">
            <Icon size={24} aria-hidden="true" />
          </span>
          <h3 id={titleId} className="text-lg font-semibold">
            {title}
          </h3>
        </div>
        <p id={descriptionId} className="muted-text text-sm">
          {description}
        </p>
        {dataState === "loading" && (
          <p role="status" className="muted-text text-sm">
            Loading category summary…
          </p>
        )}
        {dataState === "unavailable" && (
          <p className="muted-text text-sm">Category summary unavailable.</p>
        )}
        {dataState === "ready" && (
          <>
            {metrics.length > 0 && (
              <dl className="category-metrics">
                {metrics.map((metric) => (
                  <div key={metric.label}>
                    <dt className="muted-text text-sm">{metric.label}</dt>
                    <dd className="font-semibold">{metric.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {statuses.length > 0 && (
              <ul className="category-statuses">
                {statuses.map((status, index) => (
                  <li key={`${status.label}-${index}`} className="text-sm">
                    {status.label}: {status.count}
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
          </>
        )}
        <span className="category-card-action text-sm font-semibold">
          View records <ArrowRight size={18} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}
