// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  academicRecordInputSchema,
  type AcademicRecord,
} from "@/schemas/record";
import {
  calendarEventInputSchema,
  eventTemporal,
  type CalendarEvent,
} from "@/schemas/calendar-event";
import { projectRecordDates } from "@/features/calendar/dates";
import * as calendarDates from "@/features/calendar/dates";
import { referenceHref } from "@/schemas/reference";
import { Calendar } from "@/features/calendar/calendar";
const record: AcademicRecord = {
  ...academicRecordInputSchema.parse({
    title: "Research paper",
    category: "research",
    accomplishmentDate: "2026-10-21",
    startDate: "2026-10-21",
    endDate: "2026-10-21",
  }),
  id: "R".repeat(20),
  status: "active",
  ownerUid: "owner",
  schemaVersion: 1,
  createdAt: "2026-10-21T12:00:00Z",
  updatedAt: "2026-10-21T12:00:00Z",
};
const entries = projectRecordDates(record, {
  month: "2026-10",
  dateType: "all",
});
const page = { entries, scanned: 25, nextCursor: null };
const response = (data: unknown, ok = true) => ({ ok, json: async () => data });
let appointment: CalendarEvent;
function fetches() {
  const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (url.startsWith("/api/calendar/events?"))
      return response({
        events: [appointment],
        inspected: 1,
        nextCursor: null,
      });
    if (url.startsWith("/api/calendar?")) return response(page);
    if (
      url === "/api/calendar/events" ||
      (url.startsWith("/api/calendar/events/") && options?.method === "PUT")
    ) {
      const fields = calendarEventInputSchema.parse(
        JSON.parse(options?.body as string),
      );
      appointment = { ...appointment, ...fields, ...eventTemporal(fields) };
      return response({ id: appointment.id });
    }
    if (url.startsWith("/api/calendar/events/"))
      return response(
        options?.method === "DELETE" ? { deleted: true } : appointment,
      );
    if (url.startsWith("/api/tags?"))
      return response({
        tags: [{ id: "T".repeat(20), name: "Committee", status: "active" }],
        nextCursor: null,
      });
    if (url.startsWith("/api/academic-records?"))
      return response({ records: [record], nextCursor: null });
    if (url === "/api/references/resolve")
      return response(appointment.resolvedRecords![0]);
    if (url.endsWith("/attachments"))
      return response({ attachments: [], nextCursor: null });
    return response(record);
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
beforeEach(() => {
  vi.spyOn(calendarDates, "localToday").mockReturnValue("2026-10-21");
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
  window.history.replaceState({ __NA: true }, "", "/calendar?month=2026-10");
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const fields = calendarEventInputSchema.parse({
    title: "Committee meeting",
    startDate: "2026-10-21",
    relatedRecords: [{ type: "academicRecord", id: record.id }],
  });
  appointment = {
    ...fields,
    ...eventTemporal(fields),
    id: "E".repeat(20),
    ownerUid: "owner",
    schemaVersion: 1,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    resolvedTags: [],
    resolvedRecords: [
      {
        availability: "available",
        ref: { type: "academicRecord", id: record.id },
        type: "academicRecord",
        title: record.title,
        status: "active",
        href: referenceHref({ type: "academicRecord", id: record.id }),
      },
    ],
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
});
const dayButton = () =>
  screen.getByRole("button", { name: /Wednesday, October 21, 2026;/ });
async function ready() {
  await screen.findByText("Calendar is up to date.");
}
it("opens the chosen empty or nonempty day immediately without requests, avoiding the Next internal-history bypass", async () => {
  const fetcher = fetches(),
    push = vi.spyOn(window.history, "pushState");
  render(<Calendar />);
  await ready();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(dayButton());
  let modal = screen.getByRole("dialog", {
    name: "Wednesday, October 21, 2026",
  });
  expect(within(modal).getByText("4 events")).toBeInTheDocument();
  expect(push.mock.calls.at(-1)![0]).not.toHaveProperty("__NA");
  fireEvent(modal, new Event("cancel", { cancelable: true }));
  fireEvent.click(
    screen.getByRole("button", { name: /Thursday, October 22, 2026;/ }),
  );
  modal = screen.getByRole("dialog", { name: "Thursday, October 22, 2026" });
  expect(
    within(modal).getByText("No events for this date"),
  ).toBeInTheDocument();
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("opens all loaded overflow events for the correct day", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Show all 4 events on Wednesday, October 21/,
    }),
  );
  const modal = screen.getByRole("dialog", {
    name: "Wednesday, October 21, 2026",
  });
  expect(within(modal).getAllByRole("listitem")).toHaveLength(4);
});
it("automatically follows both sources independently, preserving loaded entries until the month is complete", async () => {
  let release!: (value: ReturnType<typeof response>) => void;
  const fetcher = fetches();
  fetcher.mockImplementation(async (url: string) => {
    if (url.startsWith("/api/calendar/events?"))
      return response({
        events: [appointment],
        inspected: 1,
        nextCursor: url.includes("cursor=") ? null : "native-more",
      });
    if (url.includes("cursor=second"))
      return response({ ...page, entries: [entries[0], entries[0]] });
    if (url.includes("cursor=more"))
      return new Promise((resolve) => {
        release = resolve;
      });
    return response({ entries: [], scanned: 100, nextCursor: "more" });
  });
  render(<Calendar />);
  await waitFor(() => expect(release).toBeDefined());
  expect(screen.getByText("Finishing calendar loading…")).toBeInTheDocument();
  expect(
    screen.getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Load more/ }),
  ).not.toBeInTheDocument();
  await act(async () =>
    release(response({ entries: [], scanned: 100, nextCursor: "second" })),
  );
  await ready();
  fireEvent.click(dayButton());
  expect(
    within(screen.getByRole("dialog")).getByText("2 events"),
  ).toBeInTheDocument();
  expect(
    fetcher.mock.calls.filter(([url]) => url.includes("cursor=native-more")),
  ).toHaveLength(1);
});
it("retains successful pages after automatic continuation errors and retries the same cursor", async () => {
  const fetcher = fetches();
  let calls = 0;
  fetcher.mockImplementation(async (url: string) =>
    url.startsWith("/api/calendar/events?")
      ? response({ events: [], inspected: 0, nextCursor: null })
      : ++calls === 1
        ? response({ ...page, nextCursor: "more" })
        : calls === 2
          ? response({ error: "Temporary failure" }, false)
          : response(page),
  );
  render(<Calendar />);
  await screen.findByRole("button", { name: "Retry" });
  expect(
    screen.getByText(/Some calendar entries couldn’t be loaded/),
  ).toBeInTheDocument();
  fireEvent.click(dayButton());
  expect(
    within(screen.getByRole("dialog")).getByText("3 events so far"),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Coverage is incomplete/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await ready();
  expect(fetcher.mock.calls.at(-1)![0]).toContain("cursor=more");
});
it("revisits cached months immediately and commits filters without refetching on day selection", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Next month" }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(4));
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
  expect(
    screen.getByRole("table", { name: "October 2026" }),
  ).toBeInTheDocument();
  expect(fetcher).toHaveBeenCalledTimes(4);
  fireEvent.change(screen.getByLabelText("Record status"), {
    target: { value: "archived" },
  });
  await waitFor(() =>
    expect(
      fetcher.mock.calls.some(([url]) => url.includes("status=archived")),
    ).toBe(true),
  );
  fireEvent.change(screen.getByLabelText("Show"), {
    target: { value: "native" },
  });
  expect(location.search).toContain("source=native");
});
it("transitions Day → Event → Record → Event → Day with exactly one active dialog and preserved context", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  const opener = dayButton();
  opener.focus();
  fireEvent.click(opener);
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  );
  await screen.findByRole("complementary", { name: "Committee meeting" });
  fireEvent.click(
    await screen.findByRole("button", { name: "Open record Research paper" }),
  );
  const recordModal = await screen.findByRole("dialog", {
    name: "Research paper",
  });
  expect(within(recordModal).getByText("ACADEMIC RECORD")).toBeInTheDocument();
  expect(
    within(recordModal).getByRole("link", { name: "Open in Record Library" }),
  ).toHaveAttribute("href", `/library?record=${record.id}`);
  expect(
    recordModal.querySelector(".record-footer-actions")?.lastElementChild,
  ).toHaveTextContent("Open in Record Library");
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  fireEvent.click(within(recordModal).getByRole("button", { name: "Close" }));
  await screen.findByRole("complementary", { name: "Committee meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(
    screen.getByRole("dialog", { name: "Wednesday, October 21, 2026" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(opener).toHaveFocus();
});
it("supports direct record links and browser Back/Forward while keeping loaded month data", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(dayButton());
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: /Record Accomplishment.*Research paper/,
    }),
  );
  await screen.findByRole("dialog", { name: record.title });
  await act(async () => window.history.back());
  await screen.findByRole("dialog", { name: "Wednesday, October 21, 2026" });
  await act(async () => window.history.forward());
  await screen.findByRole("dialog", { name: record.title });
  expect(
    fetcher.mock.calls.filter(
      ([url]) =>
        url.startsWith("/api/calendar?") ||
        url.startsWith("/api/calendar/events?"),
    ),
  ).toHaveLength(2);
});
it("creates with the selected date, preserves failed drafts, guards unsaved changes, edits and confirms deletion", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(dayButton());
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Add Event",
    }),
  );
  expect(
    screen.getByLabelText(/^(?:Start date|Date) \(required\)$/),
  ).toHaveValue("2026-10-21");
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "New meeting" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(
    screen.getByRole("dialog", { name: "Save your changes?" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue("New meeting");
  fetcher.mockResolvedValueOnce(response({ error: "Save failed" }, false));
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent("Save failed");
  expect(screen.getByLabelText("Title (required)")).toHaveValue("New meeting");
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("complementary", { name: "New meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Edit Event" }));
  fireEvent.change(await screen.findByLabelText("Title (required)"), {
    target: { value: "Edited meeting" },
  });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("complementary", { name: "Edited meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  expect(
    screen.getByRole("dialog", { name: "Delete this event?" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Keep Event" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Delete Event",
    }),
  );
  await screen.findByRole("dialog", { name: "Wednesday, October 21, 2026" });
  expect(
    fetcher.mock.calls.some(([, options]) => options?.method === "DELETE"),
  ).toBe(true);
});
it("selects stable registered tag IDs and typed related records without creating another registry or relationship type", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Linked meeting" },
  });
  const tags = screen.getByRole("combobox", { name: "# Global tags" });
  fireEvent.focus(tags);
  fireEvent.change(tags, { target: { value: "Comm" } });
  fireEvent.click(await screen.findByRole("option", { name: /#\s*Committee/ }));
  fireEvent.click(screen.getByRole("button", { name: "Link a Record" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Select record Research paper" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Link Selected Record" }));
  await screen.findByRole("button", {
    name: "Remove reference Research paper",
  });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("complementary", { name: "Linked meeting" });
  const body = JSON.parse(
    fetcher.mock.calls.find(([url]) => url === "/api/calendar/events")![1]!
      .body as string,
  );
  expect(body.tags).toEqual(["T".repeat(20)]);
  expect(body.relatedRecords).toEqual([
    { type: "academicRecord", id: record.id },
  ]);
  expect(body.workspaceId).toBeNull();
});
it("guards native editor Back navigation and in-flight saves without losing the draft", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Keep draft" },
  });
  await act(async () => window.history.back());
  await screen.findByRole("dialog", { name: "Save your changes?" });
  await waitFor(() => expect(location.search).toContain("new=1"));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue("Keep draft");
  let release!: (value: ReturnType<typeof response>) => void;
  fetcher.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await waitFor(() => expect(release).toBeDefined());
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await act(async () => release(response({ id: appointment.id })));
  await screen.findByRole("complementary", { name: appointment.title });
});
it("keeps a newly saved appointment visible even when native range loading failed", async () => {
  const fetcher = fetches();
  fetcher
    .mockImplementationOnce(async () => response(page))
    .mockImplementationOnce(async () =>
      response({ error: "Appointments temporarily unavailable" }, false),
    );
  render(<Calendar />);
  await screen.findByText(/Some calendar entries couldn’t be loaded/);
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Durable appointment" },
  });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("complementary", { name: "Durable appointment" });
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(
    screen.getByRole("button", {
      name: /Calendar appointment.*Durable appointment/,
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Some calendar entries couldn’t be loaded/),
  ).toBeInTheDocument();
  appointment = { ...appointment, title: "Updated externally" };
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Refresh" })).toBeEnabled(),
  );
  fireEvent.click(dayButton());
  expect(
    await within(screen.getByRole("dialog")).findByRole("button", {
      name: /Calendar appointment.*Updated externally/,
    }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", {
      name: /Calendar appointment.*Durable appointment/,
    }),
  ).not.toBeInTheDocument();
});

