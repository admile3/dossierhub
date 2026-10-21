"use client";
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
export function LocalTimestamp({ value }: { value?: string | null }) {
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
            month: "long",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
            timeZoneName: "short",
          }).format(date)
        : "Loading local time…"}
    </time>
  );
}
export function RecordContent({ record }: { record: AcademicRecord }) {
  return (
    <>
      <dl className="record-metadata ui-space-top">
        <div>
          <dt>Accomplishment date</dt>
          <dd>
            <time dateTime={record.accomplishmentDate}>
              {readableDate(record.accomplishmentDate)}
            </time>
          </dd>
        </div>
        {record.startDate && (
          <div>
            <dt>Start date</dt>
            <dd>
              <time dateTime={record.startDate}>
                {readableDate(record.startDate)}
              </time>
            </dd>
          </div>
        )}
        {record.endDate && (
          <div>
            <dt>End date</dt>
            <dd>
              <time dateTime={record.endDate}>
                {readableDate(record.endDate)}
              </time>
            </dd>
          </div>
        )}
        {record.organization && (
          <div>
            <dt>Organization / venue</dt>
            <dd>{record.organization}</dd>
          </div>
        )}
      </dl>
      {record.description && (
        <section className="record-section" aria-label="Description">
          <h3>Description</h3>
          <p className="whitespace-pre-wrap break-words">
            {record.description}
          </p>
        </section>
      )}
      {(
        [
          ["Contributors", record.collaborators],
          [
            "Tags",
            (
              record.resolvedTags ??
              record.tags.map(() => ({
                name: "Unavailable tag",
                status: "unavailable",
              }))
            ).map(
              (tag) =>
                `${tag.name}${tag.status === "archived" ? " (archived)" : ""}`,
            ),
          ],
          ["Legacy tag labels (not assigned)", record.legacyTags ?? []],
        ] as const
      ).map(
        ([label, values]) =>
          values.length > 0 && (
            <section key={label} className="record-section" aria-label={label}>
              <h3>{label}</h3>
              <ul className="record-chips">
                {values.map((value, index) => (
                  <li key={`${index}-${value}`}>{value}</li>
                ))}
              </ul>
            </section>
          ),
      )}
      {record.externalUrl && (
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
        <summary>Details</summary>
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
