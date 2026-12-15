// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { AcademicTracks } from "@/features/academic-tracks/academic-tracks";
import { TrackDetail } from "@/features/academic-tracks/track-views";
import { instantiateTrackTemplate } from "@/schemas/academic-track-templates";
import {
  trackMetadataSchema,
  trackInputSchema,
  milestoneFieldsSchema,
  trackProgress,
  type AcademicTrack,
  type TrackInput,
} from "@/schemas/academic-track";
const state = vi.hoisted(() => ({
  workspace: null as unknown,
  toast: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("next/link", () => ({
  default: ({ children, ...props }: React.ComponentProps<"a">) => (
    <a {...props}>{children}</a>
  ),
}));
vi.mock("@/features/workspaces/workspace-context", async (original) => ({
  ...(await original<object>()),
  useAcademicWorkspaces: () => state.workspace,
}));
vi.mock("@/components/shared/toast-provider", () => ({
  useToast: () => ({ success: state.toast, error: state.toast }),
}));
const wid = "W".repeat(20),
  tid = "T".repeat(20),
  other = "B".repeat(20);
let tracks: Map<string, AcademicTrack>,
  primary: { workspaceId: string; trackId: string } | null,
  fetcher: ReturnType<typeof vi.fn>,
  fail: string,
  sequence: number;
const newId = () => String(++sequence).padStart(20, "0");
function model(
  id = tid,
  name = "PhD Plan",
  template: "phd_completion" | "blank" = "phd_completion",
): AcademicTrack {
  const fields = instantiateTrackTemplate(
    { id: template, version: 1 },
    trackMetadataSchema.parse({
      name,
      type: "phd_completion",
      description: "My academic goals",
    }),
    newId,
  );
  return fromFields(id, fields, { id: template, version: 1 });
}
function fromFields(
  id: string,
  fields: TrackInput,
  template: AcademicTrack["template"],
): AcademicTrack {
  return {
    ...fields,
    id,
    workspaceId: wid,
    ownerUid: "synthetic",
    schemaVersion: 1,
    revision: 1,
    archived: false,
    template,
    createdAt: "2026-11-01T12:00:00Z",
    updatedAt: "2026-11-01T12:00:00Z",
    milestones: fields.milestones.map((m) => ({
      ...m,
      completionProvenance: "user_reported",
      institutionalProvenance: "user_reported",
      completionReportedAt: null,
      institutionalReportedAt: null,
      createdAt: "2026-11-01T12:00:00Z",
      updatedAt: "2026-11-01T12:00:00Z",
    })),
  };
}
const response = (data: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => data,
});
beforeEach(() => {
  vi.clearAllMocks();
  sequence = 0;
  primary = null;
  fail = "";
  history.replaceState({}, "", "/academic-tracks");
  state.workspace = {
    selected: { id: wid, name: "Tenure", type: "tenure" },
    loading: false,
    error: "",
    select: vi.fn().mockResolvedValue(undefined),
  };
  tracks = new Map([
    [tid, model()],
    [other, model(other, "Blank Plan", "blank")],
  ]);
  tracks.get(other)!.archived = true;
  fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    const parsed = new URL(url, "https://local.invalid"),
      body = options?.body ? JSON.parse(String(options.body)) : null;
    if (parsed.pathname.endsWith("/tracks/current")) {
      if (fail === "current")
        return response({ error: "Workspace track unavailable." }, 503);
      const active = [...tracks.values()].filter((t) => !t.archived);
      return response(
        active.length > 1
          ? { state: "conflict", track: null }
          : {
              state: active.length ? "current" : "none",
              track: active[0] ?? null,
            },
      );
    }
    if (parsed.pathname.endsWith("/tracks") && options?.method === "POST") {
      if (fail === "create")
        return response(
          {
            error:
              "Creation could not be confirmed. Retry using the same identity.",
          },
          503,
        );
      const fields = instantiateTrackTemplate(
          body.template,
          body.fields,
          newId,
        ),
        track = fromFields(body.creationId, fields, body.template);
      tracks.set(track.id, track);
      return response({ id: track.id }, 201);
    }
    if (parsed.pathname.endsWith("/tracks")) {
      if (fail === "list")
        return response(
          { error: "Please sign in to access academic tracks." },
          401,
        );
      const filter = parsed.searchParams.get("archived");
      return response({
        tracks: [...tracks.values()]
          .filter(
            (t) =>
              filter === "all" ||
              (filter === "archived" ? t.archived : !t.archived),
          )
          .map((t) => {
            const { milestones, phases, ...metadata } = t;
            return {
              ...metadata,
              milestoneCount: milestones.length,
              phaseCount: phases.length,
              progress: trackProgress(milestones, t.archived),
            };
          }),
        nextCursor: null,
      });
    }
    const id = parsed.pathname.split("/").at(-1)!,
      track = tracks.get(id);
    if (!track) return response({ error: "Track unavailable." }, 404);
    if (options?.method === "PATCH") {
      if (fail === "gone")
        return response({ error: "Track unavailable." }, 404);
      if (fail === "save" || fail === "conflict")
        return response(
          {
            error:
              fail === "conflict"
                ? "This track changed elsewhere. Reload and review before saving."
                : "Unable to save; your draft is retained.",
          },
          fail === "conflict" ? 409 : 503,
        );
      if (body.revision !== track.revision)
        return response({ error: "This track changed elsewhere." }, 409);
      if (body.action === "archive") {
        track.archived = body.archived;
        if (primary?.trackId === id && track.archived) primary = null;
      }
      if (body.action === "edit") {
        const fields = trackInputSchema.parse(body.fields);
        Object.assign(track, fromFields(id, fields, track.template), {
          revision: body.revision,
        });
      }
      let milestoneId = body.milestoneId;
      if (body.action === "milestone-save") {
        const fields = milestoneFieldsSchema.parse(body.fields);
        milestoneId ??= newId();
        const old = track.milestones.find((m) => m.id === milestoneId);
        const item = {
          ...fields,
          id: milestoneId,
          completionProvenance: "user_reported" as const,
          institutionalProvenance: "user_reported" as const,
          completionReportedAt: null,
          institutionalReportedAt: null,
          createdAt: old?.createdAt ?? track.createdAt,
          updatedAt: track.updatedAt,
        };
        if (old)
          track.milestones = track.milestones.map((m) =>
            m.id === milestoneId ? item : m,
          );
        else track.milestones.push(item);
      }
      if (body.action === "milestone-remove")
        track.milestones = track.milestones.filter(
          (m) => m.id !== body.milestoneId,
        );
      if (body.action === "milestone-reorder")
        track.milestones = body.milestoneIds.map((mid: string) =>
          track.milestones.find((m) => m.id === mid)!,
        );
      track.revision++;
      return response({ id, ...(milestoneId ? { milestoneId } : {}) });
    }
    return response(structuredClone(track));
  });
  vi.stubGlobal("fetch", fetcher);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
});
afterEach(() => {
  localStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key: null }));
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
async function openTrack() {
  fireEvent.click(
    await screen.findByRole("button", { name: /PhD Plan My academic goals/ }),
  );
  await screen.findByRole("heading", { name: "PhD Plan", level: 2 });
}
async function openMilestone() {
  await openTrack();
  fireEvent.click(await screen.findByRole("button", { name: "Coursework" }));
  return screen.findByRole("complementary", { name: "Coursework" });
}
async function createPanel() {
  const buttons = await screen.findAllByRole("button", {
    name: "Create Track",
  });
  fireEvent.click(buttons[0]);
  return screen.findByRole("complementary", { name: "Select a Template" });
}
const patchCalls = () =>
  fetcher.mock.calls.filter(([, options]) => options?.method === "PATCH");

