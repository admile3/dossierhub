// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import {
  academicRecordInputSchema,
  type AcademicRecord,
} from "@/schemas/record";
import { projectRecordDates } from "@/features/calendar/dates";
const state = vi.hoisted(() => ({
  parameters: "month=2026-10&day=2026-10-21",
  push: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(state.parameters),
  useRouter: () => ({ push: state.push }),
}));
import { Calendar } from "@/features/calendar/calendar";
const record: AcademicRecord = {
  ...academicRecordInputSchema.parse({
    title: "Research paper",
    category: "research",
    accomplishmentDate: "2026-10-21",
    startDate: "2026-10-21",
    endDate: "2026-10-22",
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
function fetches() {
  const fetcher = vi.fn(async (url: string) =>
    response(
      url.startsWith("/api/calendar?")
        ? page
        : url.endsWith("/attachments")
          ? { attachments: [], nextCursor: null }
          : record,
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}
beforeEach(() => {
  state.parameters = "month=2026-10&day=2026-10-21";
  state.push.mockReset();
  window.history.replaceState({}, "", `/calendar?${state.parameters}`);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("renders an aligned month with compact selected-day source context and honest completed coverage", async () => {
  fetches();
  render(<Calendar />);
  expect(
    await screen.findByRole("table", { name: "October 2026" }),
  ).toBeInTheDocument();
  expect(
    await screen.findByText(/All matching records have been checked/),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("columnheader")).toHaveLength(7);
  expect(screen.getAllByRole("cell")).toHaveLength(35);
  const agenda = screen.getByRole("region", {
    name: "Wednesday, October 21, 2026",
  });
  expect(
    within(agenda).getAllByRole("button", { name: "Research paper" }),
  ).toHaveLength(2);
  expect(within(agenda).getByText("Record accomplishment")).toBeInTheDocument();
  expect(within(agenda).getByText("Record start")).toBeInTheDocument();
  expect(within(agenda).getAllByText("Active")).toHaveLength(2);
});
it("navigates months and applies category/status/date-type filters through committed URLs", async () => {
  fetches();
  const view = render(<Calendar />);
  fireEvent.click(await screen.findByRole("button", { name: "Next month" }));
  expect(state.push).toHaveBeenLastCalledWith("/calendar?month=2026-11");
  fireEvent.click(screen.getByRole("button", { name: "Previous month" }));
  expect(state.push).toHaveBeenLastCalledWith("/calendar?month=2026-09");
  fireEvent.change(screen.getByLabelText("Category"), {
    target: { value: "teaching" },
  });
  expect(state.push).toHaveBeenLastCalledWith(
    "/calendar?month=2026-10&category=teaching",
  );
  fireEvent.change(screen.getByLabelText("Record status"), {
    target: { value: "archived" },
  });
  expect(state.push).toHaveBeenLastCalledWith(
    "/calendar?month=2026-10&status=archived",
  );
  fireEvent.change(screen.getByLabelText("Date type"), {
    target: { value: "endDate" },
  });
  expect(state.push).toHaveBeenLastCalledWith(
    "/calendar?month=2026-10&dateType=endDate",
  );
  state.parameters = "month=2026-11&status=archived&dateType=endDate";
  view.rerender(<Calendar />);
  expect(
    await screen.findByRole("table", { name: "November 2026" }),
  ).toBeInTheDocument();
  expect(screen.getByLabelText("Record status")).toHaveValue("archived");
});
it("supports keyboard day navigation and an empty selected-day agenda without reloading dates", async () => {
  const fetcher = fetches();
  const view = render(<Calendar />);
  const current = await screen.findByRole("button", {
    name: /Wednesday, October 21, 2026;/,
  });
  fireEvent.keyDown(current, { key: "ArrowRight" });
  expect(
    screen.getByRole("button", { name: /Thursday, October 22, 2026;/ }),
  ).toHaveFocus();
  fireEvent.click(
    screen.getByRole("button", { name: /Friday, October 23, 2026;/ }),
  );
  state.parameters = window.location.search.slice(1);
  view.rerender(<Calendar />);
  expect(
    await screen.findByText("No record dates on this day."),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("region", { name: "Friday, October 23, 2026" }),
  ).toBeInTheDocument();
  expect(
    fetcher.mock.calls.filter(([url]) => url.startsWith("/api/calendar?")),
  ).toHaveLength(1);
});
it("keeps sparse coverage incomplete until continuation succeeds and preserves dates after recoverable errors", async () => {
  const fetcher = fetches();
  fetcher
    .mockResolvedValueOnce(
      response({ ...page, entries: [], scanned: 200, nextCursor: "more" }),
    )
    .mockResolvedValueOnce(response({ error: "Retry later" }, false))
    .mockResolvedValueOnce(response(page));
  render(<Calendar />);
  expect(
    await screen.findByText(/This month is not complete/),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/No loaded entries for this day/),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Load more dates" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Retry later");
  fireEvent.click(screen.getByRole("button", { name: "Retry loading dates" }));
  await screen.findByText(/All matching records have been checked/);
  expect(fetcher.mock.calls[2][0]).toContain("cursor=more");
});
it("reuses the guarded record modal, retains loaded calendar state on close and supports direct preview history", async () => {
  const fetcher = fetches();
  const view = render(<Calendar />);
  const opener = await screen.findByRole("button", {
    name: "View Research paper, Record accomplishment",
  });
  opener.focus();
  fireEvent.click(opener);
  let dialog = await screen.findByRole("dialog", { name: "Research paper" });
  expect(
    within(dialog).getByRole("link", { name: "Open in Record Library" }),
  ).toHaveAttribute("href", `/library?record=${record.id}`);
  expect(location.pathname).toBe("/calendar");
  expect(new URLSearchParams(location.search).get("day")).toBe("2026-10-21");
  fireEvent.click(within(dialog).getByRole("button", { name: "Edit record" }));
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "Unsaved" },
  });
  vi.spyOn(window, "confirm").mockReturnValue(false);
  fireEvent.click(screen.getByRole("button", { name: "Close editor" }));
  expect(screen.getByLabelText("Title (required)")).toHaveValue("Unsaved");
  vi.mocked(window.confirm).mockReturnValue(true);
  fireEvent.click(screen.getByRole("button", { name: "Close editor" }));
  expect(opener).toHaveFocus();
  expect(location.search).toBe("?month=2026-10&day=2026-10-21");
  await act(async () => {
    state.parameters += `&record=${record.id}`;
    window.history.replaceState(
      { dossierhubLibraryIndex: 1 },
      "",
      `/calendar?${state.parameters}`,
    );
    window.dispatchEvent(
      new PopStateEvent("popstate", { state: window.history.state }),
    );
  });
  view.rerender(<Calendar />);
  dialog = await screen.findByRole("dialog", { name: "Research paper" });
  expect(dialog).toBeInTheDocument();
  await act(async () => {
    state.parameters = "month=2026-10&day=2026-10-21";
    window.history.replaceState(
      { dossierhubLibraryIndex: 0 },
      "",
      `/calendar?${state.parameters}`,
    );
    window.dispatchEvent(
      new PopStateEvent("popstate", { state: window.history.state }),
    );
  });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(
    fetcher.mock.calls.filter(([url]) => url.startsWith("/api/calendar?")),
  ).toHaveLength(1);
});
it("loads direct preview URLs through the protected record API without sending modal parameters to calendar retrieval", async () => {
  state.parameters += `&record=${record.id}`;
  window.history.replaceState({}, "", `/calendar?${state.parameters}`);
  const fetcher = fetches();
  render(<Calendar />);
  await screen.findByRole("dialog", { name: "Research paper" });
  const api = fetcher.mock.calls.find(([url]) =>
    url.startsWith("/api/calendar?"),
  )![0];
  expect(api).not.toContain("record=");
  expect(api).not.toContain("day=");
});
it("keeps unavailable preview targets safe and reports retrieval failures without claiming an empty complete month", async () => {
  state.parameters += `&record=${record.id}`;
  window.history.replaceState({}, "", `/calendar?${state.parameters}`);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      response(
        {
          error: url.startsWith("/api/calendar?")
            ? "Dates unavailable"
            : "Record unavailable",
        },
        false,
      ),
    ),
  );
  render(<Calendar />);
  await screen.findByText("Dates unavailable");
  await screen.findByText("Record unavailable");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(
    screen.queryByText(/All matching records have been checked/),
  ).not.toBeInTheDocument();
});
it("rejects invalid page scope and continuation URLs instead of displaying a misleading partial month", async () => {
  state.parameters = "month=2026-13";
  const fetcher = fetches();
  const view = render(<Calendar />);
  await screen.findByRole("alert");
  expect(fetcher).not.toHaveBeenCalled();
  state.parameters = "month=2026-10&cursor=partial";
  view.rerender(<Calendar />);
  await screen.findByRole("alert");
  expect(fetcher).not.toHaveBeenCalled();
});
it("refreshes edited source dates without losing the selected day or carrying a continuation", async () => {
  const fetcher = fetches();
  render(<Calendar />);
  await screen.findByText(/All matching records have been checked/);
  fetcher.mockResolvedValueOnce(
    response({
      ...page,
      entries: [{ ...entries[0], title: "Updated source title" }],
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Refresh dates" }));
  const agenda = screen.getByRole("region", {
    name: "Wednesday, October 21, 2026",
  });
  expect(
    await within(agenda).findByRole("button", { name: "Updated source title" }),
  ).toBeInTheDocument();
  expect(location.search).toContain("day=2026-10-21");
  expect(fetcher.mock.calls.at(-1)![0]).not.toContain("cursor=");
});
