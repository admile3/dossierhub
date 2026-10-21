"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ArrowUpRight,
} from "lucide-react";
import {
  calendarDateTypes,
  calendarMonthSchema,
  calendarQuerySchema,
  type CalendarEntry,
  type CalendarPage,
} from "@/schemas/calendar";
import { recordCategories } from "@/schemas/record";
import { Library, type RecordPreviewHandle } from "@/features/library/library";
import {
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
import {
  dayLabel,
  isDateOnly,
  localToday,
  monthDays,
  monthLabel,
  moveMonth,
  sortCalendarEntries,
} from "./dates";

const subscribeToToday = (onChange: () => void) => {
  window.addEventListener("focus", onChange);
  return () => window.removeEventListener("focus", onChange);
};
const getToday = () => localToday(new Date());

export function Calendar() {
  const url = useSearchParams();
  const today = useSyncExternalStore(subscribeToToday, getToday, () => "");
  if (!today) return <p role="status">Loading calendar…</p>;
  const params = new URLSearchParams(url.toString());
  for (const key of ["record", "attachment", "action", "day"])
    params.delete(key);
  if (!params.has("month")) params.set("month", today.slice(0, 7));
  const parsed = calendarQuerySchema.safeParse(Object.fromEntries(params));
  return parsed.success && !params.has("cursor") ? (
    <CalendarPanel
      key={params.toString()}
      parameters={params.toString()}
      today={today}
      selected={url.get("day")}
    />
  ) : (
    <div className="surface-card">
      <h1>Calendar</h1>
      <p role="alert">
        This calendar link is invalid. Choose a valid month and filters.
      </p>
      <a className="button button-secondary" href="/calendar">
        Reset calendar
      </a>
    </div>
  );
}
function CalendarPanel({
  parameters,
  today,
  selected,
}: {
  parameters: string;
  today: string;
  selected: string | null;
}) {
  const router = useRouter();
  const query = calendarQuerySchema.parse(
    Object.fromEntries(new URLSearchParams(parameters)),
  );
  const days = monthDays(query.month);
  const selectedDay =
    selected && isDateOnly(selected) && days.includes(selected)
      ? selected
      : days.includes(today)
        ? today
        : `${query.month}-01`;
  const preview = useRef<RecordPreviewHandle>(null);
  const request = useRef<AbortController | null>(null);
  const [pages, setPages] = useState<CalendarPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    preview.current?.restoreFromURL();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    void fetch(`/api/calendar?${parameters}`, {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw Error(data.error ?? "Unable to load calendar dates.");
        if (!controller.signal.aborted) setPages([data]);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => request.current?.abort();
  }, [parameters]);
  async function load(cursor?: string) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError("");
    const params = new URLSearchParams(parameters);
    if (cursor) params.set("cursor", cursor);
    try {
      const response = await fetch(`/api/calendar?${params}`, {
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok)
        throw Error(data.error ?? "Unable to load calendar dates.");
      if (!controller.signal.aborted)
        setPages((previous) => (cursor ? [...previous, data] : [data]));
    } catch (error) {
      if (!controller.signal.aborted)
        setError(
          error instanceof Error ? error.message : "Unable to load dates.",
        );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  function navigate(changes: Record<string, string>) {
    const params = new URLSearchParams(parameters);
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    router.push(`/calendar?${params}`);
  }
  function selectDay(day: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("day", day);
    // Native History updates retain the loaded month and do not add one entry per date click.
    window.history.replaceState(
      window.history.state,
      "",
      url.pathname + url.search + url.hash,
    );
  }
  const entries = sortCalendarEntries([
    ...new Map(
      pages.flatMap((page) => page.entries).map((entry) => [entry.id, entry]),
    ).values(),
  ]);
  const byDay = new Map<string, CalendarEntry[]>();
  for (const entry of entries)
    byDay.set(entry.date, [...(byDay.get(entry.date) ?? []), entry]);
  const latest = pages.at(-1);
  const incomplete = !!latest?.nextCursor;
  const selectedEntries = byDay.get(selectedDay) ?? [];
  const previous = moveMonth(query.month, -1),
    next = moveMonth(query.month, 1);
  return (
    <div className="calendar-module ui-stack">
      <header className="surface-card library-module-header">
        <div>
          <p className="library-eyebrow">Academic dates</p>
          <h1>Calendar</h1>
          <p className="muted-text">
            Explore dates from your account-wide Record Library, independent of
            workspace.
          </p>
        </div>
      </header>
      <section
        className="surface-card calendar-panel"
        aria-labelledby="calendar-month-heading"
      >
        <div className="calendar-toolbar">
          <h2
            id="calendar-month-heading"
            tabIndex={-1}
            data-record-preview-focus
          >
            {monthLabel(query.month)}
          </h2>
          <div className="calendar-toolbar-actions">
            <button
              className="button button-secondary"
              aria-label="Previous month"
              title="Previous month"
              disabled={!calendarMonthSchema.safeParse(previous).success}
              onClick={() => navigate({ month: previous })}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              className="button button-secondary"
              onClick={() =>
                query.month === today.slice(0, 7)
                  ? selectDay(today)
                  : navigate({ month: today.slice(0, 7) })
              }
            >
              Today
            </button>
            <button
              className="button button-secondary"
              aria-label="Next month"
              title="Next month"
              disabled={!calendarMonthSchema.safeParse(next).success}
              onClick={() => navigate({ month: next })}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <button
              className="button button-secondary"
              disabled={loading}
              onClick={() => void load()}
            >
              <RefreshCw size={16} aria-hidden="true" />
              Refresh dates
            </button>
          </div>
        </div>
        <div className="calendar-filters">
          <div className="form-field">
            <label htmlFor="calendar-category">Category</label>
            <select
              id="calendar-category"
              value={query.category ?? ""}
              onChange={(event) => navigate({ category: event.target.value })}
            >
              <option value="">All categories</option>
              {Object.entries(recordCategories).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="calendar-status">Record status</label>
            <select
              id="calendar-status"
              value={query.status}
              onChange={(event) => navigate({ status: event.target.value })}
            >
              <option value="all">All records</option>
              <option value="active">Active</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="calendar-date-type">Date type</label>
            <select
              id="calendar-date-type"
              value={query.dateType}
              onChange={(event) => navigate({ dateType: event.target.value })}
            >
              <option value="all">All date types</option>
              {Object.entries(calendarDateTypes).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="calendar-coverage" role="status" aria-live="polite">
          {loading
            ? "Loading dates — calendar coverage is not yet complete."
            : error
              ? "Calendar coverage could not be confirmed. Previously loaded dates, if any, remain visible."
              : !latest
                ? "Dates have not loaded yet."
                : incomplete
                  ? `${entries.length} dates loaded. This month is not complete — load more dates to check remaining records.`
                  : `${entries.length} dates loaded. All matching records have been checked, including the adjacent days shown.`}
        </div>
        {error && (
          <div role="alert" className="auth-error">
            <p>{error}</p>
            <button
              className="button button-secondary"
              disabled={loading}
              onClick={() => void load(latest?.nextCursor ?? undefined)}
            >
              Retry loading dates
            </button>
          </div>
        )}
        <table
          className="calendar-grid"
          aria-label={monthLabel(query.month)}
          aria-busy={loading}
        >
          <thead>
            <tr>
              {[
                "Sunday",
                "Monday",
                "Tuesday",
                "Wednesday",
                "Thursday",
                "Friday",
                "Saturday",
              ].map((day) => (
                <th key={day} scope="col">
                  <abbr title={day}>{day.slice(0, 3)}</abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: days.length / 7 }, (_, week) => (
              <tr key={week}>
                {days.slice(week * 7, week * 7 + 7).map((day, offset) => {
                  const events = byDay.get(day) ?? [],
                    outside = day.slice(0, 7) !== query.month;
                  return (
                    <td
                      key={day}
                      className={`${outside ? "calendar-outside" : ""} ${day === selectedDay ? "calendar-selected" : ""}`}
                    >
                      <button
                        className="calendar-day"
                        data-calendar-date={day}
                        tabIndex={day === selectedDay ? 0 : -1}
                        aria-label={`${dayLabel(day)}; ${events.length} loaded ${events.length === 1 ? "entry" : "entries"}`}
                        aria-pressed={day === selectedDay}
                        aria-current={day === today ? "date" : undefined}
                        disabled={!isDateOnly(day)}
                        onClick={() => selectDay(day)}
                        onKeyDown={(event) => {
                          const index = week * 7 + offset;
                          const delta: Record<string, number> = {
                            ArrowLeft: -1,
                            ArrowRight: 1,
                            ArrowUp: -7,
                            ArrowDown: 7,
                            Home: -offset,
                            End: 6 - offset,
                          };
                          if (delta[event.key] !== undefined) {
                            const target = days[index + delta[event.key]];
                            if (target) {
                              event.preventDefault();
                              document
                                .querySelector<HTMLButtonElement>(
                                  `[data-calendar-date="${target}"]`,
                                )
                                ?.focus();
                            }
                          }
                        }}
                      >
                        {Number(day.split("-")[2])}
                        {!!events.length && (
                          <span
                            className="calendar-mobile-count"
                            aria-hidden="true"
                          >
                            {events.length}
                          </span>
                        )}
                      </button>
                      <div className="calendar-cell-events">
                        {events.slice(0, 2).map((entry) => (
                          <button
                            key={entry.id}
                            className={`calendar-event calendar-event-${entry.dateField}`}
                            title={`${calendarDateTypes[entry.dateField]}: ${entry.title}`}
                            aria-label={`${calendarDateTypes[entry.dateField]}: ${entry.title}`}
                            onClick={() =>
                              preview.current?.open(entry.sourceId)
                            }
                          >
                            <span>
                              {calendarDateTypes[entry.dateField].replace(
                                "Record ",
                                "",
                              )}
                            </span>
                            {entry.title}
                          </button>
                        ))}
                        {events.length > 2 && (
                          <button
                            className="calendar-more"
                            onClick={() => {
                              selectDay(day);
                              document
                                .getElementById("calendar-agenda-heading")
                                ?.focus();
                            }}
                          >
                            +{events.length - 2} more
                          </button>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        {incomplete && (
          <button
            className="button button-secondary calendar-load-more"
            disabled={loading}
            onClick={() => void load(latest.nextCursor!)}
          >
            Load more dates
          </button>
        )}
        <details className="calendar-retrieval-details">
          <summary>Calendar coverage</summary>
          <p className="muted-text text-sm">
            {pages.reduce((sum, page) => sum + page.scanned, 0)} records
            checked. Dates are loaded in bounded requests; All records checks
            active records before archived records. Dates can change during
            traversal. Refresh dates after editing a record.
          </p>
        </details>
      </section>
      <section
        className="surface-card calendar-agenda"
        aria-labelledby="calendar-agenda-heading"
      >
        <header>
          <CalendarDays size={21} aria-hidden="true" />
          <div>
            <p className="library-eyebrow">Selected day</p>
            <h2 id="calendar-agenda-heading" tabIndex={-1}>
              {dayLabel(selectedDay)}
            </h2>
          </div>
        </header>
        <p className="sr-only" role="status">
          {dayLabel(selectedDay)} selected. {selectedEntries.length} loaded
          entries.
        </p>
        {selectedEntries.length ? (
          <ul className="calendar-agenda-list">
            {selectedEntries.map((entry) => (
              <li key={entry.id}>
                <div>
                  <span className="calendar-date-label">
                    {calendarDateTypes[entry.dateField]}
                  </span>
                  <button
                    className="library-record-title"
                    onClick={() => preview.current?.open(entry.sourceId)}
                  >
                    {entry.title}
                  </button>
                  <div className="record-badges">
                    <RecordCategoryBadge category={entry.category} />
                    <RecordStatusBadge status={entry.status} />
                  </div>
                </div>
                <button
                  className="button button-secondary directory-icon-button"
                  aria-label={`View ${entry.title}, ${calendarDateTypes[entry.dateField]}`}
                  title="View source record"
                  onClick={() => preview.current?.open(entry.sourceId)}
                >
                  <ArrowUpRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted-text calendar-agenda-empty">
            {loading
              ? "Loading dates for this day…"
              : incomplete || error
                ? "No loaded entries for this day. Calendar coverage is incomplete."
                : "No record dates on this day."}
          </p>
        )}
      </section>
      <Library
        initialPage={{ records: [], nextCursor: null }}
        previewOnly
        previewRef={preview}
        previewRefreshNotice="Record saved. Refresh dates to update the calendar."
      />
    </div>
  );
}
