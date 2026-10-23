"use client";
import { dayLabel, isDateOnly } from "./dates";
export type DisplayCalendarEntry = {
  id: string;
  date: string;
  title: string;
  label: string;
  kind: string;
  time?: string;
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
  return (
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
        {Array.from({ length: days.length / 7 }, (_, week) => (
          <tr key={week}>
            {days.slice(week * 7, week * 7 + 7).map((day, offset) => {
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
                    {Number(day.split("-")[2])}
                    {!!entries.length && (
                      <span
                        className="calendar-mobile-count"
                        aria-hidden="true"
                      >
                        {entries.length}
                      </span>
                    )}
                  </button>
                  <div className="calendar-cell-events">
                    {entries.slice(0, 2).map((entry) => (
                      <button
                        key={entry.id}
                        className={`calendar-event calendar-event-${entry.kind}`}
                        aria-pressed={
                          !!entry.eventId && entry.eventId === selectedEvent
                        }
                        title={`${entry.label}: ${entry.title}`}
                        aria-label={`${entry.label}: ${entry.title}`}
                        onClick={() => onEntry(entry)}
                      >
                        <span className="calendar-event-time">
                          <i aria-hidden="true" />
                          {entry.time ?? entry.label.replace("Record ", "")}
                        </span>
                        <strong>{entry.title}</strong>
                      </button>
                    ))}
                    {entries.length > 2 && (
                      <button
                        className="calendar-more"
                        aria-label={`Show all ${entries.length} events on ${dayLabel(day)}`}
                        onClick={() => onDay(day)}
                      >
                        +{entries.length - 2} more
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
  );
}