it("renders real overview progress, no-milestone states and the three separate creation/detail experiences", async () => {
  for (const track of tracks.values()) track.archived = true;
  render(<AcademicTracks />);
  await screen.findByRole("table", {
    name: "Academic tracks in this workspace",
  });
  expect(screen.getByText("Progress (Self-Reported)")).toBeVisible();
  expect(
    screen.getAllByText("Archived", { exact: true }).length,
  ).toBeGreaterThan(0);
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  const panel = await createPanel();
  expect(
    within(panel).getByRole("radio", { name: /PhD Completion/ }),
  ).toBeChecked();
  expect(within(panel).getAllByRole("radio")).toHaveLength(4);
  expect(within(panel).getByText(/15 initial milestones/)).toBeVisible();
  expect(within(panel).getByText(/18 initial milestones/)).toBeVisible();
  expect(within(panel).getByText(/14 initial milestones/)).toBeVisible();
  fireEvent.click(within(panel).getByRole("button", { name: "Continue" }));
  const form = await screen.findByRole("complementary", {
    name: "Configure Track",
  });
  expect(within(form).getByLabelText("Track name *")).toHaveValue(
    "PhD Completion",
  );
  fireEvent.change(within(form).getByLabelText("Track name *"), {
    target: { value: "My doctorate" },
  });
  fireEvent.click(within(form).getByRole("button", { name: "Create Track" }));
  await screen.findByRole("heading", { name: "My doctorate", level: 2 });
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  expect(screen.getByText("0 of 15 milestones completed")).toBeVisible();
  expect(tracks.size).toBe(3);
});
it("supports Start Blank, retains failed creation fields and reuses the stable creation identity", async () => {
  tracks.clear();
  render(<AcademicTracks />);
  const panel = await createPanel();
  fireEvent.click(within(panel).getByRole("radio", { name: /Start Blank/ }));
  fireEvent.click(within(panel).getByRole("button", { name: "Continue" }));
  const form = await screen.findByRole("complementary", {
    name: "Configure Track",
  });
  fireEvent.change(within(form).getByLabelText("Track name *"), {
    target: { value: "Independent goals" },
  });
  fail = "create";
  fireEvent.click(within(form).getByRole("button", { name: "Create Track" }));
  await screen.findByText(/Creation could not be confirmed/);
  expect(within(form).getByLabelText("Track name *")).toHaveValue(
    "Independent goals",
  );
  fail = "";
  fireEvent.click(within(form).getByRole("button", { name: "Create Track" }));
  await screen.findByRole("heading", { name: "Independent goals", level: 2 });
  expect(screen.getByText("No milestones yet")).toBeVisible();
  expect(
    within(screen.getByRole("region", { name: "Selected track" })).queryByRole(
      "progressbar",
    ),
  ).not.toBeInTheDocument();
  const creates = fetcher.mock.calls
    .filter(([, options]) => options?.method === "POST")
    .map(([, options]) => JSON.parse(options.body));
  expect(creates).toHaveLength(2);
  expect(creates[0].creationId).toBe(creates[1].creationId);
  expect(creates[0].template.id).toBe("blank");
});
it("groups actual milestones, supports native phase collapse and independent institutional decisions", async () => {
  render(<AcademicTracks />);
  const panel = await openMilestone();
  fireEvent.change(
    within(panel).getByLabelText("Institutional Status (User Reported)"),
    { target: { value: "accepted" } },
  );
  fireEvent.change(
    within(panel).getByLabelText("Reviewing Institution / Body"),
    { target: { value: "Graduate School" } },
  );
  fireEvent.change(within(panel).getByLabelText("Decision notes"), {
    target: { value: "External acceptance" },
  });
  fireEvent.click(within(panel).getByRole("button", { name: "Save Changes" }));
  await within(panel).findByText("Changes saved.");
  expect(tracks.get(tid)!.milestones[0]).toMatchObject({
    institutionalStatus: "accepted",
    completionStatus: "not_completed",
    reviewingBody: "Graduate School",
  });
  expect(
    screen.getByRole("progressbar", { name: "Self-reported track completion" }),
  ).toHaveAttribute("aria-valuenow", "0");
  fireEvent.click(within(panel).getByRole("radio", { name: "Completed" }));
  fireEvent.click(within(panel).getByRole("button", { name: "Save Changes" }));
  await waitFor(() => expect(tracks.get(tid)!.revision).toBe(3));
  expect(tracks.get(tid)!.milestones[0].institutionalStatus).toBe("accepted");
  await waitFor(() =>
    expect(
      screen.getByRole("progressbar", {
        name: "Self-reported track completion",
      }),
    ).toHaveAttribute("aria-valuenow", "20"),
  );
  const sent = JSON.parse(patchCalls()[0][1].body).fields;
  expect(sent).not.toHaveProperty("institutionalProvenance");
  expect(sent).not.toHaveProperty("ownerUid");
  expect(sent).not.toHaveProperty("completionReportedAt");
});
it("creates a milestone and updates the same ID on a second save instead of duplicating it", async () => {
  render(<AcademicTracks />);
  await openTrack();
  fireEvent.click(screen.getByRole("button", { name: "Add Milestone" }));
  const panel = await screen.findByRole("complementary", {
    name: "New Milestone",
  });
  fireEvent.change(within(panel).getByLabelText("Title *"), {
    target: { value: "Original contribution" },
  });
  fireEvent.click(within(panel).getByRole("button", { name: "Save Changes" }));
  await within(panel).findByText("Changes saved.");
  expect(tracks.get(tid)!.milestones).toHaveLength(6);
  const id = tracks.get(tid)!.milestones.at(-1)!.id;
  fireEvent.change(within(panel).getByLabelText("Title *"), {
    target: { value: "Revised contribution" },
  });
  fireEvent.click(within(panel).getByRole("button", { name: "Save Changes" }));
  await waitFor(() =>
    expect(tracks.get(tid)!.milestones.at(-1)!.title).toBe(
      "Revised contribution",
    ),
  );
  expect(tracks.get(tid)!.milestones).toHaveLength(6);
  expect(tracks.get(tid)!.milestones.at(-1)!.id).toBe(id);
});
it("keeps a dirty draft on Keep Editing, then saves before completing the pending milestone selection", async () => {
  render(<AcademicTracks />);
  const panel = await openMilestone();
  fireEvent.change(within(panel).getByLabelText("Title *"), {
    target: { value: "My unsaved title" },
  });
  const group = screen
    .getByText("Candidacy", { selector: "strong" })
    .closest("details")!;
  fireEvent.click(group.querySelector("summary")!);
  fireEvent.click(screen.getByRole("button", { name: "Candidacy" }));
  await screen.findByRole("button", { name: "Keep Editing" });
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(within(panel).getByLabelText("Title *")).toHaveValue(
    "My unsaved title",
  );
  fireEvent.click(screen.getByRole("button", { name: "Candidacy" }));
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Save & Exit",
    }),
  );
  await screen.findByRole("complementary", { name: "Candidacy" });
  expect(tracks.get(tid)!.milestones[0].title).toBe("My unsaved title");
});
it("preserves validation/conflict drafts and only reloads after explicit discard", async () => {
  render(<AcademicTracks />);
  const panel = await openMilestone();
  fireEvent.change(within(panel).getByLabelText("Title *"), {
    target: { value: "" },
  });
  fireEvent.click(within(panel).getByRole("button", { name: "Save Changes" }));
  await within(panel).findByRole("alert");
  expect(patchCalls()).toHaveLength(0);
  fireEvent.change(within(panel).getByLabelText("Title *"), {
    target: { value: "Retain this work" },
  });
  fail = "conflict";
  fireEvent.click(within(panel).getByRole("button", { name: "Save Changes" }));
  await within(panel).findByText(/changed elsewhere/);
  expect(within(panel).getByLabelText("Title *")).toHaveValue(
    "Retain this work",
  );
  expect(patchCalls()).toHaveLength(1);
  fireEvent.click(
    within(panel).getByRole("button", { name: "Reload current data" }),
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Discard Changes" }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument(),
  );
  expect(patchCalls()).toHaveLength(1);
});
it("confirms milestone deletion and preserves all remaining IDs", async () => {
  render(<AcademicTracks />);
  const panel = await openMilestone(),
    ids = tracks
      .get(tid)!
      .milestones.slice(1)
      .map((m) => m.id);
  fireEvent.click(
    within(panel).getByRole("button", { name: "Delete Milestone" }),
  );
  const dialog = await screen.findByRole("dialog");
  expect(
    within(dialog).getByText(/History and linked resources are preserved/),
  ).toBeVisible();
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Delete Milestone" }),
  );
  await waitFor(() => expect(tracks.get(tid)!.milestones).toHaveLength(4));
  expect(tracks.get(tid)!.milestones.map((m) => m.id)).toEqual(ids);
});
it("edits track metadata and custom phases without losing canonical milestone references", async () => {
  const before = tracks.get(tid)!;
  before.milestones[0].relatedRecords = [
    { type: "academicRecord", id: "A".repeat(20) },
  ];
  render(<AcademicTracks />);
  await openTrack();
  fireEvent.click(
    within(screen.getByRole("region", { name: "Selected track" })).getByRole(
      "button",
      { name: "Edit Track" },
    ),
  );
  const panel = await screen.findByRole("complementary", {
    name: "Edit Track",
  });
  fireEvent.change(within(panel).getByLabelText("Track name *"), {
    target: { value: "My custom track" },
  });
  fireEvent.change(within(panel).getByLabelText("Phase 1 name"), {
    target: { value: "Foundations" },
  });
  fireEvent.change(within(panel).getByLabelText("New phase name"), {
    target: { value: "Custom phase" },
  });
  fireEvent.click(within(panel).getByRole("button", { name: "Add Phase" }));
  fireEvent.click(within(panel).getByRole("button", { name: "Save Changes" }));
  await within(panel).findByText("Changes saved.");
  expect(tracks.get(tid)!.phases.at(-1)!.name).toBe("Custom phase");
  expect(tracks.get(tid)!.milestones[0].relatedRecords).toEqual(
    before.milestones[0].relatedRecords,
  );
});
it("archives explicitly, filters history and restores the workspace current track", async () => {
  render(<AcademicTracks />);
  await screen.findByRole("button", { name: /PhD Plan My academic goals/ });
  fireEvent.click(screen.getByLabelText("More actions for PhD Plan"));
  fireEvent.click(
    within(
      screen.getByLabelText("More actions for PhD Plan").closest("details")!,
    ).getByRole("button", { name: "Archive Track" }),
  );
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Archive Track" }),
  );
  await waitFor(() => expect(tracks.get(tid)!.archived).toBe(true));
  expect(primary).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "Active" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: /PhD Plan My academic goals/ }),
    ).not.toBeInTheDocument(),
  );
  fireEvent.click(screen.getByRole("radio", { name: "Archived" }));
  await screen.findByRole("button", { name: /PhD Plan My academic goals/ });
  fireEvent.click(screen.getByLabelText("More actions for PhD Plan"));
  fireEvent.click(
    within(
      screen.getByLabelText("More actions for PhD Plan").closest("details")!,
    ).getByRole("button", { name: "Restore Track" }),
  );
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Restore Track",
    }),
  );
  await waitFor(() => expect(tracks.get(tid)!.archived).toBe(false));
  expect(primary).toBeNull();
});
it("opens direct track links, rejects malformed targets and requires explicit cross-workspace switching", async () => {
  history.replaceState(
    {},
    "",
    `/academic-tracks?workspace=${wid}&track=${tid}`,
  );
  const view = render(<AcademicTracks />);
  await screen.findByRole("heading", { name: "PhD Plan", level: 2 });
  view.unmount();
  history.replaceState({}, "", "/academic-tracks?workspace=bad");
  fetcher.mockClear();
  render(<AcademicTracks />);
  await screen.findByRole("alert");
  expect(fetcher).not.toHaveBeenCalled();
  cleanup();
  history.replaceState(
    {},
    "",
    `/academic-tracks?workspace=${other}&track=${tid}`,
  );
  render(<AcademicTracks />);
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Switch workspace to open track",
    }),
  );
  expect(
    (state.workspace as { select: ReturnType<typeof vi.fn> }).select,
  ).toHaveBeenCalledWith(other);
});
it("does not render an empty list on an authorization failure", async () => {
  fail = "list";
  render(<AcademicTracks />);
  await screen.findByText("Please sign in to access academic tracks.");
  expect(screen.queryByText("No tracks in this view")).not.toBeInTheDocument();
});
it("disables milestone creation at the configured limit and shows archived tracks read-only", () => {
  const track = tracks.get(tid)!;
  track.milestones = Array.from({ length: 50 }, (_, i) => ({
    ...track.milestones[0],
    id: String(i).padStart(20, "0"),
    title: `Milestone ${i}`,
  }));
  const callbacks = {
    onMilestone: vi.fn(),
    onAdd: vi.fn(),
    onComplete: vi.fn(),
    onMove: vi.fn(),
    onDelete: vi.fn(),
    onEdit: vi.fn(),
    onPrimary: vi.fn(),
    onArchive: vi.fn(),
  };
  const view = render(
    <TrackDetail
      track={track}
      workspaceName="Tenure"
      current={false}
      busy={false}
      {...callbacks}
    />,
  );
  expect(screen.getByRole("button", { name: "Add Milestone" })).toBeDisabled();
  view.rerender(
    <TrackDetail
      track={{ ...track, archived: true }}
      workspaceName="Tenure"
      current={false}
      busy={false}
      {...callbacks}
    />,
  );
  expect(
    screen.queryByRole("button", { name: "Add Milestone" }),
  ).not.toBeInTheDocument();
  expect(screen.getAllByRole("checkbox")[0]).toBeDisabled();
});

