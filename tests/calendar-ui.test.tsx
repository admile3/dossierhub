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
  await screen.findByRole("dialog", { name: "Committee meeting" });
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
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  await screen.findByRole("dialog", { name: "Committee meeting" });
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
      name: /Record accomplishment.*Research paper/,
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
    screen.getByRole("dialog", { name: "Discard changes?" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue("New meeting");
  fetcher.mockResolvedValueOnce(response({ error: "Save failed" }, false));
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent("Save failed");
  expect(screen.getByLabelText("Title (required)")).toHaveValue("New meeting");
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("dialog", { name: "New meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Edit Event" }));
  fireEvent.change(await screen.findByLabelText("Title (required)"), {
    target: { value: "Edited meeting" },
  });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("dialog", { name: "Edited meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  expect(
    screen.getByRole("dialog", { name: "Delete this event?" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Keep Event" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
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
  fireEvent.click(screen.getByText("Organization"));
  const tags = screen.getByRole("combobox", { name: "# Global tags" });
  fireEvent.focus(tags);
  fireEvent.change(tags, { target: { value: "Comm" } });
  fireEvent.click(await screen.findByRole("option", { name: /#\s*Committee/ }));
  fireEvent.click(screen.getByText("Related Records"));
  fireEvent.click(screen.getByRole("button", { name: "Link a Record" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Select record Research paper" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Link Selected Record" }));
  await screen.findByRole("button", {
    name: "Remove reference Research paper",
  });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("dialog", { name: "Linked meeting" });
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
  await screen.findByRole("dialog", { name: "Discard changes?" });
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
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(
    screen.getByText(/Please wait for the current event operation/),
  ).toBeInTheDocument();
  await act(async () => release(response({ id: appointment.id })));
  await screen.findByRole("dialog", { name: appointment.title });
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
  await screen.findByRole("dialog", { name: "Durable appointment" });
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

it("keeps optional sections compact, preserves collapsed selections and creates global tags explicitly", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  expect(screen.getByRole("dialog", { name: "New Event" })).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Delete Event" }),
  ).not.toBeInTheDocument();
  const organization = screen.getByText("Organization").closest("details")!;
  expect(organization.open).toBe(false);
  fireEvent.click(screen.getByText("Organization"));
  const input = screen.getByRole("combobox", { name: "# Global tags" });
  fireEvent.change(input, { target: { value: "#NewTag" } });
  const create = await screen.findByRole("button", {
    name: "Create “#NewTag”",
  });
  expect(
    fetcher.mock.calls.some(([, options]) => options?.method === "POST"),
  ).toBe(false);
  fetcher.mockResolvedValueOnce(
    response({ id: "N".repeat(20), name: "NewTag", status: "active" }),
  );
  fireEvent.click(create);
  await screen.findByRole("button", { name: "Remove tag NewTag" });
  fireEvent.click(screen.getByText("Organization"));
  expect(organization.open).toBe(false);
  fireEvent.click(screen.getByText("Organization"));
  expect(
    screen.getByRole("button", { name: "Remove tag NewTag" }),
  ).toBeInTheDocument();
  const creation = fetcher.mock.calls.find(([url]) => url === "/api/tags")!;
  expect(JSON.parse(creation[1]!.body as string)).toEqual({ name: "NewTag" });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(
    fetcher.mock.calls.some(
      ([url, options]) => url === "/api/tags" && options?.method === "DELETE",
    ),
  ).toBe(false);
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
  await screen.findByRole("dialog", { name: "Tokyo meeting" });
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
  await screen.findByRole("dialog", { name: "Committee meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Edit Event" }));
  await screen.findByRole("dialog", { name: "Edit Event" });
  expect(screen.getByRole("combobox", { name: "Start time" })).toHaveValue(
    "1:30 AM",
  );
  expect(
    (screen.getByRole("combobox", { name: "Timezone" }) as HTMLInputElement)
      .value,
  ).toContain("New York");
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("dialog", { name: "Committee meeting" });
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
  await screen.findByRole("dialog", { name: "Edit Event" });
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
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Deletion failed");
  expect(screen.getByLabelText("Title (required)")).toHaveValue("Retain draft");
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete Event" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
});

it("uses one confirmation for Escape, backdrop and Cancel, restoring editor focus and supporting confirmed Back/Forward", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  const title = screen.getByLabelText("Title (required)");
  title.focus();
  fireEvent.change(title, { target: { value: "Unsaved title" } });
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { bubbles: false, cancelable: true }),
  );
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { bubbles: false, cancelable: true }),
  );
  expect(title).toHaveFocus();
  fireEvent.click(screen.getByRole("dialog"), { clientX: -10, clientY: -10 });
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(title).toHaveValue("Unsaved title");
  await act(async () => window.history.back());
  await screen.findByRole("dialog", { name: "Discard changes?" });
  await waitFor(() => expect(location.search).toContain("new=1"));
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  await act(async () => window.history.forward());
  await screen.findByRole("dialog", { name: "New Event" });
});

it("deduplicates linked records and removes references without mutating their records", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.click(screen.getByText("Related Records"));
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
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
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

it("keeps optional all-day end dates through timed toggles and reveals invalid collapsed ranges", async () => {
  fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.click(screen.getByText("End date (optional)"));
  fireEvent.change(screen.getByLabelText("Last day (inclusive, optional)"), {
    target: { value: "2026-10-23" },
  });
  fireEvent.click(screen.getByRole("checkbox", { name: "All-day event" }));
  expect(screen.getByLabelText("End date (optional)")).toHaveValue(
    "2026-10-23",
  );
  fireEvent.click(screen.getByRole("checkbox", { name: "All-day event" }));
  expect(screen.getByLabelText("Last day (inclusive, optional)")).toHaveValue(
    "2026-10-23",
  );
  const currentRange = screen
    .getByLabelText("Last day (inclusive, optional)")
    .closest("details")!;
  fireEvent.change(screen.getByLabelText("Last day (inclusive, optional)"), {
    target: { value: "2026-10-01" },
  });
  currentRange.open = false;
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Date validation" },
  });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(currentRange.open).toBe(true);
});

it("switches one modal surface to the picker and back without saving or losing the draft, preserving cancel and Escape focus", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await ready();
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Preserved event draft" },
  });
  fireEvent.click(screen.getByText("Related Records"));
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
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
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
  expect(screen.getByRole("dialog", { name: "New Event" })).toBeInTheDocument();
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
  const dialog = await screen.findByRole("dialog", {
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
  await screen.findByRole("dialog", { name: "Committee meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Edit Event" }));
  fireEvent.click(await screen.findByRole("button", { name: "Link a Record" }));
  await screen.findByRole("dialog", { name: "Choose a record" });
  await act(async () => window.history.back());
  await screen.findByRole("dialog", { name: "Committee meeting" });
  expect(
    screen.queryByRole("heading", { name: "Choose a record" }),
  ).not.toBeInTheDocument();
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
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
