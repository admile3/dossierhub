// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  parseTime,
  timeLabel,
  TimeChoice,
  zoneOptions,
} from "@/features/calendar/scheduling-controls";
afterEach(cleanup);
it("parses exact minutes and noon/midnight without accepting invalid times", () => {
  expect(parseTime("9:07 am")).toBe("09:07");
  expect(parseTime("12:00 AM")).toBe("00:00");
  expect(parseTime("12:00 PM")).toBe("12:00");
  expect(timeLabel("23:59")).toBe("11:59 PM");
  for (const value of ["13:00 PM", "9:60 AM", "0:15 AM", "junk"])
    expect(parseTime(value)).toBe("");
});
it("lets keyboard users navigate increments while preserving exact-minute entry", () => {
  const { container } = render(
    <TimeChoice label="Start time" name="startTime" initial="09:00" />,
  );
  const input = screen.getByRole("combobox");
  fireEvent.focus(input);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(container.querySelector('input[type="hidden"]')).toHaveValue("09:15");
  fireEvent.change(input, { target: { value: "9:07 AM" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(container.querySelector('input[type="hidden"]')).toHaveValue("09:07");
});
it("preserves typed quarter-hour values on Enter rather than choosing the first suggestion", () => {
  const { container } = render(
    <TimeChoice label="Start time" name="startTime" initial="09:00" />,
  );
  const input = screen.getByRole("combobox");
  for (const [text, stored] of [
    ["8:00 PM", "20:00"],
    ["9:15 AM", "09:15"],
    ["12:00 PM", "12:00"],
  ]) {
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(container.querySelector('input[type="hidden"]')).toHaveValue(stored);
  }
});
it("offers worldwide canonical zones, preserves existing aliases, and previews date-sensitive DST offsets", () => {
  const winter = zoneOptions("America/New_York", "2026-01-15"),
    summer = zoneOptions("America/New_York", "2026-07-15");
  expect(
    winter.find((zone) => zone.value === "America/New_York")?.label,
  ).toContain("GMT-5");
  expect(
    summer.find((zone) => zone.value === "America/New_York")?.label,
  ).toContain("GMT-4");
  expect(
    zoneOptions("US/Eastern", "2026-01-15").some(
      (zone) => zone.value === "US/Eastern" && zone.label.includes("Eastern"),
    ),
  ).toBe(true);
  expect(winter.some((zone) => zone.value === "Asia/Tokyo")).toBe(true);
  expect(winter.some((zone) => zone.value === "Africa/Nairobi")).toBe(true);
  expect(
    zoneOptions("Invalid/Zone", "2026-01-15").some(
      (zone) => zone.value === "Invalid/Zone",
    ),
  ).toBe(false);
});
