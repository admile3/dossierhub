import { expect, it } from "vitest";
import {
  eventSchedule,
  friendlyTimeZone,
} from "@/features/calendar/event-presentation";
const base = {
  startDate: "2026-10-21",
  endDate: "2026-10-23",
  startTime: "20:00",
  endTime: "10:00",
  timeZone: "America/New_York",
  allDay: false,
};
it("formats a timed multi-day event without raw times or IANA identifiers", () => {
  const value = eventSchedule(base);
  expect(value.dates).toContain("Wednesday, October 21");
  expect(value.dates).toContain("Friday, October 23, 2026");
  expect(value.times).toBe("8:00 PM – 10:00 AM");
  expect(value.zone).toBe("Eastern Time (New York)");
  expect(base.timeZone).toBe("America/New_York");
});
it("handles all-day dates and ranges across months and years without local timezone conversion", () => {
  expect(eventSchedule({ ...base, allDay: true, endDate: "" })).toMatchObject({
    dates: "Wednesday, October 21, 2026",
    times: "All day",
    zone: "",
  });
  const value = eventSchedule({
    ...base,
    startDate: "2026-12-31",
    endDate: "2027-01-02",
    allDay: true,
  });
  expect(value.dates).toContain("December 31, 2026");
  expect(value.dates).toContain("January 2, 2027");
});
it("uses DST-neutral timezone names across transitions and handles worldwide/unsupported zones", () => {
  expect(
    eventSchedule({ ...base, startDate: "2026-10-31", endDate: "2026-11-02" })
      .zone,
  ).toBe("Eastern Time (New York)");
  expect(friendlyTimeZone("US/Eastern")).toBe("Eastern Time (New York)");
  expect(friendlyTimeZone("Asia/Tokyo")).toBe("Japan Time (Tokyo)");
  expect(friendlyTimeZone("Pacific/Auckland")).not.toContain("Pacific/");
  expect(friendlyTimeZone("Invalid/Timezone")).toBe("Unavailable timezone");
});