it("stages new global tags without writes until the complete event is saved", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Staged event" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "# Global tags" }), {
    target: { value: "NewTag" },
  });
  fireEvent.click(
    await screen.findByRole("option", { name: "Create “NewTag”" }),
  );
  await screen.findByRole("button", { name: "Remove tag NewTag" });
  expect(
    fetcher.mock.calls.some(([, options]) => options?.method === "POST"),
  ).toBe(false);
  fetcher.mockImplementationOnce(async () =>
    response({ id: "N".repeat(20), name: "NewTag", status: "active" }),
  );
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("complementary", { name: "Staged event" });
  const creation = fetcher.mock.calls.find(([url]) => url === "/api/tags")!;
  expect(JSON.parse(creation[1]!.body as string)).toEqual({ name: "NewTag" });
  const save = fetcher.mock.calls.find(
    ([url]) => url === "/api/calendar/events",
  )!;
  expect(JSON.parse(save[1]!.body as string).tags).toEqual(["N".repeat(20)]);
});

it("saves exact 12-hour times and a searched worldwide timezone using the unchanged canonical contract", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Tokyo meeting" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "All-day event" }));
  const start = screen.getByRole("combobox", { name: "Start time" });
  fireEvent.change(start, { target: { value: "9:07 AM" } });
  fireEvent.keyDown(start, { key: "Enter" });
  const end = screen.getByRole("combobox", { name: "End time" });
  fireEvent.focus(end);
  fireEvent.change(end, { target: { value: "10:15" } });
  fireEvent.click(screen.getByRole("option", { name: "10:15 AM" }));
  const zone = screen.getByRole("combobox", { name: "Timezone" });
  fireEvent.change(zone, { target: { value: "Tokyo" } });
  fireEvent.keyDown(zone, { key: "ArrowDown" });
  fireEvent.keyDown(zone, { key: "Enter" });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("complementary", { name: "Tokyo meeting" });
  const body = JSON.parse(
    fetcher.mock.calls.find(([url]) => url === "/api/calendar/events")![1]!
      .body as string,
  );
  expect(body).toMatchObject({
    startTime: "09:07",
    endTime: "10:15",
    timeZone: "Asia/Tokyo",
    allDay: false,
  });
});