it("reorders stable milestones within a phase and moves them to another phase through editing", async () => {
  const track = tracks.get(tid)!;
  track.milestones[1].phaseId = track.phases[0].id;
  const first = track.milestones[0].id,
    second = track.milestones[1].id;
  render(<AcademicTracks />);
  await openTrack();
  fireEvent.click(screen.getByLabelText("More actions for Candidacy"));
  const menu = screen
    .getByLabelText("More actions for Candidacy")
    .closest("details")!;
  fireEvent.click(
    within(menu).getByRole("button", { name: "Move up in phase" }),
  );
  await waitFor(() => expect(tracks.get(tid)!.milestones[0].id).toBe(second));
  expect(tracks.get(tid)!.milestones[1].id).toBe(first);
  fireEvent.click(screen.getByRole("button", { name: "Coursework" }));
  const panel = await screen.findByRole("complementary", {
    name: "Coursework",
  });
  fireEvent.change(within(panel).getByLabelText("Phase / Group"), {
    target: { value: track.phases[2].id },
  });
  fireEvent.click(within(panel).getByRole("button", { name: "Save Changes" }));
  await within(panel).findByText("Changes saved.");
  expect(tracks.get(tid)!.milestones.find((m) => m.id === first)!.phaseId).toBe(
    track.phases[2].id,
  );
});
it("guards browser Back and restores the detail with Forward after discarding a draft", async () => {
  render(<AcademicTracks />);
  const panel = await openMilestone();
  fireEvent.change(within(panel).getByLabelText("Title *"), {
    target: { value: "Back-safe draft" },
  });
  history.back();
  const dialog = await screen.findByRole("dialog");
  fireEvent.click(within(dialog).getByRole("button", { name: "Keep Editing" }));
  expect(within(panel).getByLabelText("Title *")).toHaveValue(
    "Back-safe draft",
  );
  // The shared guard restores history asynchronously before accepting another Back.
  await waitFor(() => expect(location.search).toContain(`track=${tid}`));
  history.back();
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Discard Changes",
    }),
  );
  await waitFor(() =>
    expect(new URLSearchParams(location.search).has("track")).toBe(false),
  );
  await screen.findByRole("heading", { name: "Academic Tracks", level: 1 });
  history.forward();
  await screen.findByRole("heading", { name: "PhD Plan", level: 2 });
  expect(tracks.get(tid)!.milestones[0].title).toBe("Coursework");
});
it("preserves the draft when Save & Exit fails and completes the pending selection after retry", async () => {
  render(<AcademicTracks />);
  const panel = await openMilestone();
  fireEvent.change(within(panel).getByLabelText("Title *"), {
    target: { value: "Retry safely" },
  });
  fireEvent.click(
    screen
      .getByText("Candidacy", { selector: "strong" })
      .closest("details")!
      .querySelector("summary")!,
  );
  fireEvent.click(screen.getByRole("button", { name: "Candidacy" }));
  const dialog = await screen.findByRole("dialog");
  fail = "save";
  fireEvent.click(within(dialog).getByRole("button", { name: "Save & Exit" }));
  await within(dialog).findByRole("alert");
  expect(
    screen.getByRole("complementary", { name: "Coursework" }),
  ).toBeInTheDocument();
  fail = "";
  fireEvent.click(within(dialog).getByRole("button", { name: "Save & Exit" }));
  await screen.findByRole("complementary", { name: "Candidacy" });
  expect(tracks.get(tid)!.milestones[0].title).toBe("Retry safely");
});
it("reports current-track read failure without permitting duplicate creation", async () => {
  fail = "current";
  render(<AcademicTracks />);
  await screen.findByText("Workspace track unavailable.");
  expect(screen.getByRole("button", { name: "Create Track" })).toBeDisabled();
  expect(fetcher.mock.calls.some(([url]) => url.includes("/primary"))).toBe(
    false,
  );
});

