"use client";
import { calendarDisplayLabel, calendarWeeks } from "./week-layout";
import { dayLabel, isDateOnly } from "./dates";
export type DisplayCalendarEntry = {
  id: string;
  date: string;
  title: string;
  label: string;
  kind: string;
  time?: string;
  startTime?: string;
  timeZone?: string;
  /** Effective occupied dates in the event’s stored timezone; never record ranges. */
  spanStart?: string;
  spanEnd?: string;
  eventId?: string;
  recordId?: string;
  category?: import("@/schemas/record").AcademicRecord["category"];
  status?: import("@/schemas/record").AcademicRecord["status"];
};
export function CalendarGrid({
  month,
  label,
  today,
  selected,
  selectedEvent,
  days,
  byDay,
  onDay,
  onEntry,
}: {
  month: string;
  label: string;
  today: string;
  selected: string;
  selectedEvent?: string | null;
  days: string[];
  byDay: Map<string, DisplayCalendarEntry[]>;
  onDay: (day: string) => void;
  onEntry: (entry: DisplayCalendarEntry) => void;
}) {
  const scheduled = days.filter(
    (day) => day.startsWith(month) && byDay.get(day)?.length,
  );
  return (
    <>
      <table className="calendar-grid" aria-label={label}>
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
          {calendarWeeks(days, byDay).map(
            ({ dates, segments, hidden }, week) => (
              <tr
                key={week}
                className="calendar-week"
                data-lanes={
                  segments.some((s) => s.lane === 1)
                    ? 2
                    : segments.length
                      ? 1
                      : 0
                }
              >
                {dates.map((day, offset) => {
                  const entries = byDay.get(day) ?? [];
                  return (
                    <td
                      key={day}
                      className={`${day.slice(0, 7) !== month ? "calendar-outside" : ""} ${day === selected ? "calendar-selected" : ""}`}
                    >
                      <button
                        className="calendar-day"
                        data-calendar-date={day}
                        tabIndex={day === selected ? 0 : -1}
                        aria-label={`${dayLabel(day)}; ${entries.length} loaded ${entries.length === 1 ? "event" : "events"}`}
                        aria-pressed={day === selected}
                        aria-current={day === today ? "date" : undefined}
                        disabled={!isDateOnly(day)}
                        onClick={() => onDay(day)}
                        onKeyDown={(event) => {
                          const index = week * 7 + offset,
                            delta: Record<string, number> = {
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
                        <span className="calendar-day-number">
                          {Number(day.split("-")[2])}
                        </span>
                        {!!entries.length && (
                          <span
                            className="calendar-mobile-count"
                            aria-hidden="true"
                          >
                            {entries.length}
                          </span>
                        )}
                      </button>
                      <div
                        className="calendar-event-space"
                        aria-hidden="true"
                      />
                      {offset === 0 && (
                        <div className="calendar-week-events">
                          {segments
                            .filter((segment) => segment.lane < 2)
                            .map((segment) => {
                              const { entry } = segment;
                              const spanning =
                                !!entry.spanStart &&
                                entry.spanStart < entry.spanEnd!;
                              const accessible = `${calendarDisplayLabel(entry.label)}: ${entry.title}${spanning ? `; ${dayLabel(entry.spanStart!)} through ${dayLabel(entry.spanEnd!)}${segment.continuesBefore ? "; continues from previous week" : ""}${segment.continuesAfter ? "; continues next week" : ""}` : `; ${dayLabel(entry.date)}`}`;
                              return (
                                <button
                                  key={entry.id}
                                  className={`calendar-event calendar-event-${entry.kind}${spanning ? " calendar-event-span" : ""}${segment.continuesBefore ? " continues-before" : ""}${segment.continuesAfter ? " continues-after" : ""}`}
                                  style={{
                                    gridColumn: `${segment.start + 1} / ${segment.end + 2}`,
                                    gridRow: segment.lane + 1,
                                  }}
                                  aria-pressed={
                                    !!entry.eventId &&
                                    entry.eventId === selectedEvent
                                  }
                                  title={accessible}
                                  aria-label={accessible}
                                  onClick={() => onEntry(entry)}
                                >
                                  <span className="calendar-event-time">
                                    <i aria-hidden="true" />
                                    {segment.continuesBefore
                                      ? "Continues"
                                      : (entry.time ??
                                        calendarDisplayLabel(
                                          entry.label,
                                          true,
                                        ))}
                                  </span>
                                  <strong>{entry.title}</strong>
                                  {segment.continuesAfter && (
                                    <span className="sr-only">
                                      Continues next week
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                        </div>
                      )}
                      <div className="calendar-overflow-slot">
                        {hidden[offset] > 0 && (
                          <button
                            className="calendar-more"
                            aria-label={`Show all ${entries.length} events on ${dayLabel(day)}`}
                            onClick={() => onDay(day)}
                          >
                            +{hidden[offset]} more
                          </button>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ),
          )}
        </tbody>
      </table>
      {scheduled.length > 0 && (
        <section className="month-agenda">
          <h2>Month agenda</h2>
          {scheduled.map((day) => {
            const entries = byDay.get(day)!;
            return (
              <button type="button" key={day} onClick={() => onDay(day)}>
                <time dateTime={day} aria-label={dayLabel(day)}>
                  {dayLabel(day).slice(0, 3)}
                  <strong>{Number(day.slice(-2))}</strong>
                </time>
                <span>
                  {entries.slice(0, 2).map((entry) => (
                    <span key={entry.id}>
                      <strong>{entry.title}</strong>
                      <small>{entry.time ?? entry.label}</small>
                    </span>
                  ))}
                  {entries.length > 2 && (
                    <small>+{entries.length - 2} more</small>
                  )}
                </span>
              </button>
            );
          })}
        </section>
      )}
    </>
  );
}