it("preserves an existing DST-sensitive event and exposes confirmed deletion in edit mode, retaining drafts on failure", async () => {
  const fields = calendarEventInputSchema.parse({
    title: appointment.title,
    startDate: "2026-11-01",
    allDay: false,
    startTime: "01:30",
    endTime: "02:30",
    timeZone: "America/New_York",
  });
  appointment = { ...appointment, ...fields, ...eventTemporal(fields) };
  window.history.replaceState({}, "", "/calendar?month=2026-11");
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  );
  await screen.findByRole("complementary", { name: "Committee meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Edit Event" }));
  await screen.findByRole("complementary", { name: "Edit Event" });
  expect(screen.getByRole("combobox", { name: "Start time" })).toHaveValue(
    "1:30 AM",
  );
  expect(
    (screen.getByRole("combobox", { name: "Timezone" }) as HTMLInputElement)
      .value,
  ).toContain("New York");
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("complementary", { name: "Committee meeting" });
  const savedFields = JSON.parse(
    fetcher.mock.calls.find(([, options]) => options?.method === "PUT")![1]!
      .body as string,
  );
  expect(savedFields).toMatchObject({
    startTime: "01:30",
    endTime: "02:30",
    timeZone: "America/New_York",
  });
  fireEvent.click(screen.getByRole("button", { name: "Edit Event" }));
  await screen.findByRole("complementary", { name: "Edit Event" });
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Event" }));
  expect(
    fetcher.mock.calls.some(([, options]) => options?.method === "DELETE"),
  ).toBe(false);
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Retain draft" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  fetcher.mockResolvedValueOnce(response({ error: "Deletion failed" }, false));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Delete Event",
    }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("Deletion failed");
  expect(screen.getByLabelText("Title (required)")).toHaveValue("Retain draft");
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Delete Event",
    }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
});

