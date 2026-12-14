// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { ReferencePicker } from "@/features/references/reference-picker";
import {
  academicRecordInputSchema,
  type AcademicRecord,
} from "@/schemas/record";
const makeRecord = (
  letter: string,
  title = letter,
  status: "active" | "archived" = "active",
): AcademicRecord => ({
  ...academicRecordInputSchema.parse({
    title,
    category: "research",
    accomplishmentDate: "2026-10-21",
  }),
  id: letter.repeat(20),
  ownerUid: "owner",
  schemaVersion: 1,
  status,
  createdAt: "2026-10-21T12:00:00Z",
  updatedAt: "2026-10-21T12:00:00Z",
});
const first = makeRecord(
    "A",
    "A very long academic record title that should wrap naturally while its selection action stays aligned",
  ),
  second = makeRecord("B", "Second record"),
  third = makeRecord("C", "Archived record", "archived");
const response = (data: unknown, ok = true) => ({ ok, json: async () => data });
function setup(linkedIds: string[] = []) {
  const confirm = vi.fn(),
    cancel = vi.fn();
  const fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (url === "/api/references/resolve") {
      const { id } = JSON.parse(options!.body as string),
        record = [first, second, third].find((item) => item.id === id)!;
      return response({
        availability: "available",
        ref: { type: "academicRecord", id },
        type: "academicRecord",
        title: record.title,
        status: record.status,
        href: `/library?record=${id}`,
      });
    }
    if (url.includes("cursor=more"))
      return response({ records: [second], nextCursor: null });
    if (url.includes("status=archived"))
      return response({ records: [third], nextCursor: null });
    if (url.includes("keyword=empty"))
      return response({ records: [], nextCursor: null });
    return response({ records: [first], nextCursor: "more" });
  });
  vi.stubGlobal("fetch", fetcher);
  render(
    <ReferencePicker
      allowDocuments={false}
      multi={{ linkedIds, onConfirm: confirm }}
      onCancel={cancel}
    />,
  );
  return { confirm, cancel, fetcher };
}
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
});
it("keeps multi-select provisional across pagination, searches and status changes, then resolves typed IDs once", async () => {
  const { confirm, fetcher } = setup();
  expect(
    screen.getByRole("button", { name: "Link Selected Records" }),
  ).toBeDisabled();
  fireEvent.click(
    await screen.findByRole("button", { name: `Select record ${first.title}` }),
  );
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "More records" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Select record Second record" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: `Deselect record ${first.title}` }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: `Select record ${first.title}` }),
  );
  fireEvent.change(screen.getByLabelText("Search records"), {
    target: { value: "empty" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  await screen.findByText(/No records found/);
  expect(screen.getByText(/2 selected/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search records"), {
    target: { value: "" },
  });
  fireEvent.change(screen.getByLabelText("Status"), {
    target: { value: "archived" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Select record Archived record",
    }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Link Selected Records" }),
  );
  await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
  expect(
    confirm.mock.calls[0][0]
      .map((item: { ref: { id: string } }) => item.ref.id)
      .sort(),
  ).toEqual([first.id, second.id, third.id]);
  expect(
    fetcher.mock.calls.filter(([url]) => url === "/api/references/resolve"),
  ).toHaveLength(3);
  expect(
    fetcher.mock.calls.some(([url]) => url.startsWith("/api/calendar")),
  ).toBe(false);
});
it("disables already-linked records and cancels without resolving or confirming provisional additions", async () => {
  const { confirm, cancel, fetcher } = setup([first.id]);
  expect(
    await screen.findByRole("button", {
      name: `Already linked record ${first.title}`,
    }),
  ).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "More records" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Select record Second record" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(cancel).toHaveBeenCalledOnce();
  expect(confirm).not.toHaveBeenCalled();
  expect(
    fetcher.mock.calls.some(([url]) => url === "/api/references/resolve"),
  ).toBe(false);
});
it("retains selections through resolve failures and refuses unavailable or unauthorized results without partial linking", async () => {
  const { confirm, fetcher } = setup();
  fireEvent.click(
    await screen.findByRole("button", { name: `Select record ${first.title}` }),
  );
  fetcher.mockResolvedValueOnce(response({ error: "Please sign in" }, false));
  fireEvent.click(screen.getByRole("button", { name: "Link Selected Record" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Please sign in");
  expect(confirm).not.toHaveBeenCalled();
  fetcher.mockResolvedValueOnce(
    response({
      availability: "unavailable",
      ref: { type: "academicRecord", id: first.id },
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Link Selected Record" }));
  await screen.findByText(/no longer available/);
  expect(confirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Link Selected Record" }));
  await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
});
it("reports recoverable browse errors and enforces the existing twenty-reference capacity", async () => {
  const { fetcher } = setup(
    Array.from(
      { length: 19 },
      (_, index) => `X${String(index).padStart(19, "0")}`,
    ),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: `Select record ${first.title}` }),
  );
  fireEvent.click(screen.getByRole("button", { name: "More records" }));
  expect(
    await screen.findByRole("button", { name: "Select record Second record" }),
  ).toBeDisabled();
  fetcher.mockResolvedValueOnce(
    response({ error: "Search unavailable" }, false),
  );
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Search unavailable",
  );
  fireEvent.click(screen.getByRole("button", { name: "Retry records" }));
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
  );
  expect(screen.getByText(/1 selected/)).toBeInTheDocument();
});

it("does not partially link when a later selected record becomes unavailable", async () => {
  const { confirm, fetcher } = setup();
  fireEvent.click(
    await screen.findByRole("button", { name: `Select record ${first.title}` }),
  );
  fireEvent.click(screen.getByRole("button", { name: "More records" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Select record Second record" }),
  );
  fetcher
    .mockResolvedValueOnce(
      response({
        availability: "available",
        ref: { type: "academicRecord", id: first.id },
        type: "academicRecord",
        title: first.title,
        status: "active",
        href: `/library?record=${first.id}`,
      }),
    )
    .mockResolvedValueOnce(
      response({
        availability: "unavailable",
        ref: { type: "academicRecord", id: second.id },
      }),
    );
  fireEvent.click(
    screen.getByRole("button", { name: "Link Selected Records" }),
  );
  await screen.findByText(/no longer available/);
  expect(confirm).not.toHaveBeenCalled();
  expect(screen.getByText(/2 selected/)).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Deselect record Second record" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Link Selected Record" }));
  await waitFor(() => expect(confirm).toHaveBeenCalledOnce());
  expect(confirm.mock.calls[0][0]).toHaveLength(1);
});

it("shows actual record categories beside status without inferring from the title", async () => {
  setup();
  const select = await screen.findByRole("button", {
    name: `Select record ${first.title}`,
  });
  const row = select.closest("li")!;
  expect(row).toHaveTextContent("Research");
  expect(row).toHaveTextContent("Active");
  expect(row).not.toHaveTextContent("Publications");
});