it("preserves a pending archive after Save & Exit without using the pre-save revision", async () => {
  render(<AcademicTracks />);
  const panel = await openMilestone();
  fireEvent.change(within(panel).getByLabelText("Title *"), {
    target: { value: "Save before archiving" },
  });
  const trackMenu = screen
    .getByLabelText("More actions for PhD Plan")
    .closest("details")!;
  fireEvent.click(screen.getByLabelText("More actions for PhD Plan"));
  fireEvent.click(
    within(trackMenu).getByRole("button", { name: "Archive Track" }),
  );
  fireEvent.click(
    within(await screen.findByRole("dialog")).getByRole("button", {
      name: "Save & Exit",
    }),
  );
  await screen.findByRole("heading", { name: "Archive this track?" });
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Archive Track",
    }),
  );
  await waitFor(() => expect(tracks.get(tid)!.archived).toBe(true));
  expect(tracks.get(tid)!.milestones[0].title).toBe("Save before archiving");
});

it("keeps overview and selected detail together, highlights selection and remembers collapse without server writes", async () => {
  const view = render(<AcademicTracks />);
  await openTrack();
  expect(screen.getByRole("table")).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "PhD Plan", level: 2 }),
  ).toBeVisible();
  expect(
    screen
      .getByRole("button", { name: /PhD Plan My academic goals/ })
      .closest("tr"),
  ).toHaveClass("is-selected");
  fireEvent.click(screen.getByRole("button", { name: "Track history" }));
  expect(
    screen.getByRole("heading", { name: "Workspace Track & History" }),
  ).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Collapse Track List" }));
  expect(
    screen.getByRole("button", { name: "Expand Track List" }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.getByText(/Selected track:/)).toHaveTextContent("PhD Plan");
  expect(
    screen.getByRole("heading", { name: "PhD Plan", level: 2 }),
  ).toBeVisible();
  expect(patchCalls()).toHaveLength(0);
  view.unmount();
  render(<AcademicTracks />);
  await screen.findByRole("heading", { name: "PhD Plan", level: 2 });
  expect(
    screen.getByRole("button", { name: "Expand Track List" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Expand Track List" }));
  fireEvent.click(
    screen.getByRole("button", { name: /Blank Plan My academic goals/ }),
  );
  await screen.findByRole("heading", { name: "Blank Plan", level: 2 });
  expect(screen.getByRole("table")).toBeVisible();
  expect(screen.getByText("No milestones yet")).toBeVisible();
});
it("separates row/title editing, overflow-menu selection and the completion checkbox", async () => {
  render(<AcademicTracks />);
  await openTrack();
  const row = screen.getByRole("button", { name: "Coursework" }).closest("li")!;
  fireEvent.click(within(row).getByText("No target date"));
  let editor = await screen.findByRole("complementary", { name: "Coursework" });
  expect(within(editor).getByLabelText("Description")).toHaveValue(
    tracks.get(tid)!.milestones[0].description,
  );
  fireEvent.click(within(editor).getByRole("button", { name: "Discard" }));
  const menu = within(row)
    .getByLabelText("More actions for Coursework")
    .closest("details")!;
  fireEvent.click(within(row).getByLabelText("More actions for Coursework"));
  expect(menu).toHaveAttribute("open");
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  fireEvent.click(within(menu).getByRole("button", { name: "Edit Milestone" }));
  editor = await screen.findByRole("complementary", { name: "Coursework" });
  expect(menu).not.toHaveAttribute("open");
  fireEvent.click(within(editor).getByRole("button", { name: "Discard" }));
  fireEvent.click(within(row).getByRole("checkbox"));
  await waitFor(() =>
    expect(tracks.get(tid)!.milestones[0].completionStatus).toBe("completed"),
  );
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
});
it.each(["completed", "accepted", "manual", "no-date"])(
  "opens the full editor for %s milestones",
  async (kind) => {
    const milestone = tracks.get(tid)!.milestones[0];
    if (kind === "completed") milestone.completionStatus = "completed";
    if (kind === "accepted") milestone.institutionalStatus = "accepted";
    if (kind === "manual") milestone.title = "Manually added goal";
    render(<AcademicTracks />);
    await openTrack();
    fireEvent.click(screen.getByRole("button", { name: milestone.title }));
    const editor = await screen.findByRole("complementary", {
      name: milestone.title,
    });
    expect(within(editor).getByLabelText("Title *")).toHaveValue(
      milestone.title,
    );
    expect(
      within(editor).getByLabelText("Institutional Status (User Reported)"),
    ).toHaveValue(milestone.institutionalStatus);
    expect(within(editor).getByLabelText("Title *")).toBeEnabled();
  },
);
it("saves description, dates and institutional details then reopens them from independent service responses", async () => {
  render(<AcademicTracks />);
  let editor = await openMilestone();
  for (const [label, value] of [
    ["Description", "Reopen this saved description"],
    ["Target date", "2027-04-01"],
    ["Decision date", "2026-11-03"],
    ["Reviewing Institution / Body", "External committee"],
    ["Decision notes", "User-entered external acceptance"],
  ])
    fireEvent.change(within(editor).getByLabelText(label), {
      target: { value },
    });
  fireEvent.change(
    within(editor).getByLabelText("Institutional Status (User Reported)"),
    { target: { value: "accepted" } },
  );
  fireEvent.click(within(editor).getByRole("button", { name: "Save & Exit" }));
  await waitFor(() =>
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Coursework" }));
  editor = await screen.findByRole("complementary", { name: "Coursework" });
  expect(within(editor).getByLabelText("Description")).toHaveValue(
    "Reopen this saved description",
  );
  expect(within(editor).getByLabelText("Target date")).toHaveValue(
    "2027-04-01",
  );
  expect(within(editor).getByLabelText("Decision notes")).toHaveValue(
    "User-entered external acceptance",
  );
  expect(
    within(editor).getByRole("radio", { name: "Not Completed" }),
  ).toBeChecked();
});

it("keeps an explicit deep-link target through the workspace provider's intermediate busy render", async () => {
  history.replaceState(
    {},
    "",
    `/academic-tracks?workspace=${other}&track=${tid}`,
  );
  const view = render(<AcademicTracks />);
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Switch workspace to open track",
    }),
  );
  state.workspace = { ...(state.workspace as object), busy: true };
  view.rerender(<AcademicTracks />);
  tracks.get(tid)!.workspaceId = other;
  state.workspace = {
    ...(state.workspace as object),
    selected: { id: other, name: "Other workspace", type: "tenure" },
    busy: false,
  };
  view.rerender(<AcademicTracks />);
  await screen.findByRole("heading", { name: "PhD Plan", level: 2 });
  expect(new URLSearchParams(location.search).get("track")).toBe(tid);
  expect(screen.getByRole("table")).toBeVisible();
});
it("retains a draft read-only if the selected track becomes inaccessible", async () => {
  render(<AcademicTracks />);
  const editor = await openMilestone();
  fireEvent.change(within(editor).getByLabelText("Description"), {
    target: { value: "Retain this draft if access changes" },
  });
  fail = "gone";
  fireEvent.click(within(editor).getByRole("button", { name: "Save Changes" }));
  await within(editor).findByText("Track unavailable.");
  expect(within(editor).getByLabelText("Description")).toHaveValue(
    "Retain this draft if access changes",
  );
  expect(within(editor).getByLabelText("Title *")).toBeDisabled();
  expect(
    within(editor).queryByRole("button", { name: "Save Changes" }),
  ).not.toBeInTheDocument();
});

