import {
  academicRecordInputSchema,
  type AcademicRecord,
} from "@/schemas/record";
import { referenceHref } from "@/schemas/reference";
import {
  calendarDateTypes,
  type CalendarEntry,
  type CalendarQuery,
} from "@/schemas/calendar";

export function dateOnlyUTC(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(0, 0, 0, 0);
  return date;
}
export function dateKey(date: Date) {
  return `${String(date.getUTCFullYear()).padStart(4, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
export function localToday(date: Date) {
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function isDateOnly(value: unknown): value is string {
  return academicRecordInputSchema.shape.accomplishmentDate.safeParse(value)
    .success;
}
/** Sunday-first full weeks; calendar days are never interpreted in the local zone. */
export function monthDays(month: string) {
  const first = dateOnlyUTC(`${month}-01`);
  const end = new Date(first);
  end.setUTCMonth(end.getUTCMonth() + 1);
  end.setUTCDate(0);
  end.setUTCDate(end.getUTCDate() + (6 - end.getUTCDay()));
  const day = new Date(first);
  day.setUTCDate(day.getUTCDate() - day.getUTCDay());
  const days: string[] = [];
  while (day <= end) {
    days.push(dateKey(day));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return days;
}
export function moveMonth(month: string, direction: number) {
  const day = dateOnlyUTC(`${month}-01`);
  day.setUTCMonth(day.getUTCMonth() + direction);
  return dateKey(day).slice(0, 7);
}
export function monthLabel(month: string) {
  return new Intl.DateTimeFormat("en", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(dateOnlyUTC(`${month}-01`));
}
export function dayLabel(day: string) {
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(dateOnlyUTC(day));
}
export function projectRecordDates(
  record: AcademicRecord,
  query: Pick<CalendarQuery, "month" | "dateType">,
  visibleDays = new Set(monthDays(query.month)),
): CalendarEntry[] {
  return (
    Object.keys(calendarDateTypes) as CalendarEntry["dateField"][]
  ).flatMap((dateField) => {
    const date = record[dateField];
    if (
      (query.dateType !== "all" && query.dateType !== dateField) ||
      !isDateOnly(date) ||
      !visibleDays.has(date)
    )
      return [];
    const reference = { type: "academicRecord" as const, id: record.id };
    return [
      {
        id: `recordLibrary:${record.id}:${dateField}`,
        source: "recordLibrary" as const,
        sourceId: record.id,
        dateField,
        date,
        title: record.title,
        category: record.category,
        status: record.status,
        reference,
        href: referenceHref(reference),
      },
    ];
  });
}
export function sortCalendarEntries(entries: CalendarEntry[]) {
  return [...entries].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.title.localeCompare(b.title, "en") ||
      a.id.localeCompare(b.id),
  );
}
