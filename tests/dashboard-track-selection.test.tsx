// @vitest-environment jsdom
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { DashboardTrackCard } from "@/features/dashboard/track-card";
import { dashboardTrackData } from "@/features/dashboard/track-data";
import {
  trackMetadataSchema,
  trackProgress,
  type AcademicTrack,
} from "@/schemas/academic-track";
import { instantiateTrackTemplate } from "@/schemas/academic-track-templates";
const context = vi.hoisted(() => ({ value: {} as unknown }));
vi.mock("@/features/workspaces/workspace-context", async (original) => ({
  ...(await original<object>()),
  useAcademicWorkspaces: () => context.value,
}));
const wid = "W".repeat(20),
  tid = "T".repeat(20),
  other = "O".repeat(20),
  wid2 = "B".repeat(20);
let serial = 0;
function make(
  id = tid,
  name = "Doctoral Completion",
  workspaceId = wid,
): AcademicTrack {
  const fields = instantiateTrackTemplate(
    { id: "phd_completion", version: 2 },
    trackMetadataSchema.parse({ name, type: "phd_completion" }),
    () => String(++serial).padStart(20, "0"),
  );
  return {
    ...fields,
    id,
    workspaceId,
    ownerUid: "synthetic",
    schemaVersion: 1,
    revision: 1,
    template: { id: "phd_completion", version: 2 },
    archived: false,
    createdAt: "2026-11-01T12:00:00Z",
    updatedAt: "2026-11-01T12:00:00Z",
    milestones: [],
  } as AcademicTrack;
}
let tracks: AcademicTrack[],
  primary: { workspaceId: string; trackId: string } | null,
  fetcher: ReturnType<
    typeof vi.fn<
      (
        url: string,
        options?: RequestInit,
      ) => Promise<ReturnType<typeof response>>
    >
  >;
let listFailure: boolean,
  patchFailure: boolean,
  confirmationFailure: boolean,
  cursor: string | null;
const response = (body: unknown, status = 200) => ({
  ok: status === 200,
  status,
  json: async () => body,
});
const summaries = (values: AcademicTrack[]) =>
  values.map((t) => ({
    ...t,
    progress: trackProgress(t.milestones),
    milestoneCount: 0,
    phaseCount: t.phases.length,
  }));
