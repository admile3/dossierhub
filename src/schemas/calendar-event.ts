import { z } from "zod";
import { academicRecordInputSchema, recordIdSchema } from "./record";
import { workspaceIdSchema } from "./academic-workspace";
import { tagIdSchema, type TagLabel } from "./tag";
import { itemReferenceSchema, type ReferenceResolution } from "./reference";
import { calendarMonthSchema } from "./calendar";
import { dateOnlyUTC, dateKey } from "@/features/calendar/dates";
const date = academicRecordInputSchema.shape.accomplishmentDate;
const time = z.union([
  z.literal(""),
  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
]);
export const calendarEventIdSchema = recordIdSchema;
export const calendarEventInputSchema = z
  .object({
    title: z.string().trim().min(1, "Enter an event title.").max(300),
    startDate: date,
    endDate: z.union([z.literal(""), date]).default(""),
    allDay: z.boolean().default(true),
    startTime: time.default(""),
    endTime: time.default(""),
    timeZone: z.string().max(100).default(""),
    description: z.string().trim().max(10000).default(""),
    location: z.string().trim().max(300).default(""),
    workspaceId: workspaceIdSchema.nullable().default(null),
    tags: z
      .array(tagIdSchema)
      .max(30)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Choose each tag once.",
      )
      .default([]),
    relatedRecords: z
      .array(itemReferenceSchema.options[0])
      .max(20)
      .refine(
        (refs) => new Set(refs.map((ref) => ref.id)).size === refs.length,
        "Choose each record once.",
      )
      .default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    try {
      eventTemporal(value);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        path: ["startDate"],
        message: error instanceof Error ? error.message : "Check event dates.",
      });
    }
  });
export type CalendarEventInput = z.infer<typeof calendarEventInputSchema>;
/** Wall-clock instants are resolved under an explicit IANA zone; repeated times use the first occurrence. */
export function zonedInstant(day: string, time: string, zone: string) {
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const [hour, minute] = time.split(":").map(Number);
  const nominal = dateOnlyUTC(day);
  nominal.setUTCHours(hour, minute);
  const target = nominal.getTime(),
    candidates = new Set<number>();
  for (let hours = -36; hours <= 36; hours += 6) {
    const sample = target + hours * 3600000;
    const parts = Object.fromEntries(
      format
        .formatToParts(new Date(sample))
        .map((part) => [part.type, part.value]),
    );
    const wall = dateOnlyUTC(
      `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}`,
    );
    wall.setUTCHours(
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    const candidate = target - (wall.getTime() - sample);
    const actual = Object.fromEntries(
      format
        .formatToParts(new Date(candidate))
        .map((part) => [part.type, part.value]),
    );
    if (
      `${actual.year.padStart(4, "0")}-${actual.month}-${actual.day}` === day &&
      `${actual.hour}:${actual.minute}` === time &&
      actual.second === "00"
    )
      candidates.add(candidate);
  }
  if (!candidates.size)
    throw Error(
      "This clock time does not exist in the selected timezone. Choose another time.",
    );
  return new Date(Math.min(...candidates)).toISOString();
}
export function eventTemporal(
  value: Pick<
    CalendarEventInput,
    "startDate" | "endDate" | "allDay" | "startTime" | "endTime" | "timeZone"
  >,
) {
  const end = value.endDate || value.startDate;
  if (end < value.startDate)
    throw Error("End date must be on or after start date.");
  const span =
    (dateOnlyUTC(end).getTime() - dateOnlyUTC(value.startDate).getTime()) /
    86400000;
  if (span > 365) throw Error("Events may span at most 366 calendar days.");
  let startsAt: string | null = null,
    endsAt: string | null = null;
  if (value.allDay) {
    if (value.startTime || value.endTime || value.timeZone)
      throw Error("All-day events must not include times or a timezone.");
  } else {
    if (!value.startTime || !value.endTime || !value.timeZone)
      throw Error("Timed events require start/end times and an IANA timezone.");
    startsAt = zonedInstant(value.startDate, value.startTime, value.timeZone);
    endsAt = zonedInstant(end, value.endTime, value.timeZone);
    if (endsAt <= startsAt)
      throw Error(
        "The event must end after it starts. For overnight events, choose the following end date.",
      );
  }
  const calendarDays: string[] = [],
    cursor = dateOnlyUTC(value.startDate);
  for (let i = 0; i <= span; i++) {
    const key = dateKey(cursor);
    if (!(i > 0 && key === end && !value.allDay && value.endTime === "00:00"))
      calendarDays.push(key);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return { startsAt, endsAt, calendarDays };
}
export type CalendarEvent = CalendarEventInput & {
  id: string;
  ownerUid: string;
  schemaVersion: 1;
  createdAt: string;
  updatedAt: string;
  startsAt: string | null;
  endsAt: string | null;
  resolvedTags?: TagLabel[];
  workspace?: { id: string; name: string; status: string } | null;
  resolvedRecords?: ReferenceResolution[];
};
export const nativeCalendarQuerySchema = z
  .object({
    month: calendarMonthSchema,
    workspace: z.union([z.literal("none"), workspaceIdSchema]).optional(),
    tag: tagIdSchema.optional(),
    cursor: z.string().min(1).max(4096).optional(),
  })
  .strict();
export type NativeEventSummary = Pick<
  CalendarEvent,
  | "id"
  | "title"
  | "startDate"
  | "endDate"
  | "allDay"
  | "startTime"
  | "endTime"
  | "timeZone"
  | "workspaceId"
  | "tags"
> & { resolvedTags?: TagLabel[] };
export type NativeEventPage = {
  events: NativeEventSummary[];
  nextCursor: string | null;
  inspected: number;
};