it("automatically opens the workspace track and retains history without a primary selector", async () => {
  render(<AcademicTracks />);
  await screen.findByRole("heading", { name: "PhD Plan", level: 2 });
  expect(
    screen.getAllByText("Current", { exact: true }).length,
  ).toBeGreaterThan(0);
  expect(screen.queryByText("Set as Primary")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Create Track" })).toBeDisabled();
  expect(fetcher.mock.calls.some(([url]) => url.includes("/primary"))).toBe(
    false,
  );
});
it("makes legacy conflicts explicit while preserving all tracks for review", async () => {
  tracks.get(other)!.archived = false;
  render(<AcademicTracks />);
  await screen.findByText(/multiple nonarchived tracks/);
  expect(screen.getByRole("button", { name: "Create Track" })).toBeDisabled();
  expect(tracks.size).toBe(2);
  expect(patchCalls()).toHaveLength(0);
});

it("opens the next unfinished milestone and excludes archived work", async () => {
  const track = tracks.get(tid)!;
  track.milestones[0].completionStatus = "completed";
  track.milestones[1].archived = true;
  render(<AcademicTracks />);
  await openTrack();
  const title = track.milestones[2].title;
  fireEvent.click(
    await screen.findByRole("button", {
      name: `Edit next milestone: ${title}`,
    }),
  );
  expect(
    await screen.findByRole("complementary", { name: title }),
  ).toBeVisible();
});
