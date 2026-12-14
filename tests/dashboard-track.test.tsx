// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
const state = vi.hoisted(() => ({
  workspace: "W".repeat(20) as string | null,
}));
vi.mock("@/features/workspaces/workspace-context", () => ({
  useAcademicWorkspaces: () => ({
    selected: state.workspace ? { id: state.workspace } : null,
  }),
}));
import { DashboardTrackSummary } from "@/features/dashboard/track-summary";
import { DashboardTrackProgress } from "@/features/dashboard/track-progress";
import { dashboardTrackData } from "@/features/dashboard/track-data";
import type { AcademicTrack } from "@/schemas/academic-track";
const milestone = (completionStatus = "not_completed", archived = false) => ({
  completionStatus,
  archived,
  title: "Next research milestone",
  targetDate: "2027-01-15",
  institutionalStatus: "accepted",
});
const track = {
  id: "T".repeat(20),
  workspaceId: "W".repeat(20),
  name: "Doctoral Completion",
  type: "phd_completion",
  status: "active",
  targetDate: "2028-05-15",
  archived: false,
  milestones: [
    milestone("completed"),
    milestone(),
    milestone(),
    milestone("completed", true),
  ],
} as AcademicTrack;
let fetcher: ReturnType<typeof vi.fn>;
function result(value: unknown) {
  return { ok: true, json: async () => value };
}
beforeEach(() => {
  state.workspace = track.workspaceId;
  fetcher = vi.fn().mockResolvedValue(result({ state: "current", track }));
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("automatically uses the selected workspace and existing self-reported progress without primary preferences", async () => {
  render(<DashboardTrackSummary />);
  await screen.findByText(track.name);
  expect(fetcher).toHaveBeenCalledExactlyOnceWith(
    `/api/academic-workspaces/${track.workspaceId}/tracks/current`,
    expect.objectContaining({ cache: "no-store" }),
  );
  expect(screen.getByText("1 of 3")).toBeVisible();
  expect(screen.getByRole("progressbar")).toHaveAttribute(
    "aria-valuenow",
    "33",
  );
  expect(screen.getByRole("link", { name: "Open Track" })).toHaveAttribute(
    "href",
    `/academic-tracks?workspace=${track.workspaceId}&track=${track.id}`,
  );
  expect(screen.getByText("Self-reported progress")).toBeVisible();
  expect(screen.queryByText("Change Track")).not.toBeInTheDocument();
});
it("discards stale reads during workspace switching", async () => {
  let finish!: (value: unknown) => void;
  fetcher.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const view = render(<DashboardTrackSummary />);
  state.workspace = "B".repeat(20);
  fetcher.mockResolvedValue(
    result({
      state: "current",
      track: {
        ...track,
        workspaceId: state.workspace,
        name: "Tenure workspace",
      },
    }),
  );
  view.rerender(<DashboardTrackSummary />);
  await screen.findByText("Tenure workspace");
  finish(result({ state: "current", track }));
  await waitFor(() =>
    expect(screen.queryByText(track.name)).not.toBeInTheDocument(),
  );
});
it("offers a workspace-specific create action for no track, without silently choosing another workspace", async () => {
  fetcher.mockResolvedValue(result({ state: "none", track: null }));
  render(<DashboardTrackSummary />);
  expect(
    await screen.findByRole("link", { name: "Create Academic Track" }),
  ).toHaveAttribute("href", `/academic-tracks?workspace=${track.workspaceId}`);
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});
it("shows legacy conflicts without fabricating progress or changing data", async () => {
  fetcher.mockResolvedValue(result({ state: "conflict", track: null }));
  render(<DashboardTrackSummary />);
  await screen.findByText(/multiple nonarchived tracks/);
  expect(
    screen.getByRole("link", { name: "Review workspace tracks" }),
  ).toBeVisible();
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("preserves paused and zero-milestone states without invented percentages", async () => {
  fetcher.mockResolvedValue(
    result({
      state: "current",
      track: { ...track, status: "paused", milestones: [], targetDate: "" },
    }),
  );
  render(<DashboardTrackSummary />);
  await screen.findByText("0 of 0");
  expect(screen.getByText("Paused")).toBeVisible();
  expect(screen.getByText("Not set")).toBeVisible();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
});
it("shows a safe recoverable error rather than treating inaccessible data as an empty track", async () => {
  fetcher.mockRejectedValue(Error("private provider details"));
  render(<DashboardTrackSummary />);
  await screen.findByText("Track progress unavailable");
  expect(
    screen.getByRole("link", { name: "Retry track progress" }),
  ).toHaveAttribute("href", "/dashboard");
  expect(screen.queryByText(/private provider/)).not.toBeInTheDocument();
});
it("does not read tracks before a workspace is selected", () => {
  state.workspace = null;
  render(<DashboardTrackSummary />);
  expect(screen.getByText(/Choose a workspace/)).toBeVisible();
  expect(fetcher).not.toHaveBeenCalled();
});
it("retains loading announcements and avoids stale actions", () => {
  render(<DashboardTrackProgress loading />);
  expect(screen.getByRole("status")).toHaveTextContent(
    "Loading workspace track",
  );
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
it("uses saved plan order for next milestone and ignores archived/completed milestones", () => {
  const data = dashboardTrackData({
    ...track,
    milestones: [
      { ...track.milestones[0], title: "Done" },
      { ...track.milestones[1], archived: true },
      { ...track.milestones[2], title: "Plan order first", targetDate: "" },
      {
        ...track.milestones[2],
        title: "Earlier date",
        targetDate: "2020-01-01",
      },
    ],
  });
  expect(data.nextMilestone).toEqual({
    title: "Plan order first",
    targetDate: "",
  });
  render(<DashboardTrackProgress data={data} />);
  expect(screen.getByText("No target date")).toBeVisible();
});
