// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { ToastProvider } from "@/components/shared/toast-provider";
import { Library } from "@/features/library/library";
import { RecordForm } from "@/features/library/record-form";
import type { AcademicRecord } from "@/schemas/record";
const record: AcademicRecord = {
  id: "A".repeat(20),
  ownerUid: "owner",
  schemaVersion: 1,
  status: "active",
  title: "Ocean paper",
  category: "publication",
  accomplishmentDate: "2026-10-19",
  description: "A study",
  startDate: "",
  endDate: "",
  organization: "University",
  collaborators: [],
  externalUrl: "",
  tags: [],
  createdAt: "2026-10-19T00:00:00Z",
  updatedAt: "2026-10-19T00:00:00Z",
};
const response = (body: unknown, ok = true) => ({ ok, json: async () => body });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
describe("academic library UI", () => {
  it("leads with creation only when the workspace is confirmed empty", () => {
    render(
      <Library
        initialPage={{ records: [], nextCursor: null }}
        initialSummary={{ total: 0, active: 0 }}
      />,
    );
    expect(screen.getByText("No records in this workspace yet")).toBeVisible();
    expect(screen.getByRole("button", { name: "Add Record" })).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Existing records" }),
    ).toBeVisible();
    expect(screen.queryByRole("form", { name: "Library search" })).toBeNull();
    expect(
      screen.queryByRole("navigation", { name: "Record pages" }),
    ).toBeNull();
  });
  it("keeps archive access and reveals filters when only archived records exist", () => {
    render(
      <Library
        initialPage={{ records: [], nextCursor: null }}
        initialSummary={{ total: 3, active: 0 }}
      />,
    );
    expect(screen.getByLabelText("View")).toBeEnabled();
    expect(screen.getByLabelText("Category")).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Filters" }));
    expect(screen.getByLabelText("Category")).toBeVisible();
  });
  it("shows a clear empty state and scoped search with accessible controls", () => {
    render(<Library initialPage={{ records: [], nextCursor: null }} />);
    expect(screen.getByText("No active records yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add Record" })).toBeEnabled();
    expect(screen.getByLabelText("Search your library")).toBeInTheDocument();
    expect(screen.getByText(/Page 1 · 0 records/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });
  it("submits a library-wide search explicitly, with no reads on keystrokes", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        response({ records: [], nextCursor: null, scanned: 1 }),
      );
    vi.stubGlobal("fetch", fetcher);
    render(<Library initialPage={{ records: [record], nextCursor: null }} />);
    fireEvent.change(screen.getByLabelText("Search your library"), {
      target: { value: "missing" },
    });
    expect(fetcher).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Ocean paper" }),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "teaching" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(await screen.findByText("No matching records")).toBeInTheDocument();
    expect(screen.queryByText("No active records yet")).not.toBeInTheDocument();
    expect(fetcher.mock.calls[0][0]).toContain("keyword=missing");
    expect(fetcher.mock.calls[0][0]).toContain("category=teaching");
  });
  it("opens the creation form and reports client validation errors accessibly", async () => {
    render(<Library initialPage={{ records: [], nextCursor: null }} />);
    fireEvent.click(screen.getByRole("button", { name: "Add Record" }));
    expect(
      screen.getByRole("heading", { name: "Add academic record" }),
    ).toBeInTheDocument();
    fireEvent.submit(document.querySelector("form[aria-busy]")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "highlighted fields",
    );
    expect(screen.getByLabelText("Title (required)")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("heading", { name: "Add academic record" }),
    ).not.toBeInTheDocument();
  });
  it("submits only editable values and retains the form on server validation failure", async () => {
    const fetcher = vi.fn().mockResolvedValue(
      response(
        {
          error: "Check your record.",
          fields: { title: ["Title is invalid."] },
        },
        false,
      ),
    );
    vi.stubGlobal("fetch", fetcher);
    const onSaved = vi.fn();
    render(
      <RecordForm
        record={record}
        onSaved={onSaved}
        onCancel={() => undefined}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Tags" }));
    expect(screen.getByRole("combobox", { name: "Tags" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Details" }));
    fireEvent.submit(document.querySelector("form[aria-busy]")!);
    expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Check your record.",
    );
    const input = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(input.tags).toEqual([]);
    expect(input).not.toHaveProperty("ownerUid");
    expect(input).not.toHaveProperty("id");
    expect(input).not.toHaveProperty("createdAt");
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Title (required)")).toHaveValue(record.title);
  });
  it("reports network failures without dropping edited values", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    render(
      <RecordForm
        record={record}
        onSaved={vi.fn()}
        onCancel={() => undefined}
      />,
    );
    fireEvent.submit(document.querySelector("form[aria-busy]")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Check your connection",
    );
    expect(screen.getByLabelText("Title (required)")).toHaveValue(record.title);
  });
  it("passes the saved ID to the parent after successful creation", async () => {
    const onSaved = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(response({ id: record.id })),
    );
    render(<RecordForm onSaved={onSaved} onCancel={() => undefined} />);
    fireEvent.change(screen.getByLabelText("Title (required)"), {
      target: { value: "New paper" },
    });
    fireEvent.change(screen.getByLabelText("Accomplishment date (required)"), {
      target: { value: "2026-10-19" },
    });
    fireEvent.submit(document.querySelector("form[aria-busy]")!);
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(record.id));
  });
  it("paginates with the returned cursor and supports going back", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        response({
          records: [{ ...record, title: "Next record" }],
          nextCursor: null,
        }),
      )
      .mockResolvedValueOnce(
        response({ records: [record], nextCursor: record.id }),
      );
    vi.stubGlobal("fetch", fetcher);
    render(
      <Library initialPage={{ records: [record], nextCursor: record.id }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(
      await screen.findByRole("button", { name: "Next record" }),
    ).toBeInTheDocument();
    expect(fetcher.mock.calls[0][0]).toContain(`cursor=${record.id}`);
    fireEvent.click(screen.getByRole("button", { name: "Previous page" }));
    expect(
      await screen.findByRole("button", { name: "Ocean paper" }),
    ).toBeInTheDocument();
    expect(fetcher.mock.calls[1][0]).not.toContain("cursor");
  });
  it("archives and restores with explicit status writes and refreshes the current view", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(response({ id: record.id }))
      .mockResolvedValueOnce(response({ records: [], nextCursor: null }))
      .mockResolvedValueOnce(
        response({
          records: [{ ...record, status: "archived" }],
          nextCursor: null,
        }),
      )
      .mockResolvedValueOnce(response({ id: record.id }))
      .mockResolvedValueOnce(response({ records: [], nextCursor: null }));
    vi.stubGlobal("fetch", fetcher);
    render(
      <ToastProvider>
        <Library initialPage={{ records: [record], nextCursor: null }} />
      </ToastProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Archive Ocean paper" }),
    );
    await screen.findByText(
      "Record archived. You can restore it in the archived view.",
    );
    expect(
      screen.getByRole("region", { name: "success notification" }),
    ).toHaveTextContent("Record archived");
    expect(screen.getByRole("heading", { name: "Your records" })).toHaveFocus();
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
      status: "archived",
    });
    fireEvent.change(screen.getByLabelText("View"), {
      target: { value: "archived" },
    });
    fireEvent.click(
      await screen.findByRole("button", { name: "Restore Ocean paper" }),
    );
    await screen.findByText("Record restored to the active library.");
    expect(
      screen.getByRole("region", { name: "success notification" }),
    ).toHaveTextContent("Record restored");
    expect(JSON.parse(fetcher.mock.calls[3][1].body)).toEqual({
      status: "active",
    });
  });
  it("fetches fresh record details and exposes the edit form", async () => {
    const fetcher = vi.fn().mockResolvedValue(response(record));
    vi.stubGlobal("fetch", fetcher);
    render(<Library initialPage={{ records: [record], nextCursor: null }} />);
    fireEvent.click(screen.getByRole("button", { name: "Ocean paper" }));
    expect(await screen.findByText("A study")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit Ocean paper" }));
    expect(
      await screen.findByRole("heading", { name: "Edit record" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Title (required)")).toHaveValue(
      "Ocean paper",
    );
  });
  it("keeps the current page on failed navigation and shows an actionable error", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          response({ error: "Please sign in to access your library." }, false),
        ),
    );
    render(
      <Library initialPage={{ records: [record], nextCursor: record.id }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Please sign in",
    );
    expect(
      screen.getByRole("button", { name: "Ocean paper" }),
    ).toBeInTheDocument();
  });
  it("does not claim an empty search segment is a complete no-results response", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        response({ records: [], nextCursor: "continuation", scanned: 200 }),
      )
      .mockResolvedValueOnce(
        response({ records: [record], nextCursor: null, scanned: 10 }),
      );
    vi.stubGlobal("fetch", fetcher);
    render(<Library initialPage={{ records: [], nextCursor: null }} />);
    fireEvent.change(screen.getByLabelText("Search your library"), {
      target: { value: "ocean" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(
      await screen.findByText("No matches in this search segment"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/More records remain to search/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Continue search" }));
    expect(
      await screen.findByRole("button", { name: "Ocean paper" }),
    ).toBeInTheDocument();
    expect(fetcher.mock.calls[1][0]).toContain("cursor=continuation");
    expect(fetcher.mock.calls[1][0]).toContain("keyword=ocean");
  });
  it("resets pagination when applying category, keyword, or sort changes", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        response({ records: [record], nextCursor: "cursor-two" }),
      );
    vi.stubGlobal("fetch", fetcher);
    render(
      <Library initialPage={{ records: [record], nextCursor: "cursor-one" }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Previous page" }),
      ).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText("Sort records"), {
      target: { value: "title" },
    });
    await waitFor(() =>
      expect(screen.getByLabelText("Sort records")).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "publication" },
    });
    await waitFor(() =>
      expect(screen.getByLabelText("Category")).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText("Search your library"), {
      target: { value: "ocean" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Previous search segment" }),
      ).toBeDisabled(),
    );
    expect(fetcher.mock.calls[1][0]).not.toContain("cursor=");
    expect(fetcher.mock.calls[1][0]).toContain("sort=title");
  });
  it("resets pagination on status changes and clears applied search without losing ownership scope", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(response({ records: [record], nextCursor: "next" }));
    vi.stubGlobal("fetch", fetcher);
    render(
      <Library initialPage={{ records: [record], nextCursor: "first" }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Previous page" }),
      ).toBeEnabled(),
    );
    fireEvent.change(screen.getByLabelText("View"), {
      target: { value: "archived" },
    });
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Previous page" }),
      ).toBeDisabled(),
    );
    expect(fetcher.mock.calls[1][0]).toContain("status=archived");
    expect(fetcher.mock.calls[1][0]).not.toContain("cursor=");
    fireEvent.change(screen.getByLabelText("Search your library"), {
      target: { value: "ocean" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByRole("button", { name: "Continue search" });
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await screen.findByRole("button", { name: "Next page" });
    expect(fetcher.mock.calls[3][0]).not.toContain("keyword=");
    expect(fetcher.mock.calls[3][0]).not.toContain("cursor=");
  });
  it("does not describe an empty final segment as an empty library-wide result set", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        response({ records: [record], nextCursor: "next", scanned: 200 }),
      )
      .mockResolvedValueOnce(
        response({ records: [], nextCursor: null, scanned: 10 }),
      );
    vi.stubGlobal("fetch", fetcher);
    render(<Library initialPage={{ records: [], nextCursor: null }} />);
    fireEvent.change(screen.getByLabelText("Search your library"), {
      target: { value: "ocean" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByRole("button", { name: "Ocean paper" });
    fireEvent.click(screen.getByRole("button", { name: "Continue search" }));
    expect(
      await screen.findByText("No matches in this search segment"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/earlier segments may contain other matches/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Previous search segment" }),
    ).toBeEnabled();
  });
  it("opens a Dashboard create intent using the existing editor without posting on navigation", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    render(
      <Library initialPage={{ records: [], nextCursor: null }} initialCreate />,
    );
    expect(
      screen.getByRole("heading", { name: "Add academic record" }),
    ).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("heading", {
        name: "Add academic record",
      }),
    ).not.toBeInTheDocument();
  });
  it("retains the server-selected category in applied pagination filters", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(response({ records: [], nextCursor: null }));
    vi.stubGlobal("fetch", fetch);
    render(
      <Library
        initialPage={{
          records: [{ ...record, category: "research" }],
          nextCursor: "next",
        }}
        initialCategory="research"
      />,
    );
    expect(screen.getByLabelText("Category", { exact: true })).toHaveValue(
      "research",
    );
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    const query = new URL(fetch.mock.calls[0][0], "http://localhost")
      .searchParams;
    expect(query.get("category")).toBe("research");
    expect(query.get("cursor")).toBe("next");
    expect(query.get("status")).toBe("active");
  });
});
