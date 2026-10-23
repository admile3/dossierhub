"use client";
import {
  CalendarDays,
  Building2,
  Users,
  Tag,
  Tags,
  ChevronRight,
} from "lucide-react";
import { useSyncExternalStore } from "react";
import type { CSSProperties } from "react";
import { recordCategories, type AcademicRecord } from "@/schemas/record";

/** Calendar dates are formatted in UTC so a user's time zone cannot change the day. */
export function readableDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(date)
    : value;
}
export function RecordStatusBadge({
  status,
}: {
  status: AcademicRecord["status"];
}) {
  return (
    <span className={`record-badge record-status-${status}`}>
      {status === "active" ? "Active" : "Archived"}
    </span>
  );
}
export function RecordCategoryBadge({
  category,
}: {
  category: AcademicRecord["category"];
}) {
  return (
    <span
      className="record-badge record-category"
      style={
        { "--category-accent": `var(--category-${category})` } as CSSProperties
      }
    >
      {recordCategories[category]}
    </span>
  );
}
export function RecordBadges({ record }: { record: AcademicRecord }) {
  return (
    <div className="record-badges">
      <RecordStatusBadge status={record.status} />
      <RecordCategoryBadge category={record.category} />
    </div>
  );
}
const subscribe = () => () => {};
export function LocalTimestamp({
  value,
  compact = false,
}: {
  value?: string | null;
  compact?: boolean;
}) {
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const date = value ? new Date(value) : null;
  if (!date || !Number.isFinite(date.getTime()))
    return <span>Not available</span>;
  return (
    <time dateTime={value!}>
      {hydrated
        ? new Intl.DateTimeFormat(undefined, {
            year: "numeric",
            month: compact ? "short" : "long",
            day: "numeric",
            ...(!compact
              ? {
                  hour: "numeric" as const,
                  minute: "2-digit" as const,
                  timeZoneName: "short" as const,
                }
              : {}),
          }).format(date)
        : "Loading local time…"}
    </time>
  );
}
export function RecordContent({
  record,
  detailsOnly = false,
}: {
  record: AcademicRecord;
  detailsOnly?: boolean;
}) {
  return (
    <>
      <dl className="record-metadata record-overview">
        {(
          [
            ["Accomplishment date", record.accomplishmentDate],
            ["Start date", record.startDate],
            ["End date", record.endDate],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <CalendarDays size={20} aria-hidden="true" />
              {value ? (
                <time dateTime={value}>{readableDate(value)}</time>
              ) : (
                <span className="muted-text">Not provided</span>
              )}
            </dd>
          </div>
        ))}
        <div>
          <dt>Organization / venue</dt>
          <dd>
            <Building2 size={20} aria-hidden="true" />
            <span>{record.organization || "Not provided"}</span>
          </dd>
        </div>
      </dl>
      {record.description && (
        <section className="record-section" aria-label="Description">
          <h3>Description</h3>
          <p className="whitespace-pre-wrap break-words">
            {record.description}
          </p>
        </section>
      )}
      <div className="record-chip-columns">
        <section className="record-chip-column" aria-label="Contributors">
          <h3>
            <Users size={21} aria-hidden="true" />
            Contributors
          </h3>
          {record.collaborators.length ? (
            <ul className="record-chips">
              {record.collaborators.map((name, index) => (
                <li key={`${index}-${name}`}>{name}</li>
              ))}
            </ul>
          ) : (
            <p className="muted-text text-sm">None added.</p>
          )}
        </section>
        <section
          hidden={detailsOnly}
          className="record-chip-column"
          aria-label="Tags"
        >
          <h3>
            <Tag size={21} aria-hidden="true" />
            Tags
          </h3>
          {record.tags.length ? (
            <ul className="record-chips">
              {(
                record.resolvedTags ??
                record.tags.map(() => ({
                  name: "Unavailable tag",
                  status: "unavailable",
                }))
              ).map((tag, index) => (
                <li key={index}>
                  {tag.name}
                  {tag.status === "archived" ? " (archived)" : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted-text text-sm">No tags assigned.</p>
          )}
        </section>
        {!!record.legacyTags?.length && (
          <section
            hidden={detailsOnly}
            className="record-chip-column legacy-labels"
            aria-label="Legacy tag labels (not assigned)"
          >
            <h3>
              <Tags size={21} aria-hidden="true" />
              <span>
                Legacy tag labels <small>(not assigned)</small>
              </span>
            </h3>
            <ul className="record-chips">
              {record.legacyTags.map((name, index) => (
                <li key={`${index}-${name}`}>{name}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {!detailsOnly && record.externalUrl && (
        <section className="record-section" aria-label="External reference">
          <h3>External reference</h3>
          <a
            className="text-link break-all"
            href={record.externalUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {record.externalUrl}
          </a>
        </section>
      )}
      {record.status === "archived" && (
        <p className="muted-text ui-space-top text-sm">
          This record is archived. Its supporting documents are preserved.
        </p>
      )}
      <details className="record-technical">
        <summary>
          <ChevronRight
            className="record-details-chevron"
            size={18}
            aria-hidden="true"
          />
          <span>Details</span>
          <span className="record-details-hint"> (click to expand)</span>
        </summary>
        <dl className="record-metadata ui-space-top-sm">
          <div>
            <dt>Created (local time)</dt>
            <dd>
              <LocalTimestamp value={record.createdAt} />
            </dd>
          </div>
          <div>
            <dt>Updated (local time)</dt>
            <dd>
              <LocalTimestamp value={record.updatedAt} />
            </dd>
          </div>
        </dl>
      </details>
    </>
  );
}
