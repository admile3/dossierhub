// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { RecordStatistics } from "@/features/dashboard/record-statistics";
import { DashboardTasks, loadedOpenTasks } from "@/features/dashboard/tasks";
import type { Requirement, RequirementPage } from "@/schemas/requirement";
vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  context: {
    selected: { id: "W".repeat(20), name: "Tenure" },
    loading: false,
    error: "",
  } as {
    selected: { id: string; name: string } | null;
    loading: boolean;
    error: string;
  },
  summary: vi.fn(),
}));
vi.mock("@/features/workspaces/workspace-context", () => ({
  useAcademicWorkspaces: () => state.context,
}));
vi.mock("@/lib/data/academic-records", () => ({
  readLibrarySummary: state.summary,
}));
import { DashboardRecordSummary } from "@/features/dashboard/record-summary";
const task = {
  id: "A".repeat(20),
  title: "Draft article",
  description: "",
  status: "not_started" as const,
  priority: "high" as const,
  dueDate: "2026-11-15",
};
const requirement: Requirement = {
  id: "R".repeat(20),
  workspaceId: "W".repeat(20),
  ownerUid: "test",
  schemaVersion: 1,
  title: "Publish articles",
  description: "",
  area: "Research",
  status: "not_started",
  priority: "normal",
  targetDate: "",
  tags: [],
  relatedRecords: [],
  archived: false,
  revision: 1,
  tasks: [task],
  createdAt: "2026-10-20T12:00:00Z",
  updatedAt: "2026-10-20T12:00:00Z",
};
const response = (value: unknown, ok = true) => ({
  ok,
  json: async () => value,
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  state.context = {
    selected: { id: "W".repeat(20), name: "Tenure" },
    loading: false,
    error: "",
  };
});
it("renders only existing authoritative aggregates and preserves genuine zero/null/loading", async () => {
  state.summary.mockResolvedValue({ total: 12, active: 0 });
  const view = render(await DashboardRecordSummary());
  expect(state.summary).toHaveBeenCalled();
  expect(screen.getByText("12", { exact: true })).toBeVisible();
  expect(screen.getByText("0", { exact: true })).toBeVisible();
  view.rerender(<RecordStatistics summary={{ total: null, active: null }} />);
  expect(screen.queryByText("0", { exact: true })).not.toBeInTheDocument();
  expect(screen.getAllByText(/summary unavailable/)).toHaveLength(2);
  view.rerender(
    <RecordStatistics summary={{ total: null, active: null }} loading />,
  );
  expect(screen.getAllByRole("status")).toHaveLength(2);
  expect(screen.queryByText("Open Tasks")).not.toBeInTheDocument();
});
it("sorts only the loaded subset, omits archived requirements/complete tasks and caps at five", () => {
  const tasks = Array.from({ length: 8 }, (_, i) => ({
    ...task,
    id: String(i),
    dueDate: i === 0 ? "" : `2026-11-${String(10 + i).padStart(2, "0")}`,
  }));
  const data: RequirementPage = {
    requirements: [
      { ...requirement, tasks },
      {
        ...requirement,
        id: "archived",
        archived: true,
        tasks: [{ ...task, title: "Hidden" }],
      },
      { ...requirement, id: "done", tasks: [{ ...task, status: "complete" }] },
    ],
    nextCursor: "more",
  };
  expect(loadedOpenTasks(data).map((t) => t.id)).toEqual([
    "1",
    "2",
    "3",
    "4",
    "5",
  ]);
});
it("loads one authorized workspace page, labels its coverage and displays real task metadata", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      response({ requirements: [requirement], nextCursor: "more" }),
    );
  vi.stubGlobal("fetch", fetcher);
  render(<DashboardTasks />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading tasks");
  await screen.findByText(task.title);
  expect(screen.getByText(/not a workspace-wide task list/)).toBeVisible();
  expect(screen.getByText(/More requirements remain unloaded/)).toBeVisible();
  expect(screen.getByText("High priority")).toBeVisible();
  expect(screen.getByText("Not started")).toBeVisible();
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toBe(
    `/api/academic-workspaces/${"W".repeat(20)}/requirements`,
  );
  expect(fetcher.mock.calls[0][1]).toMatchObject({
    cache: "no-store",
    credentials: "same-origin",
  });
});
it("keeps error, retry, empty and no-workspace states distinct", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(response({ error: "Access denied" }, false))
    .mockResolvedValueOnce(response({ requirements: [], nextCursor: null }));
  vi.stubGlobal("fetch", fetcher);
  const view = render(<DashboardTasks />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Access denied");
  fireEvent.click(screen.getByRole("button", { name: "Retry tasks" }));
  await screen.findByText("No open tasks in these loaded requirements");
  state.context.selected = null;
  view.rerender(<DashboardTasks />);
  expect(screen.getByText("Choose an academic workspace")).toBeVisible();
  expect(fetcher).toHaveBeenCalledTimes(2);
});
it("cancels old workspace reads and never renders their late responses in the new selection", async () => {
  let finish!: (value: unknown) => void;
  const fetcher = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce(response({ requirements: [], nextCursor: null }));
  vi.stubGlobal("fetch", fetcher);
  const view = render(<DashboardTasks />);
  state.context.selected = { id: "X".repeat(20), name: "Defense" };
  view.rerender(<DashboardTasks />);
  await screen.findByText("No open tasks in these loaded requirements");
  await act(async () =>
    finish(response({ requirements: [requirement], nextCursor: null })),
  );
  expect(screen.queryByText(task.title)).not.toBeInTheDocument();
  expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true);
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
});
