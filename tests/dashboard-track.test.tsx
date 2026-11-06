// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
vi.mock("server-only", () => ({}));
const primary = vi.hoisted(() => vi.fn());
vi.mock("@/lib/data/academic-tracks", () => ({
  readPrimaryAcademicTrack: primary,
}));
import { DashboardTrackSummary } from "@/features/dashboard/track-summary";
import { DashboardTrackProgress } from "@/features/dashboard/track-progress";
import { RecordAccessError } from "@/lib/data/academic-records";
import { AccountUnavailableError } from "@/lib/data/user-profile";
const target = { workspaceId: "W".repeat(20), trackId: "T".repeat(20) };
const milestone = (completionStatus = "not_completed", archived = false) => ({
  completionStatus,
  archived,
  institutionalStatus: "accepted",
});
const track = {
  id: target.trackId,
  workspaceId: target.workspaceId,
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
};
beforeEach(() => {
  primary.mockReset();
  primary.mockResolvedValue({ target, track });
});
afterEach(cleanup);
it("uses the account primary, existing self-reported calculation and canonical cross-workspace URL", async () => {
  const element = await DashboardTrackSummary();
  expect(primary).toHaveBeenCalledExactlyOnceWith();
  expect(element.props.data).toEqual({
    name: track.name,
    type: track.type,
    status: track.status,
    targetDate: track.targetDate,
    href: `/academic-tracks?workspace=${target.workspaceId}&track=${target.trackId}`,
    progress: { percent: 33, complete: 1, total: 3 },
  });
  render(element);
  expect(screen.getByText(track.name)).toBeVisible();
  expect(screen.getByText("PhD", { exact: true })).toBeVisible();
  expect(screen.getByText("1 of 3 milestones completed")).toBeVisible();
  expect(
    screen.getByRole("progressbar", { name: "Self-reported track completion" }),
  ).toHaveAttribute("aria-valuenow", "33");
  expect(screen.getByRole("link", { name: "Open Track" })).toHaveAttribute(
    "href",
    element.props.data!.href,
  );
  expect(screen.getByText("Completion (Self-Reported)")).toBeVisible();
  expect(screen.getByText(/2028/)).toHaveAttribute("datetime", "2028-05-15");
});
it.each(["no tracks", "no preference", "deleted", "archived", "inaccessible"])(
  "offers safe guidance for normalized %s without listing tracks or changing preferences",
  async () => {
    primary.mockResolvedValue({ target: null, track: null });
    render(await DashboardTrackSummary());
    expect(
      screen.getByRole("link", { name: "Create Academic Track" }),
    ).toHaveAttribute("href", "/academic-tracks");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(primary).toHaveBeenCalledTimes(1);
  },
);
it("shows zero milestones without fabricating percentage and preserves paused status", async () => {
  primary.mockResolvedValue({
    target,
    track: { ...track, status: "paused", targetDate: "", milestones: [] },
  });
  render(await DashboardTrackSummary());
  expect(screen.getByText("0 of 0 milestones completed")).toBeVisible();
  expect(screen.getByText("Paused")).toBeVisible();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  expect(screen.queryByText("Target completion")).not.toBeInTheDocument();
});
it("shows genuine zero percent for an incomplete nonempty track", async () => {
  primary.mockResolvedValue({
    target,
    track: { ...track, milestones: [milestone()] },
  });
  render(await DashboardTrackSummary());
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
});
it("streams an accessible loading state without stale actions", () => {
  render(<DashboardTrackProgress loading />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading primary track");
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
});
it.each([
  new Error("secret provider details"),
  { code: 7, message: "secret owner" },
])("offers retry and safe feedback on read failure", async (error) => {
  primary.mockRejectedValue(error);
  render(await DashboardTrackSummary());
  expect(screen.getByText("Track progress unavailable")).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Retry track progress" }),
  ).toHaveAttribute("href", "/dashboard");
  expect(screen.queryByText(/secret/)).not.toBeInTheDocument();
  expect(
    screen.queryByText("Choose a primary academic track"),
  ).not.toBeInTheDocument();
});
it("preserves account authorization failures", async () => {
  const error = new AccountUnavailableError();
  primary.mockRejectedValue(error);
  await expect(DashboardTrackSummary()).rejects.toBe(error);
});
it("does not mask typed access failures as empty tracks", async () => {
  const error = new RecordAccessError(401, "Access denied");
  primary.mockRejectedValue(error);
  await expect(DashboardTrackSummary()).rejects.toBe(error);
});