it("uses the shared decision for panel Escape and restores draft focus", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  const title = screen.getByLabelText("Title (required)");
  title.focus();
  fireEvent.change(title, { target: { value: "Unsaved title" } });
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(title).toHaveValue("Unsaved title");
  expect(title).toHaveFocus();
  await act(async () => window.history.back());
  await screen.findByRole("dialog", { name: "Save your changes?" });
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  await waitFor(() =>
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument(),
  );
  await act(async () => window.history.forward());
  await screen.findByRole("complementary", { name: "New Event" });
});

it("deduplicates linked records and removes references without mutating their records", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.click(screen.getByRole("button", { name: "Link a Record" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Select record Research paper" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Link Selected Record" }));
  await screen.findByRole("button", {
    name: "Remove reference Research paper",
  });
  fireEvent.click(screen.getByRole("button", { name: "Link a Record" }));
  expect(
    await screen.findByRole("button", {
      name: "Already linked record Research paper",
    }),
  ).toBeDisabled();
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }),
  );
  expect(
    screen.getAllByRole("button", { name: "Remove reference Research paper" }),
  ).toHaveLength(1);
  fireEvent.click(
    screen.getByRole("button", { name: "Remove reference Research paper" }),
  );
  expect(
    screen.queryByRole("button", { name: "Remove reference Research paper" }),
  ).not.toBeInTheDocument();
  expect(
    fetcher.mock.calls.some(
      ([url, options]) =>
        url.startsWith("/api/academic-records/") &&
        !!options?.method &&
        options.method !== "GET",
    ),
  ).toBe(false);
});

