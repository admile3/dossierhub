import { expect, it } from "vitest";
import {
  calendarDisplayLabel,
  calendarWeeks,
} from "@/features/calendar/week-layout";
import { monthDays } from "@/features/calendar/dates";
import type { DisplayCalendarEntry } from "@/features/calendar/calendar-grid";
const days = monthDays("2026-10");
function span(id: string, start: string, end: string, title = "Testing") {
  return days
    .filter((day) => day >= start && day <= end)
    .map((date) => ({
      id: `${id}:${date}`,
      eventId: id,
      date,
      title,
      label: "Calendar appointment · All day",
      kind: "native",
      spanStart: start,
      spanEnd: end,
    }));
}
function layout(entries: DisplayCalendarEntry[]) {
  const byDay = new Map<string, DisplayCalendarEntry[]>();
  entries.forEach((entry) =>
    byDay.set(entry.date, [...(byDay.get(entry.date) ?? []), entry]),
  );
  return calendarWeeks(days, byDay);
}
it("formats known milestone labels without changing custom labels or internal kinds", () => {
  expect(calendarDisplayLabel("accomplishment")).toBe("Accomplishment");
  expect(calendarDisplayLabel("Record start")).toBe("Record Start");
  expect(calendarDisplayLabel("Record end", true)).toBe("End");
  expect(calendarDisplayLabel("Committee review — custom")).toBe(
    "Committee review — custom",
  );
});
it("renders October 8–9 Testing as one two-column segment, identified by event ID", () => {
  const weeks = layout(span("one", "2026-10-08", "2026-10-09"));
  const segments = weeks.flatMap((week) => week.segments);
  expect(segments).toHaveLength(1);
  expect(segments[0]).toMatchObject({
    start: 4,
    end: 5,
    lane: 0,
    continuesBefore: false,
    continuesAfter: false,
  });
  expect(weeks[1].hidden).toEqual([0, 0, 0, 0, 0, 0, 0]);
});
it("splits long spans at Sunday boundaries and retains lanes for overlapping continuations", () => {
  const weeks = layout([
    ...span("one", "2026-09-30", "2026-10-14"),
    ...span("two", "2026-10-02", "2026-10-12"),
  ]);
  expect(weeks[0].segments).toHaveLength(2);
  expect(
    weeks[0].segments.map((item) => [item.start, item.end, item.lane]),
  ).toEqual([
    [3, 6, 0],
    [5, 6, 1],
  ]);
  expect(
    weeks[1].segments.map((item) => [
      item.start,
      item.end,
      item.lane,
      item.continuesBefore,
      item.continuesAfter,
    ]),
  ).toEqual([
    [0, 6, 0, true, true],
    [0, 6, 1, true, true],
  ]);
  expect(
    weeks[2].segments.map((item) => [
      item.start,
      item.end,
      item.lane,
      item.continuesAfter,
    ]),
  ).toEqual([
    [0, 3, 0, false],
    [0, 1, 1, false],
  ]);
});
it("clips ranges crossing either month edge without inventing occupied days", () => {
  const weeks = layout([
    ...span("before", "2026-09-20", "2026-10-02"),
    ...span("after", "2026-10-30", "2026-11-10"),
  ]);
  expect(weeks[0].segments[0]).toMatchObject({
    start: 0,
    end: 5,
    continuesBefore: true,
    continuesAfter: false,
  });
  expect(weeks.at(-1)!.segments[0]).toMatchObject({
    start: 5,
    end: 6,
    continuesBefore: false,
    continuesAfter: true,
  });
});
it("keeps identical titles on different events and record milestone markers separate", () => {
  const singles = ["startDate", "endDate"].map((kind) => ({
    id: kind,
    date: "2026-10-08",
    title: "Testing",
    label: kind,
    kind,
    recordId: "record",
  }));
  const weeks = layout([
    ...span("one", "2026-10-08", "2026-10-09"),
    ...span("two", "2026-10-08", "2026-10-09"),
    ...singles,
  ]);
  expect(weeks[1].segments).toHaveLength(4);
  expect(weeks[1].segments.filter((item) => item.entry.recordId)).toHaveLength(
    2,
  );
  expect(weeks[1].hidden).toEqual([0, 0, 0, 0, 2, 0, 0]);
});
it("counts overflow per occupied date, with no colliding ranges within a lane", () => {
  const weeks = layout([
    ...span("one", "2026-10-08", "2026-10-10"),
    ...span("two", "2026-10-09", "2026-10-12"),
    ...span("three", "2026-10-08", "2026-10-11"),
  ]);
  for (const week of weeks)
    for (let column = 0; column < 7; column++) {
      const segments = week.segments.filter(
        (item) => item.start <= column && item.end >= column,
      );
      expect(new Set(segments.map((item) => item.lane)).size).toBe(
        segments.length,
      );
      expect(week.hidden[column]).toBe(
        segments.filter((item) => item.lane >= 2).length,
      );
    }
  expect(weeks[1].hidden[5]).toBe(1);
});
it("keeps single-day events in one cell and compacts previously hidden spans when a new week is free", () => {
  const entries = [
    ...span("one", "2026-10-07", "2026-10-10"),
    ...span("two", "2026-10-07", "2026-10-10"),
    ...span("three", "2026-10-08", "2026-10-13"),
    ...span("single", "2026-10-15", "2026-10-15"),
  ];
  const weeks = layout(entries);
  expect(
    weeks[1].segments.find((item) => item.entry.eventId === "three")!.lane,
  ).toBe(2);
  expect(
    weeks[2].segments.find((item) => item.entry.eventId === "three")!.lane,
  ).toBe(0);
  expect(
    weeks[2].segments.find((item) => item.entry.eventId === "single"),
  ).toMatchObject({ start: 4, end: 4, lane: 0 });
});

it("gives earlier appointments the first lane regardless of title", () => {
  const date = "2026-10-21";
  const segments = layout([
    { ...span("a", date, date, "Afternoon")[0], startTime: "14:00" },
    { ...span("b", date, date, "Morning")[0], startTime: "09:00" },
  ]).flatMap((week) => week.segments);
  expect(segments.find((s) => s.lane === 0)?.entry.title).toBe("Morning");
});
