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
  await screen.findByText("All matching academic records checked.");
  await screen.findByText("All matching appointments loaded.");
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
  expect(
    within(modal).getByText("4 currently loaded events"),
  ).toBeInTheDocument();
  expect(push.mock.calls.at(-1)![0]).not.toHaveProperty("__NA");
  fireEvent(modal, new Event("cancel", { cancelable: true }));
  fireEvent.click(
    screen.getByRole("button", { name: /Thursday, October 22, 2026;/ }),
  );
  modal = screen.getByRole("dialog", { name: "Thursday, October 22, 2026" });
  expect(
    within(modal).getByText("No events are currently loaded for this date."),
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
it("continues records with immediate disabled feedback, honest no-new-date progress, deduplication and independent native events", async () => {
  let release!: (value: ReturnType<typeof response>) => void;
  const fetcher = fetches();
  fetcher.mockImplementation(async (url: string) => {
    if (url.startsWith("/api/calendar/events?"))
      return response({
        events: [appointment],
        inspected: 1,
        nextCursor: null,
      });
    if (url.includes("cursor=second"))
      return response({ ...page, entries: [entries[0], entries[0]] });
    if (url.includes("cursor=more"))
      return new Promise((resolve) => {
        release = resolve;
      });
    return response({ entries: [], scanned: 200, nextCursor: "more" });
  });
  render(<Calendar />);
  await screen.findByText("All matching appointments loaded.");
  expect(
    screen.getByRole("button", {
      name: /Calendar appointment.*Committee meeting/,
    }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Load more records" }));
  expect(
    screen.getByRole("button", { name: "Checking records…" }),
  ).toBeDisabled();
  await act(async () =>
    release(response({ entries: [], scanned: 200, nextCursor: "second" })),
  );
  expect(screen.getByText(/no additional dates found/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Load more records" }));
  await screen.findByText(/All matching academic records checked/);
  fireEvent.click(dayButton());
  expect(
    within(screen.getByRole("dialog")).getByText("2 currently loaded events"),
  ).toBeInTheDocument();
});
it("retains successful pages after continuation errors and retries the same cursor", async () => {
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
  await screen.findByRole("button", { name: "Load more records" });
  fireEvent.click(screen.getByRole("button", { name: "Load more records" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Temporary failure",
  );
  fireEvent.click(screen.getByRole("button", { name: "Retry records" }));
  await screen.findByText(/All matching academic records checked/);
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
    await screen.findByRole("button", { name: "@Research paper" }),
  );
  await screen.findByRole("dialog", { name: "Research paper" });
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Close record" }));
  await screen.findByRole("dialog", { name: "Committee meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Close event" }));
  expect(
    screen.getByRole("dialog", { name: "Wednesday, October 21, 2026" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close day" }));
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
  expect(screen.getByLabelText("Start date (required)")).toHaveValue(
    "2026-10-21",
  );
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "New meeting" },
  });
  vi.spyOn(window, "confirm").mockReturnValue(false);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue("New meeting");
  fetcher.mockResolvedValueOnce(response({ error: "Save failed" }, false));
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent("Save failed");
  expect(screen.getByLabelText("Title (required)")).toHaveValue("New meeting");
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("dialog", { name: "New meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Edit event" }));
  fireEvent.change(await screen.findByLabelText("Title (required)"), {
    target: { value: "Edited meeting" },
  });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("dialog", { name: "Edited meeting" });
  fireEvent.click(screen.getByRole("button", { name: "Delete event" }));
  expect(
    screen.getByRole("dialog", { name: "Edited meeting" }),
  ).toBeInTheDocument();
  vi.mocked(window.confirm).mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Delete event" }));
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
  fireEvent.click(await screen.findByRole("option", { name: "Committee" }));
  fireEvent.click(
    screen.getByRole("button", { name: "@ Link academic records" }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Select record Research paper" }),
  );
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
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
  await act(async () => window.history.back());
  await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(location.search).toContain("new=1"));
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
  await screen.findByText("Appointments temporarily unavailable");
  fireEvent.click(screen.getByRole("button", { name: "Add Event" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Durable appointment" },
  });
  fireEvent.submit(document.getElementById("calendar-event-form")!);
  await screen.findByRole("dialog", { name: "Durable appointment" });
  fireEvent.click(screen.getByRole("button", { name: "Close event" }));
  expect(
    screen.getByRole("button", {
      name: /Calendar appointment.*Durable appointment/,
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Appointment coverage incomplete."),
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