it("retains all-day end dates through timed toggles and reports invalid ranges inline", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  const end = screen.getByLabelText("End date (optional)");
  fireEvent.change(end, { target: { value: "2026-10-23" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "All-day event" }));
  expect(end).toHaveValue("2026-10-23");
  fireEvent.click(screen.getByRole("checkbox", { name: "All-day event" }));
  expect(end).toHaveValue("2026-10-23");
  fireEvent.change(end, { target: { value: "2026-10-01" } });
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Date validation" },
  });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "End date must be on or after start date.",
  );
});

it("switches one modal surface to the picker and back without saving or losing the draft, preserving cancel and Escape focus", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Preserved event draft" },
  });
  const opener = screen.getByRole("button", { name: "Link a Record" });
  opener.focus();
  fireEvent.click(opener);
  expect(
    screen.getByRole("dialog", { name: "Choose a record" }),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  fireEvent.click(
    await screen.findByRole("button", { name: "Select record Research paper" }),
  );
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }),
  );
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "Preserved event draft",
  );
  expect(opener).toHaveFocus();
  expect(
    screen.queryByRole("button", { name: "Remove reference Research paper" }),
  ).not.toBeInTheDocument();
  fireEvent.click(opener);
  await screen.findByRole("button", { name: "Select record Research paper" });
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { cancelable: true }),
  );
  expect(
    screen.getByRole("complementary", { name: "New Event" }),
  ).toBeInTheDocument();
  expect(opener).toHaveFocus();
  expect(
    fetcher.mock.calls.some(
      ([url, options]) =>
        url === "/api/calendar/events" && options?.method === "POST",
    ),
  ).toBe(false);
  fireEvent.click(opener);
  fireEvent.click(
    await screen.findByRole("button", { name: "Select record Research paper" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Link Selected Record" }));
  await screen.findByRole("button", {
    name: "Remove reference Research paper",
  });
  expect(opener).toHaveFocus();
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "Preserved event draft",
  );
});

