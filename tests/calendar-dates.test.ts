import { afterEach, expect, it, vi } from "vitest";
import {
  academicRecordInputSchema,
  type AcademicRecord,
} from "@/schemas/record";
import { calendarQuerySchema } from "@/schemas/calendar";
import {
  dateOnlyUTC,
  dayLabel,
  localToday,
  monthDays,
  moveMonth,
  projectRecordDates,
} from "@/features/calendar/dates";
const record: AcademicRecord = {
  ...academicRecordInputSchema.parse({
    title: "Study",
    category: "research",
    accomplishmentDate: "2026-03-08",
    startDate: "2026-03-01",
    endDate: "2026-03-31",
  }),
  id: "R".repeat(20),
  ownerUid: "owner",
  schemaVersion: 1,
  status: "active",
  createdAt: "",
  updatedAt: "",
};
afterEach(() => vi.unstubAllEnvs());
it.each([
  ["2026-02", 28],
  ["2024-02", 35],
  ["2026-08", 42],
])("aligns %s in %i Sunday-first visible days", (month, length) => {
  const days = monthDays(month as string);
  expect(days).toHaveLength(length as number);
  expect(dateOnlyUTC(days[0]).getUTCDay()).toBe(0);
  expect(dateOnlyUTC(days.at(-1)!).getUTCDay()).toBe(6);
  expect(new Set(days).size).toBe(length);
});
it("handles leap centuries, year rollover and low year numbers", () => {
  expect(monthDays("2000-02")).toContain("2000-02-29");
  expect(monthDays("1900-02")).not.toContain("1900-02-29");
  expect(moveMonth("2026-12", 1)).toBe("2027-01");
  expect(moveMonth("2026-01", -1)).toBe("2025-12");
  expect(moveMonth("0099-12", 1)).toBe("0100-01");
  expect(monthDays("0001-01").length).toBeLessThanOrEqual(42);
  expect(monthDays("9999-12").length).toBeLessThanOrEqual(42);
});
it("projects multiple source dates with stable field identities, including dates on the same day", () => {
  const query = calendarQuerySchema.parse({ month: "2026-03" });
  const entries = projectRecordDates(record, query);
  expect(entries.map((entry) => entry.dateField)).toEqual([
    "accomplishmentDate",
    "startDate",
    "endDate",
  ]);
  expect(new Set(entries.map((entry) => entry.id)).size).toBe(3);
  expect(
    projectRecordDates(
      { ...record, title: "Renamed", accomplishmentDate: "2026-03-09" },
      query,
    ).map((entry) => entry.id),
  ).toEqual(entries.map((entry) => entry.id));
  const sameDay = projectRecordDates(
    {
      ...record,
      startDate: record.accomplishmentDate,
      endDate: record.accomplishmentDate,
    },
    query,
  );
  expect(sameDay).toHaveLength(3);
  expect(entries[0].reference).toEqual({
    type: "academicRecord",
    id: record.id,
  });
  expect(entries[0].href).toBe(`/library?record=${record.id}`);
});
it("includes adjacent displayed days but excludes dates outside the visible window and invalid/missing values", () => {
  const query = calendarQuerySchema.parse({ month: "2026-03" });
  expect(
    projectRecordDates(
      {
        ...record,
        accomplishmentDate: "2026-04-04",
        startDate: "2026-04-05",
        endDate: "",
      },
      query,
    ).map((entry) => entry.date),
  ).toEqual(["2026-04-04"]);
  expect(
    projectRecordDates(
      {
        ...record,
        accomplishmentDate: "2026-02-30",
        startDate: "invalid",
        endDate: "",
      },
      query,
    ),
  ).toEqual([]);
  expect(
    projectRecordDates(record, { ...query, dateType: "endDate" }).map(
      (entry) => entry.dateField,
    ),
  ).toEqual(["endDate"]);
});
it.each(["America/Los_Angeles", "America/New_York", "Pacific/Kiritimati"])(
  "never shifts date-only DST boundary values in %s",
  (zone) => {
    vi.stubEnv("TZ", zone);
    for (const day of ["2026-03-08", "2026-11-01"]) {
      const entry = projectRecordDates(
        { ...record, accomplishmentDate: day },
        { month: day.slice(0, 7), dateType: "accomplishmentDate" },
      )[0];
      expect(entry.date).toBe(day);
      expect(dayLabel(day)).toContain(
        day.endsWith("08") ? "March 8" : "November 1",
      );
    }
    const now = new Date("2026-03-08T04:00:00Z");
    expect(localToday(now)).toBe(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
    );
  },
);
it("strictly validates calendar scope and filters", () => {
  expect(calendarQuerySchema.parse({ month: "2026-10" }).status).toBe("all");
  for (const input of [
    { month: "2026-13" },
    { month: "0000-01" },
    { month: "2026-10", uid: "other" },
    { month: "2026-10", dateType: "dueDate" },
  ])
    expect(calendarQuerySchema.safeParse(input).success).toBe(false);
});