beforeEach(() => {
  serial = 0;
  tracks = [make()];
  primary = null;
  listFailure = patchFailure = confirmationFailure = false;
  cursor = null;
  context.value = {
    workspaces: [
      { id: wid, name: "Tenure", status: "active" },
      { id: wid2, name: "Doctoral", status: "active" },
    ],
    selected: { id: wid },
    loading: false,
    busy: false,
    error: "",
    nextCursor: null,
    select: vi.fn(),
  };
  fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (url.includes("/tracks?")) {
      if (listFailure) return response({ error: "Not authorized" }, 401);
      const path = new URL(url, "https://local.test");
      return response({
        tracks: summaries(
          tracks.filter((t) => t.workspaceId === url.split("/")[3]),
        ),
        nextCursor: path.searchParams.has("cursor") ? null : cursor,
      });
    }
    if (options?.method === "PATCH") {
      if (patchFailure) return response({ error: "Not available" }, 409);
      primary = JSON.parse(String(options.body));
      return response(primary);
    }
    if (confirmationFailure) return response({ error: "Unavailable" }, 503);
    return response({
      target: primary,
      track:
        tracks.find((t) => t.id === primary?.trackId && !t.archived) ?? null,
    });
  });
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("offers creation for zero available tracks without changing a preference", async () => {
  tracks = [];
  render(<DashboardTrackCard data={null} />);
  expect(
    await screen.findByRole("link", { name: "Create Academic Track" }),
  ).toHaveAttribute("href", `/academic-tracks?workspace=${wid}`);
  expect(
    screen.getByText("No available tracks in this workspace."),
  ).toBeVisible();
  expect(fetcher.mock.calls.some((c) => c[1]?.method === "PATCH")).toBe(false);
});
it("provides a direct action for one track, confirms persistence then updates immediately and after remount", async () => {
  render(<DashboardTrackCard data={null} />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Set as Primary" }),
  );
  await screen.findByRole("link", { name: "Open Track" });
  expect(primary).toEqual({ workspaceId: wid, trackId: tid });
  expect(screen.getByRole("status")).toHaveTextContent(
    "Primary track selected.",
  );
  expect(screen.getByText("0 of 0")).toBeVisible();
  expect(screen.getByRole("button", { name: "Change Track" })).toHaveFocus();
  cleanup();
  render(<DashboardTrackCard data={dashboardTrackData(tracks[0])} />);
  expect(screen.getByRole("link", { name: "Open Track" })).toHaveAttribute(
    "href",
    `/academic-tracks?workspace=${wid}&track=${tid}`,
  );
});
it("supports multiple choices and cross-workspace selection without ambient workspace writes", async () => {
  tracks.push(
    make(other, "Tenure Plan"),
    make("X".repeat(20), "Cross Workspace", wid2),
  );
  render(<DashboardTrackCard data={null} />);
  const select = await screen.findByLabelText("Primary academic track");
  expect(screen.getByRole("button", { name: "Set as Primary" })).toBeDisabled();
  fireEvent.change(select, { target: { value: other } });
  fireEvent.click(screen.getByRole("button", { name: "Set as Primary" }));
  await screen.findByText("Primary track selected.");
  expect(screen.getByRole("heading", { name: "Tenure Plan" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Change Track" }));
  fireEvent.change(screen.getByLabelText("Workspace"), {
    target: { value: wid2 },
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Set as Primary" }),
  );
  await screen.findByRole("heading", { name: "Cross Workspace" });
  expect(primary?.workspaceId).toBe(wid2);
  expect(fetcher.mock.calls.some((c) => c[0].includes("/selection"))).toBe(
    false,
  );
});
it("keeps the existing card on failure and allows retry", async () => {
  tracks.push(make(other, "Replacement"));
  const data = dashboardTrackData(tracks[0]);
  render(<DashboardTrackCard data={data} />);
  expect(fetcher).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Change Track" }));
  fireEvent.change(await screen.findByLabelText("Primary academic track"), {
    target: { value: other },
  });
  patchFailure = true;
  fireEvent.click(screen.getByRole("button", { name: "Set as Primary" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("heading", { name: tracks[0].name })).toBeVisible();
  expect(screen.queryByText("Primary track selected.")).not.toBeInTheDocument();
  patchFailure = false;
  fireEvent.click(screen.getByRole("button", { name: "Set as Primary" }));
  await screen.findByRole("heading", { name: "Replacement" });
});
it("prevents duplicate writes and success before persistence resolves", async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  const original = fetcher.getMockImplementation()!;
  fetcher.mockImplementation(async (u, o) => {
    if (o?.method === "PATCH") await gate;
    return original(u, o);
  });
  render(<DashboardTrackCard data={null} />);
  const button = await screen.findByRole("button", { name: "Set as Primary" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  expect(
    screen.queryByRole("link", { name: "Open Track" }),
  ).not.toBeInTheDocument();
  release();
  await screen.findByRole("link", { name: "Open Track" });
  expect(
    fetcher.mock.calls.filter((c) => c[1]?.method === "PATCH"),
  ).toHaveLength(1);
});
it("retries confirmation without repeating the committed preference write", async () => {
  confirmationFailure = true;
  render(<DashboardTrackCard data={null} />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Set as Primary" }),
  );
  await screen.findByRole("button", { name: "Retry confirmation" });
  expect(primary?.trackId).toBe(tid);
  confirmationFailure = false;
  fireEvent.click(screen.getByRole("button", { name: "Retry confirmation" }));
  await screen.findByRole("link", { name: "Open Track" });
  expect(
    fetcher.mock.calls.filter((c) => c[1]?.method === "PATCH"),
  ).toHaveLength(1);
});
it("does not offer archived tracks and distinguishes inaccessible choices from absence", async () => {
  tracks[0].archived = true;
  render(<DashboardTrackCard data={null} />);
  await screen.findByRole("link", { name: "Create Academic Track" });
  expect(
    screen.queryByRole("button", { name: "Set as Primary" }),
  ).not.toBeInTheDocument();
  cleanup();
  listFailure = true;
  render(<DashboardTrackCard data={null} />);
  await screen.findByRole("alert");
  expect(
    screen.queryByRole("link", { name: "Create Academic Track" }),
  ).not.toBeInTheDocument();
  listFailure = false;
  fireEvent.click(screen.getByRole("button", { name: "Retry tracks" }));
  await screen.findByRole("link", { name: "Create Academic Track" });
});
it("handles Strict Mode loading and paginated choices without claiming the only track prematurely", async () => {
  cursor = "next";
  render(
    <StrictMode>
      <DashboardTrackCard data={null} />
    </StrictMode>,
  );
  await screen.findByLabelText("Primary academic track");
  expect(
    screen.getByRole("button", { name: "Load more tracks" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Load more tracks" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Load more tracks" }),
    ).not.toBeInTheDocument(),
  );
  expect(screen.getByRole("button", { name: "Set as Primary" })).toBeEnabled();
});
it("shows the authoritative winner of concurrent selection", async () => {
  tracks.push(make(other, "Concurrent choice"));
  const original = fetcher.getMockImplementation()!;
  fetcher.mockImplementation(async (u, o) => {
    const result = await original(u, o);
    if (o?.method === "PATCH") primary = { workspaceId: wid, trackId: other };
    return result;
  });
  render(<DashboardTrackCard data={null} />);
  fireEvent.change(await screen.findByLabelText("Primary academic track"), {
    target: { value: tid },
  });
  fireEvent.click(screen.getByRole("button", { name: "Set as Primary" }));
  await screen.findByRole("heading", { name: "Concurrent choice" });
  expect(screen.getByRole("status")).toHaveTextContent(
    "changed during selection",
  );
});

it("handles a track becoming unavailable between save and read-back without claiming success", async () => {
  const original = fetcher.getMockImplementation()!;
  fetcher.mockImplementation(async (url, options) => {
    const result = await original(url, options);
    if (options?.method === "PATCH") tracks[0].archived = true;
    return result;
  });
  render(<DashboardTrackCard data={null} />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Set as Primary" }),
  );
  await screen.findByText(
    "This primary track is no longer available. Choose another track.",
  );
  expect(
    screen.queryByRole("link", { name: "Open Track" }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText("Primary track selected.")).not.toBeInTheDocument();
});

it("groups secondary Change Track with primary Open Track and keeps routine success out of the visible layout", async () => {
  render(<DashboardTrackCard data={dashboardTrackData(tracks[0])} />);
  const group = screen.getByRole("group", { name: "Track actions" });
  const change = screen.getByRole("button", { name: "Change Track" });
  const open = screen.getByRole("link", { name: "Open Track" });
  expect(group).toContainElement(change);
  expect(group).toContainElement(open);
  expect(change).toHaveClass("button-secondary");
  expect(open).toHaveClass("button-primary");
  fireEvent.click(change);
  fireEvent.click(
    await screen.findByRole("button", { name: "Set as Primary" }),
  );
  await screen.findByRole("link", { name: "Open Track" });
  expect(screen.getByRole("status")).toHaveClass(
    "dashboard-track-announcement",
  );
});
