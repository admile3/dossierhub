import { z } from "zod";
import { dateOnlyUTC, dateKey } from "@/features/calendar/dates";
import { zonedInstant } from "./calendar-event";
import { recordIdSchema } from "./record";
export const dashboardZoneSchema = z
  .string()
  .min(1)
  .max(100)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value }).format();
      return true;
    } catch {
      return false;
    }
  }, "Choose a valid timezone.");
export function eventCountWindow(zoneInput: unknown, now = new Date()) {
  const zone = dashboardZoneSchema.parse(zoneInput);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (kind: string) => parts.find((p) => p.type === kind)!.value;
  const today = `${value("year")}-${value("month")}-${value("day")}`;
  const end = dateOnlyUTC(today);
  end.setUTCDate(end.getUTCDate() + 30);
  const endDate = dateKey(end);
  return {
    now: now.toISOString(),
    today,
    endDate,
    end: zonedInstant(endDate, "00:00", zone),
  };
}
export const taskTargetSchema = z
  .object({
    workspace: recordIdSchema,
    requirement: recordIdSchema,
    task: recordIdSchema,
  })
  .strict();
export function taskTargetFromURL(url: string) {
  const params = new URL(url, "http://local").searchParams;
  if (!["workspace", "requirement", "task"].some((key) => params.has(key)))
    return null;
  if (
    ["workspace", "requirement", "task"].some(
      (key) => params.getAll(key).length !== 1,
    )
  )
    throw Error("Invalid task link.");
  const parsed = taskTargetSchema.safeParse(
    Object.fromEntries(
      ["workspace", "requirement", "task"].map((key) => [key, params.get(key)]),
    ),
  );
  if (!parsed.success) throw Error("Invalid task link.");
  return parsed.data;
}
export function taskTargetHref(
  workspace: string,
  requirement: string,
  task: string,
) {
  return `/requirements?${new URLSearchParams(taskTargetSchema.parse({ workspace, requirement, task }))}`;
}
export function taskUrgency(due: string, today: string) {
  if (!due) return { label: "No due date", tone: "neutral" as const };
  if (!today) return { label: "Due date", tone: "neutral" as const };
  if (due < today) return { label: "Overdue", tone: "danger" as const };
  const soon = dateOnlyUTC(today);
  soon.setUTCDate(soon.getUTCDate() + 7);
  return due <= dateKey(soon)
    ? {
        label: due === today ? "Due today" : "Due soon",
        tone: "warning" as const,
      }
    : { label: "Later", tone: "neutral" as const };
}

/** Format calendar dates without converting them to the browser's timezone. */
export function taskDueDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(date)
    : "Due date unavailable";
}