it("shows authorized detail metadata, archived tags/records and unavailable references without fabricated subtitles or empty fields", async () => {
  appointment = {
    ...appointment,
    description: "Agenda\nSecond line",
    location: "Main Room",
    workspaceId: "W".repeat(20),
    workspace: { id: "W".repeat(20), name: "Tenure", status: "active" },
    tags: ["T".repeat(20)],
    resolvedTags: [{ id: "T".repeat(20), name: "Council", status: "archived" }],
    relatedRecords: [
      { type: "academicRecord", id: record.id },
      { type: "academicRecord", id: "M".repeat(20) },
    ],
    resolvedRecords: [
      {
        ...appointment.resolvedRecords![0],
        availability: "available",
        status: "archived",
        category: "publication",
        href: referenceHref({ type: "academicRecord", id: record.id }),
      },
    ],
  };
  fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  );
  const dialog = await screen.findByRole("complementary", {
    name: "Committee meeting",
  });
  expect(within(dialog).getByText("Main Room")).toBeInTheDocument();
  expect(within(dialog).getByText("Tenure")).toBeInTheDocument();
  expect(within(dialog).getByText("#Council (archived)")).toBeInTheDocument();
  expect(
    within(dialog).getByText("Unavailable academic record"),
  ).toBeInTheDocument();
  expect(
    within(dialog).getByRole("button", { name: "Open record Research paper" }),
  ).toHaveTextContent("Archived");
  expect(
    within(
      within(dialog).getByRole("button", {
        name: "Open record Research paper",
      }),
    ).getByText("Publications"),
  ).toBeInTheDocument();
  expect(within(dialog).getByText(/Agenda/).textContent).toBe(
    "Agenda\nSecond line",
  );
  expect(within(dialog).queryByText("Event details")).not.toBeInTheDocument();
  expect(
    within(dialog).getByRole("button", { name: "Delete Event" }),
  ).toBeInTheDocument();
  expect(
    within(dialog).getByRole("button", { name: "Edit Event" }),
  ).toBeInTheDocument();
  expect(
    within(dialog).getByRole("button", { name: "Close" }),
  ).toBeInTheDocument();
});

it("dismisses an untouched editor's picker when browser Back returns to Event Details", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  );
  await screen.findByRole("complementary", { name: "Committee meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Edit Event" }));
  fireEvent.click(await screen.findByRole("button", { name: "Link a Record" }));
  await screen.findByRole("dialog", { name: "Choose a record" });
  await act(async () => window.history.back());
  await screen.findByRole("complementary", { name: "Committee meeting" });
  expect(
    screen.queryByRole("heading", { name: "Choose a record" }),
  ).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("omits a category badge when an older authorized reference summary has no category", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  );
  const row = await screen.findByRole("button", {
    name: "Open record Research paper",
  });
  expect(within(row).getByText("Active")).toBeInTheDocument();
  expect(within(row).queryByText("Research")).not.toBeInTheDocument();
  expect(row.querySelector(".record-category")).toBeNull();
});

