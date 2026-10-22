import type { CalendarEvent } from "@/schemas/calendar-event";
import { dateOnlyUTC } from "./dates";
import { timeLabel } from "./scheduling-controls";

/** Format wall-clock fields as stored: no viewer-zone conversion or fixed-offset substitution. */
export function eventSchedule(
  event: Pick<
    CalendarEvent,
    "startDate" | "endDate" | "startTime" | "endTime" | "allDay" | "timeZone"
  >,
) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
  const start = dateOnlyUTC(event.startDate),
    end = dateOnlyUTC(event.endDate || event.startDate);
  const dates =
    event.endDate && event.endDate !== event.startDate
      ? formatter.formatRange(start, end)
      : formatter.format(start);
  return {
    dates,
    times: event.allDay
      ? "All day"
      : `${timeLabel(event.startTime)} – ${timeLabel(event.endTime)}`,
    zone: event.allDay ? "" : friendlyTimeZone(event.timeZone),
  };
}
export function friendlyTimeZone(zone: string) {
  const known: Record<string, string> = {
    "America/New_York": "Eastern Time (New York)",
    "America/Chicago": "Central Time (Chicago)",
    "America/Denver": "Mountain Time (Denver)",
    "America/Los_Angeles": "Pacific Time (Los Angeles)",
    "Europe/London": "United Kingdom Time (London)",
    "Europe/Berlin": "Central European Time (Berlin)",
    "Asia/Tokyo": "Japan Time (Tokyo)",
    UTC: "Coordinated Universal Time",
  };
  try {
    const canonical = new Intl.DateTimeFormat("en", {
      timeZone: zone,
    }).resolvedOptions().timeZone;
    if (known[canonical]) return known[canonical];
    // Generic zone names stay accurate when a multi-day event crosses DST.
    const parts = new Intl.DateTimeFormat("en", {
      timeZone: zone,
      timeZoneName: "longGeneric",
    }).formatToParts(new Date("2026-01-01T12:00:00Z"));
    const name = parts.find((part) => part.type === "timeZoneName")?.value;
    const city = canonical.split("/").at(-1)?.replaceAll("_", " ");
    return name
      ? `${name}${city && !name.includes(city) ? ` (${city})` : ""}`
      : (city ?? "Event timezone");
  } catch {
    return "Unavailable timezone";
  }
}
