import { expect, it } from "vitest";
import {
  calendarEventInputSchema,
  eventTemporal,
  zonedInstant,
} from "@/schemas/calendar-event";
const input = { title: "Committee meeting", startDate: "2026-10-21" };
it("validates native event fields and preserves date-only membership across multiple days", () => {
  const event = calendarEventInputSchema.parse({
    ...input,
    endDate: "2026-10-23",
  });
  expect(eventTemporal(event)).toEqual({
    startsAt: null,
    endsAt: null,
    calendarDays: ["2026-10-21", "2026-10-22", "2026-10-23"],
  });
  for (const changes of [
    { title: "" },
    { startDate: "2026-02-30" },
    { endDate: "2026-10-20" },
    { endDate: "2028-10-21" },
    { ownerUid: "other" },
    { allDay: true, startTime: "10:00" },
    {
      relatedRecords: [
        {
          type: "supportingDocument",
          recordId: "A".repeat(20),
          id: "a".repeat(32),
        },
      ],
    },
  ])
    expect(
      calendarEventInputSchema.safeParse({ ...input, ...changes }).success,
    ).toBe(false);
});
it("resolves explicit IANA zones, overnight times and exclusive midnight endings", () => {
  const event = calendarEventInputSchema.parse({
    ...input,
    allDay: false,
    startTime: "23:00",
    endDate: "2026-10-22",
    endTime: "01:00",
    timeZone: "America/New_York",
  });
  expect(eventTemporal(event)).toEqual({
    startsAt: "2026-10-22T03:00:00.000Z",
    endsAt: "2026-10-22T05:00:00.000Z",
    calendarDays: ["2026-10-21", "2026-10-22"],
  });
  expect(eventTemporal({ ...event, endTime: "00:00" }).calendarDays).toEqual([
    "2026-10-21",
  ]);
  expect(
    calendarEventInputSchema.safeParse({
      ...event,
      endDate: "",
      endTime: "01:00",
    }).success,
  ).toBe(false);
});
it("rejects missing/invalid zones and DST gaps; explicitly chooses the first repeated time", () => {
  const timed = {
    ...input,
    allDay: false,
    startTime: "09:00",
    endTime: "10:00",
    timeZone: "UTC",
  };
  for (const changes of [
    { timeZone: "" },
    { timeZone: "Invalid/Zone" },
    { startTime: "25:00" },
    { endTime: "09:00" },
    {
      startDate: "2026-03-08",
      startTime: "02:30",
      timeZone: "America/New_York",
    },
  ])
    expect(
      calendarEventInputSchema.safeParse({ ...timed, ...changes }).success,
    ).toBe(false);
  expect(zonedInstant("2026-11-01", "01:30", "America/New_York")).toBe(
    "2026-11-01T05:30:00.000Z",
  );
});
it("stores distinct stable tag IDs and multiple typed record references, rejecting duplicates", () => {
  const tags = ["T".repeat(20)],
    relatedRecords = [{ type: "academicRecord", id: "A".repeat(20) }];
  expect(
    calendarEventInputSchema.parse({ ...input, tags, relatedRecords })
      .relatedRecords,
  ).toEqual(relatedRecords);
  expect(
    calendarEventInputSchema.safeParse({ ...input, tags: [...tags, ...tags] })
      .success,
  ).toBe(false);
  expect(
    calendarEventInputSchema.safeParse({
      ...input,
      relatedRecords: [...relatedRecords, ...relatedRecords],
    }).success,
  ).toBe(false);
});