it("saves before a pending month change exactly once, retaining the original destination through a failed write", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Pending navigation" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Next month" }));
  let dialog = screen.getByRole("dialog", { name: "Save your changes?" });
  fetcher.mockResolvedValueOnce(
    response({ error: "Temporary save failure" }, false),
  );
  fireEvent.click(within(dialog).getByRole("button", { name: "Save & Exit" }));
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Temporary save failure",
  );
  expect(location.search).toContain("new=1");
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "Pending navigation",
  );
  let release!: (value: ReturnType<typeof response>) => void;
  fetcher.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  dialog = screen.getByRole("dialog", { name: "Save your changes?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save & Exit" }));
  await waitFor(() => expect(release).toBeDefined());
  expect(
    within(dialog).getByRole("button", { name: "Saving…" }),
  ).toBeDisabled();
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  expect(
    fetcher.mock.calls.filter(([url]) => url === "/api/calendar/events"),
  ).toHaveLength(2);
  await act(async () => release(response({ id: appointment.id })));
  await screen.findByRole("heading", { name: "November 2026" });
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  expect(location.search).not.toContain("new=1");
});

it("validates Save & Exit, retains the draft on failure and closes only after a confirmed save", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Enter an event title.",
  );
  expect(
    fetcher.mock.calls.some(([, options]) => options?.method === "POST"),
  ).toBe(false);
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Save then close" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  await waitFor(() =>
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument(),
  );
  expect(location.search).not.toContain("event=");
  expect(location.search).not.toContain("new=");
});

it("returns from nested record preview using browser Back without abandoning a dirty event draft", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  );
  await screen.findByRole("complementary", { name: "Committee meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Edit Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Keep nested draft" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Research paper" }));
  await screen.findByRole("dialog", { name: "Research paper" });
  await act(async () => window.history.back());
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(screen.getByLabelText("Title (required)")).toHaveValue(
    "Keep nested draft",
  );
  expect(
    screen.getByRole("complementary", { name: "Edit Event" }),
  ).toBeInTheDocument();
});

it("reuses confirmed staged tags when an event write fails and retries without writing draft IDs", async () => {
  const fetcher = fetches();
  const original = fetcher.getMockImplementation()!;
  let fail = true;
  fetcher.mockImplementation(async (url, options) => {
    if (url === "/api/tags" && options?.method === "POST")
      return response({ id: "N".repeat(20) });
    if (url === "/api/calendar/events" && fail) {
      fail = false;
      return response({ error: "Event write failed" }, false);
    }
    return original(url, options);
  });
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Retry tags" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: "# Global tags" }), {
    target: { value: "New retry tag" },
  });
  fireEvent.click(
    await screen.findByRole("option", { name: "Create “New retry tag”" }),
  );
  await screen.findByRole("button", { name: "Remove tag New retry tag" });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByText("Event write failed");
  expect(screen.getByText(/Some tags may already exist/)).toBeInTheDocument();
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("complementary", { name: "Retry tags" });
  expect(
    fetcher.mock.calls.filter(
      ([url, options]) => url === "/api/tags" && options?.method === "POST",
    ),
  ).toHaveLength(1);
  for (const [url, options] of fetcher.mock.calls)
    if (url === "/api/calendar/events")
      expect(JSON.parse(options!.body as string).tags).toEqual([
        "N".repeat(20),
      ]);
});

it("closes event details with Escape and keeps the month context", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  );
  await screen.findByRole("complementary", { name: "Committee meeting" });
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  expect(
    screen.getByRole("table", { name: "October 2026" }),
  ).toBeInTheDocument();
});

