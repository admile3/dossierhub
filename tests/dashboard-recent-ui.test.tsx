// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(location.search),
  useRouter: () => ({ push: vi.fn() }),
}));
import { RecentRecords } from "@/features/dashboard/recent-records";
import { UpcomingEvents } from "@/features/dashboard/upcoming-events";
import type { AcademicRecord } from "@/schemas/record";
const record: AcademicRecord = {
  id: "R".repeat(20),
  ownerUid: "owner",
  schemaVersion: 1,
  title: "Recent scholarship",
  description: "Study",
  category: "publication",
  status: "active",
  organization: "University",
  collaborators: [],
  tags: [],
  externalUrl: "",
  accomplishmentDate: "2026-01-01",
  startDate: "",
  endDate: "",
  createdAt: "2026-10-01T12:00:00Z",
  updatedAt: "2026-10-30T12:00:00Z",
};
beforeEach(() => {
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  history.replaceState({}, "", "/dashboard");
});
it("opens the same canonical authorized modal and restores the recent-row opener", async () => {
  history.replaceState({}, "", "/dashboard");
  const fetcher = vi.fn(async (url: string) => ({
    ok: true,
    json: async () =>
      url.includes("/attachments")
        ? { attachments: [], nextCursor: null }
        : record,
  }));
  vi.stubGlobal("fetch", fetcher);
  render(<RecentRecords records={[record]} />);
  const link = screen.getByRole("link", { name: /Recent scholarship/ });
  expect(link).toHaveAttribute("href", `/library?record=${record.id}`);
  fireEvent.click(link);
  const modal = await screen.findByRole("dialog", { name: record.title });
  expect(within(modal).getByText("ACADEMIC RECORD")).toBeVisible();
  expect(
    fetcher.mock.calls.some(
      ([url]) => url === `/api/academic-records/${record.id}`,
    ),
  ).toBe(true);
  fireEvent.click(within(modal).getByRole("button", { name: "Close" }));
  expect(link).toHaveFocus();
});
it("distinguishes loading, empty and unavailable recent states", () => {
  const view = render(<RecentRecords records={null} loading />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading recent");
  view.rerender(<RecentRecords records={[]} />);
  expect(screen.getByText("No active records yet")).toBeVisible();
  view.rerender(<RecentRecords records={null} />);
  expect(screen.getByText("Recent records unavailable")).toBeVisible();
});
it("requests the viewer timezone and displays zero or unavailable without a page count", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue({ ok: true, json: async () => ({ count: 0 }) });
  vi.stubGlobal("fetch", fetcher);
  const view = render(<UpcomingEvents />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading summary");
  await screen.findByText("0", { exact: true });
  expect(fetcher.mock.calls[0][0]).toContain("/api/calendar/summary?timeZone=");
  view.unmount();
  fetcher.mockResolvedValue({
    ok: false,
    json: async () => ({ error: "missing index" }),
  });
  render(<UpcomingEvents />);
  expect(await screen.findByText(/Event summary unavailable/)).toBeVisible();
  expect(screen.queryByText("0", { exact: true })).not.toBeInTheDocument();
});

it("restores a direct preview only after the streamed recent widget is ready", async () => {
  history.replaceState({}, "", `/dashboard?record=${record.id}`);
  const fetcher = vi.fn(async (url: string) => ({
    ok: true,
    json: async () =>
      url.includes("/attachments")
        ? { attachments: [], nextCursor: null }
        : record,
  }));
  vi.stubGlobal("fetch", fetcher);
  const view = render(<RecentRecords records={null} loading />);
  expect(fetcher).not.toHaveBeenCalled();
  view.rerender(<RecentRecords records={[record]} />);
  await screen.findByRole("dialog", { name: record.title });
  expect(
    fetcher.mock.calls.filter(
      ([url]) => url === `/api/academic-records/${record.id}`,
    ),
  ).toHaveLength(1);
});

it("uses the shared primary navigation style and a safe index-specific unavailable reason", () => {
  render(
    <RecentRecords
      records={null}
      unavailableReason="Required query index is not ready. Contact the project owner."
    />,
  );
  expect(
    screen.getByRole("link", { name: "View All Records" }),
  ).toHaveAttribute("href", "/library");
  expect(screen.getByRole("link", { name: "View All Records" })).toHaveClass(
    "button-primary",
  );
  expect(screen.getByText(/Required query index/)).toBeVisible();
});
it("shows safe event index diagnostics rather than a misleading zero", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ count: null, failure: "index" }),
    }),
  );
  render(<UpcomingEvents />);
  expect(
    await screen.findByText(/Required query index is not ready/),
  ).toBeVisible();
  expect(screen.queryByText("0", { exact: true })).not.toBeInTheDocument();
});

it("renders consistent preview columns without institution text and preserves full long titles and updatedAt", () => {
  const longTitle =
    "An extended academic contribution title that should truncate visually without losing its full accessible name";
  const records = [
    record,
    {
      ...record,
      id: "S".repeat(20),
      organization: "",
      title: longTitle,
      category: "professional_development" as const,
    },
  ];
  render(<RecentRecords records={records} />);
  const directory = document.querySelector(".dashboard-recent-directory")!;
  expect(
    within(directory as HTMLElement).getByText("Record", { exact: true }),
  ).toBeInTheDocument();
  expect(
    within(directory as HTMLElement).getByText("Category", { exact: true }),
  ).toBeInTheDocument();
  expect(
    within(directory as HTMLElement).getByText("Last Updated", { exact: true }),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("Your most recently updated academic records."),
  ).not.toBeInTheDocument();
  expect(
    within(directory as HTMLElement).queryByText("University"),
  ).not.toBeInTheDocument();
  const rows = directory.querySelectorAll(".dashboard-recent-link");
  expect(rows).toHaveLength(2);
  for (const row of rows) {
    expect(row.children).toHaveLength(3);
    expect(
      row.querySelector(".dashboard-recent-record svg"),
    ).toBeInTheDocument();
    expect(
      row.querySelector(".dashboard-recent-category .record-badge"),
    ).toBeInTheDocument();
    expect(row.querySelector("time")).toHaveAttribute(
      "dateTime",
      record.updatedAt,
    );
    expect(row.querySelector("time")).toHaveTextContent(
      new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date(record.updatedAt)),
    );
  }
  expect(screen.getByTitle(longTitle)).toHaveTextContent(longTitle);
  expect(
    screen.getByRole("link", { name: new RegExp(longTitle) }),
  ).toHaveAttribute("href", `/library?record=${records[1].id}`);
  expect(record.organization).toBe("University");
});