it("blocks save and dismissal while a confirmed editor deletion is in flight", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  );
  await screen.findByRole("complementary", { name: "Committee meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Edit Event" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  let release!: (value: ReturnType<typeof response>) => void;
  fetcher.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Delete Event",
    }),
  );
  await waitFor(() => expect(release).toBeDefined());
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Close working panel" }),
  ).toBeDisabled();
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  fireEvent.keyDown(window, { key: "Escape" });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(
    fetcher.mock.calls.some(([, options]) => options?.method === "PUT"),
  ).toBe(false);
  await act(async () => release(response({ deleted: true })));
  await waitFor(() =>
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument(),
  );
});

it("retains native unload protection during deletion from read-only Event Details", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(
    screen.getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  );
  await screen.findByRole("complementary", { name: "Committee meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  let release!: (value: ReturnType<typeof response>) => void;
  fetcher.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        release = resolve;
      }),
  );
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Delete Event",
    }),
  );
  await waitFor(() => expect(release).toBeDefined());
  const unload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  await act(async () => release(response({ deleted: true })));
  const done = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(done);
  expect(done.defaultPrevented).toBe(false);
});

it("preserves keyboard date navigation, Today and selected-event highlighting", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  const today = dayButton();
  today.focus();
  fireEvent.keyDown(today, { key: "ArrowRight" });
  expect(
    document.querySelector('[data-calendar-date="2026-10-22"]'),
  ).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Today" }));
  expect(
    screen.getByRole("dialog", { name: "Wednesday, October 21, 2026" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  const event = screen.getByRole("button", {
    name: /Calendar appointment.*Committee meeting/,
  });
  fireEvent.click(event);
  await screen.findByRole("complementary", { name: "Committee meeting" });
  expect(event).toHaveAttribute("aria-pressed", "true");
  fireEvent.keyDown(window, { key: "Escape" });
  expect(event).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(screen.getByRole("button", { name: "Next month" }));
  fireEvent.click(screen.getByRole("button", { name: "Today" }));
  await screen.findByRole("heading", { name: "October 2026" });
});

it("joins real multi-day native events, excludes midnight end dates and opens the original event panel", async () => {
  const fields = calendarEventInputSchema.parse({
    title: "Testing",
    startDate: "2026-10-08",
    endDate: "2026-10-10",
    allDay: false,
    startTime: "09:00",
    endTime: "00:00",
    timeZone: "America/New_York",
  });
  appointment = { ...appointment, ...fields, ...eventTemporal(fields) };
  fetches();
  render(<Calendar />);
  await ready();
  const bars = screen.getAllByRole("button", {
    name: /Calendar appointment.*Testing;/,
  });
  expect(bars).toHaveLength(1);
  expect(bars[0]).toHaveStyle({ gridColumn: "5 / 7", gridRow: "1" });
  expect(bars[0]).toHaveAccessibleName(
    /October 8, 2026 through Friday, October 9, 2026/,
  );
  expect(
    screen.getByRole("button", { name: /Saturday, October 10, 2026;/ }),
  ).toHaveAccessibleName(/0 loaded events/);
  fireEvent.click(bars[0]);
  await screen.findByRole("complementary", { name: "Testing" });
  expect(location.search).toContain(`event=${appointment.id}`);
});

it("distinguishes both adjacent-month edges and keeps their date controls interactive", async () => {
  window.history.replaceState({}, "", "/calendar?month=2026-12");
  fetches();
  render(<Calendar />);
  await ready();
  const before = screen.getByRole("button", {
    name: /Sunday, November 29, 2026;/,
  });
  const after = screen.getByRole("button", {
    name: /Friday, January 1, 2027;/,
  });
  expect(before.closest("td")).toHaveClass("calendar-outside");
  expect(after.closest("td")).toHaveClass("calendar-outside");
  fireEvent.click(after);
  expect(
    screen.getByRole("dialog", { name: "Friday, January 1, 2027" }),
  ).toBeInTheDocument();
});
