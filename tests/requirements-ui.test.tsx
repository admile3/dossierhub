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
import {
  Requirements,
  WorkspaceRequirements,
} from "@/features/requirements/requirements";
import { RequirementEditor } from "@/features/requirements/requirement-editor";
import {
  requirementInputSchema,
  type Requirement,
} from "@/schemas/requirement";
const state = vi.hoisted(() => ({
  workspace: null as unknown,
  preview: vi.fn(),
  toast: vi.fn(),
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
vi.mock("@/features/workspaces/workspace-switcher", () => ({
  WorkspaceSwitcher: () => <button>Choose workspace</button>,
}));
vi.mock("@/components/shared/toast-provider", () => ({
  useToast: () => ({ success: state.toast, error: state.toast }),
}));
vi.mock("@/features/library/library", async () => {
  const { useImperativeHandle } = await import("react");
  return {
    Library: ({ previewRef }: { previewRef: React.Ref<unknown> }) => {
      useImperativeHandle(previewRef, () => ({ open: state.preview }));
      return null;
    },
  };
});
const wid = "W".repeat(20),
  rid = "R".repeat(20),
  tid = "T".repeat(20),
  recordId = "A".repeat(20);
let item: Requirement;
const response = (data: unknown, ok = true) => ({ ok, json: async () => data });
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.clearAllMocks();
  state.workspace = { selected: { id: wid, type: "tenure" } };
  item = {
    ...requirementInputSchema.parse({
      title: "Publish three articles",
      area: "Research",
      description: "Scholarly objectives",
      targetDate: "2026-12-31",
    }),
    id: rid,
    workspaceId: wid,
    ownerUid: "owner",
    schemaVersion: 1,
    revision: 1,
    archived: false,
    tasks: [
      {
        id: tid,
        title: "Draft article",
        description: "Write the manuscript",
        status: "complete",
        priority: "normal",
        dueDate: "2026-12-01",
      },
    ],
    relatedRecords: [{ type: "academicRecord", id: recordId }],
    resolvedRecords: [
      {
        availability: "available",
        ref: { type: "academicRecord", id: recordId },
        type: "academicRecord",
        title: "Published article",
        category: "publication",
        status: "active",
        href: `/library?record=${recordId}`,
      },
    ],
    createdAt: "2026-10-22T12:00:00Z",
    updatedAt: "2026-10-22T12:00:00Z",
  };
  fetcher = vi.fn(async (url: string, options?: RequestInit) => {
    if (options?.method === "PATCH") {
      const change = JSON.parse(options.body as string);
      if (change.action === "edit")
        item = { ...item, ...change.fields, revision: item.revision + 1 };
      if (change.action === "archive")
        item = {
          ...item,
          archived: change.archived,
          revision: item.revision + 1,
        };
      if (change.action === "task-save")
        item = {
          ...item,
          tasks: change.taskId
            ? item.tasks.map((task) =>
                task.id === change.taskId
                  ? { ...change.fields, id: task.id }
                  : task,
              )
            : [...item.tasks, { ...change.fields, id: "N".repeat(20) }],
          revision: item.revision + 1,
        };
      if (change.action === "task-delete")
        item = {
          ...item,
          tasks: item.tasks.filter((task) => task.id !== change.taskId),
          revision: item.revision + 1,
        };
      return response({ id: rid });
    }
    if (options?.method === "POST" && !url.includes("resolve")) {
      const submitted = JSON.parse(options.body as string);
      item = {
        ...item,
        ...requirementInputSchema.parse(
          Object.fromEntries(
            Object.keys(requirementInputSchema.shape)
              .filter((key) => key in submitted)
              .map((key) => [key, submitted[key]]),
          ),
        ),
        tasks: (submitted.initialTasks ?? []).map((task: object) => ({
          ...task,
          id: "N".repeat(20),
        })),
      };
      return response({ id: rid });
    }
    if (url.endsWith(`/requirements/${rid}`)) return response(item);
    if (url.includes("/api/academic-records"))
      return response({ records: [], nextCursor: null });
    return response({ requirements: [item], nextCursor: null });
  });
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
async function setup() {
  render(<WorkspaceRequirements workspaceId={wid} workspaceType="tenure" />);
  fireEvent.click(
    await screen.findByRole("button", { name: /Publish three articles/ }),
  );
  return screen.findByRole("heading", { name: item.title });
}
it("shows real counts and task progress without automatically claiming fulfillment", async () => {
  await setup();
  expect(screen.getAllByText("100%").length).toBeGreaterThan(0);
  expect(
    screen.getByRole("button", { name: "Mark requirement fulfilled" }),
  ).toBeEnabled();
  expect(screen.getByText("Publications")).toBeVisible();
  expect(
    screen.getByText("Active", { selector: ".record-badge" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: /^Published article/ }));
  expect(state.preview).toHaveBeenCalledWith(recordId);
  fireEvent.click(
    screen.getByRole("button", { name: "Mark requirement fulfilled" }),
  );
  await screen.findByRole("button", { name: "Reopen requirement" });
  fireEvent.click(screen.getByRole("button", { name: "Reopen Draft article" }));
  await screen.findByRole("button", { name: "Complete Draft article" });
  expect(item.status).toBe("fulfilled");
});
it("creates tasks and confirms deletion without losing the requirement", async () => {
  await setup();
  fireEvent.click(screen.getByRole("button", { name: "Add Task" }));
  const dialog = screen.getByRole("complementary", { name: "Task details" });
  fireEvent.change(within(dialog).getByLabelText("Title"), {
    target: { value: "Submit article" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("complementary", { name: "Task details" }),
    ).not.toBeInTheDocument(),
  );
  expect(item.tasks).toHaveLength(2);
  const task = screen
    .getByText("Submit article", { exact: true })
    .closest("li")!;
  fireEvent.click(
    within(task).getByLabelText("More actions for Submit article"),
  );
  fireEvent.click(within(task).getByRole("button", { name: "Delete" }));
  expect(item.tasks).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Delete Task" }));
  await waitFor(() => expect(item.tasks).toHaveLength(1));
  expect(item.title).toBe("Publish three articles");
});
it("archives with confirmation, filters archived items, and restores the requirement", async () => {
  await setup();
  fireEvent.click(screen.getByRole("button", { name: "Archive requirement" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  await screen.findByRole("button", { name: "Restore requirement" });
  expect(screen.getByRole("button", { name: "Add Task" })).toBeDisabled();
  fireEvent.click(screen.getByRole("tab", { name: "Requirements" }));
  fireEvent.change(screen.getByLabelText("Visibility"), {
    target: { value: "archived" },
  });
  expect(
    screen.getByRole("button", { name: /Publish three articles.*Archived/ }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Restore requirement" }));
  fireEvent.click(screen.getByRole("button", { name: "Restore" }));
  await waitFor(() => expect(item.archived).toBe(false));
});
it("supports requirement creation with custom areas and explicit priority/status", async () => {
  render(
    <WorkspaceRequirements workspaceId={wid} workspaceType="phd_defense" />,
  );
  await screen.findByRole("button", { name: /Publish three articles/ });
  fireEvent.click(screen.getByRole("button", { name: "Add Requirement" }));
  const dialog = screen.getByRole("complementary", { name: "New requirement" });
  fireEvent.change(within(dialog).getByLabelText("Title"), {
    target: { value: "Prepare defense" },
  });
  fireEvent.change(within(dialog).getByLabelText(/^Academic area/), {
    target: { value: "Committee communication" },
  });
  fireEvent.click(
    within(dialog).getByRole("option", {
      name: 'Create "Committee communication"',
    }),
  );
  fireEvent.change(within(dialog).getByLabelText("Priority"), {
    target: { value: "high" },
  });
  fireEvent.click(
    within(dialog).getByRole("button", { name: "Create Requirement" }),
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("complementary", { name: "New requirement" }),
    ).not.toBeInTheDocument(),
  );
  expect(item).toMatchObject({
    title: "Prepare defense",
    area: "Committee communication",
    priority: "high",
    status: "not_started",
  });
});
it("filters loaded requirements, exposes honest continuation and keyboard tabs", async () => {
  fetcher.mockImplementationOnce(async () =>
    response({ requirements: [item], nextCursor: "C".repeat(20) }),
  );
  render(<WorkspaceRequirements workspaceId={wid} workspaceType="tenure" />);
  await screen.findByRole("button", { name: "Load more requirements" });
  expect(
    screen.getByText(/Summaries and filters cover loaded requirements only/),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "Requirements" }));
  fireEvent.change(screen.getByLabelText("Search requirements and tasks"), {
    target: { value: "nothing matches" },
  });
  expect(
    screen.queryByRole("button", { name: /Publish three articles/ }),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Search requirements and tasks"), {
    target: { value: "Draft article" },
  });
  expect(
    screen.getByRole("button", { name: /Publish three articles/ }),
  ).toBeVisible();
  fireEvent.keyDown(screen.getByRole("tab", { name: "Overview" }), {
    key: "End",
  });
  expect(screen.getByRole("tab", { name: "Tasks" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(
    screen.queryByRole("tab", { name: "Timeline" }),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Draft article" })).toBeVisible();
});
it("does not fetch requirements without an active workspace and resets data on switching", async () => {
  state.workspace = { selected: null };
  const view = render(<Requirements />);
  expect(screen.getByText("Select an academic workspace")).toBeVisible();
  expect(fetcher).not.toHaveBeenCalled();
  state.workspace = { selected: { id: wid, type: "tenure" } };
  view.rerender(<Requirements />);
  await screen.findByRole("button", { name: /Publish three articles/ });
  fetcher.mockImplementationOnce(async () =>
    response({ requirements: [], nextCursor: null }),
  );
  state.workspace = { selected: { id: "B".repeat(20), type: "phd_defense" } };
  view.rerender(<Requirements />);
  expect(
    screen.queryByRole("button", { name: /Publish three articles/ }),
  ).not.toBeInTheDocument();
  await screen.findByText(
    "Create a requirement to start tracking academic progress.",
  );
});
it("guards editor dismissal, preserves failed drafts, and keeps the actual tag labels", async () => {
  const save = vi.fn().mockRejectedValue(Error("Try again")),
    close = vi.fn();
  const tag = {
    id: "G".repeat(20),
    name: "Research plan",
    status: "active" as const,
  };
  render(
    <RequirementEditor
      initial={{
        ...requirementInputSchema.parse({
          title: "Existing",
          area: "Research",
          tags: [tag.id],
        }),
      }}
      initialTags={[tag]}
      areas={["Research"]}
      onSave={save}
      onClose={close}
    />,
  );
  fireEvent.click(screen.getByText("Global Tags · 1 tags"));
  expect(screen.getByText("Research plan")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Changed" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(
    screen.getByRole("heading", { name: "Save your changes?" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Try again");
  expect(screen.getByLabelText("Title")).toHaveValue("Changed");
  expect(close).not.toHaveBeenCalled();
});
it("reports write-success/read-failure accurately instead of encouraging duplicate writes", async () => {
  await setup();
  fetcher
    .mockImplementationOnce(async () => response({ id: rid }))
    .mockRejectedValueOnce(Error("refresh failed"));
  fireEvent.click(
    screen.getByRole("button", { name: "Mark requirement fulfilled" }),
  );
  await screen.findByText(/Changes were saved, but could not be refreshed/);
  expect(
    screen.queryByRole("button", { name: "Mark requirement fulfilled" }),
  ).not.toBeInTheDocument();
});

it("links records using the shared picker and stable IDs, then supports unlinking", async () => {
  const original = fetcher.getMockImplementation() as (
    url: string,
    options?: RequestInit,
  ) => Promise<unknown>;
  const nextId = "B".repeat(20);
  fetcher.mockImplementation(async (url: string, options?: RequestInit) => {
    if (url.startsWith("/api/academic-records"))
      return response({
        records: [
          {
            id: nextId,
            title: "Service evidence",
            category: "service",
            status: "active",
            ownerUid: "owner",
            schemaVersion: 1,
            accomplishmentDate: "2026-10-22",
            description: "",
            organization: "",
            collaborators: [],
            tags: [],
            legacyTags: [],
            startDate: "",
            endDate: "",
            createdAt: item.createdAt,
            updatedAt: item.updatedAt,
          },
        ],
        nextCursor: null,
      });
    if (url === "/api/references/resolve")
      return response({
        availability: "available",
        ref: { type: "academicRecord", id: nextId },
        type: "academicRecord",
        title: "Service evidence",
        category: "service",
        status: "active",
        href: `/library?record=${nextId}`,
      });
    return original(url, options);
  });
  await setup();
  fireEvent.click(screen.getByRole("button", { name: "Link Records" }));
  const picker = screen.getByRole("dialog", { name: "Choose a record" });
  expect(within(picker).getByText(/link to this requirement/)).toBeVisible();
  await within(picker).findByText("Service");
  fireEvent.click(
    within(picker).getByRole("button", {
      name: "Select record Service evidence",
    }),
  );
  fireEvent.click(
    within(picker).getByRole("button", { name: /Link Selected Record/ }),
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("complementary", { name: "Task details" }),
    ).not.toBeInTheDocument(),
  );
  expect(item.relatedRecords).toContainEqual({
    type: "academicRecord",
    id: nextId,
  });
  const write = fetcher.mock.calls.find(
    ([, options]) => options?.method === "PATCH",
  );
  expect(
    JSON.stringify(JSON.parse(write![1].body).fields.relatedRecords),
  ).not.toContain("Service evidence");
  fireEvent.click(
    screen.getByRole("button", { name: "Unlink Published article" }),
  );
  await waitFor(() =>
    expect(item.relatedRecords).not.toContainEqual({
      type: "academicRecord",
      id: recordId,
    }),
  );
});

it("uses shared panel dismissal and returns focus to the originating requirement", async () => {
  render(<WorkspaceRequirements workspaceId={wid} workspaceType="tenure" />);
  const row = await screen.findByRole("button", {
    name: /Publish three articles/,
  });
  row.focus();
  fireEvent.click(row);
  const panel = await screen.findByRole("complementary", { name: item.title });
  expect(
    within(panel).getByRole("heading", { name: item.title }),
  ).toHaveFocus();
  expect(
    document.querySelector(".ui-workspace-frame.is-resizable"),
  ).not.toBeNull();
  row.focus();
  fireEvent.click(row);
  await waitFor(() =>
    expect(
      screen
        .getByRole("complementary", { name: item.title })
        .querySelector("h2"),
    ).toHaveFocus(),
  );

  fireEvent.click(
    within(screen.getByRole("complementary", { name: item.title })).getByRole(
      "button",
      { name: "Close working panel" },
    ),
  );
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  expect(row).toHaveFocus();
});

it("keeps mutation errors in the working panel and leaves fulfillment unchanged on failure", async () => {
  await setup();
  fetcher.mockImplementationOnce(async () =>
    response({ error: "Please reopen the latest revision." }, false),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Mark requirement fulfilled" }),
  );
  const panel = screen.getByRole("complementary", { name: item.title });
  expect(await within(panel).findByRole("alert")).toHaveTextContent(
    "Please reopen",
  );
  expect(
    within(panel).getByRole("button", { name: "Mark requirement fulfilled" }),
  ).toBeEnabled();
  expect(item.status).toBe("not_started");
});

it("saves requirement edits through the existing guarded editor without changing its associations", async () => {
  await setup();
  fireEvent.click(screen.getByRole("button", { name: "Edit Requirement" }));
  const editor = screen.getByRole("complementary", {
    name: "Edit requirement",
  });
  fireEvent.change(within(editor).getByLabelText("Description"), {
    target: { value: "Updated academic objective" },
  });
  fireEvent.click(within(editor).getByRole("button", { name: "Save changes" }));
  await screen.findByText("Updated academic objective");
  expect(item.relatedRecords).toEqual([
    { type: "academicRecord", id: recordId },
  ]);
  expect(item.area).toBe("Research");
});

it("prepares tasks, tags and record links without writes until the complete creation is submitted", async () => {
  const save = vi.fn().mockResolvedValue(undefined),
    close = vi.fn();
  const tag = {
    id: "G".repeat(20),
    name: "Research plan",
    status: "active" as const,
  };
  render(
    <RequirementEditor
      creating
      initial={{
        ...requirementInputSchema.parse({
          title: "Complete objective",
          area: "Research",
          tags: [tag.id],
          relatedRecords: [{ type: "academicRecord", id: recordId }],
        }),
      }}
      initialTags={[tag]}
      initialRecords={item.resolvedRecords}
      areas={["Research"]}
      onSave={save}
      onClose={close}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Add staged task" }));
  fireEvent.change(screen.getByLabelText("Task 1 title"), {
    target: { value: "Prepare evidence" },
  });
  fireEvent.change(screen.getByLabelText("Task 1 description"), {
    target: { value: "Draft a scholarly summary" },
  });
  expect(save).not.toHaveBeenCalled();
  expect(
    fetcher.mock.calls.filter(([, options]) => options?.method === "POST"),
  ).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", { name: "Create Requirement" }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0][0]).toMatchObject({
    tags: [tag.id],
    relatedRecords: [{ type: "academicRecord", id: recordId }],
  });
  expect(save.mock.calls[0][1]).toEqual([
    expect.objectContaining({
      title: "Prepare evidence",
      description: "Draft a scholarly summary",
    }),
  ]);
  expect(save.mock.calls[0][2]).toMatch(/^[a-zA-Z0-9]{20}$/);
});

it("retains a failed complete draft and reuses its creation ID on retry", async () => {
  const save = vi
    .fn()
    .mockRejectedValueOnce(Error("Network response unavailable"))
    .mockResolvedValue(undefined);
  render(
    <RequirementEditor
      creating
      initial={requirementInputSchema.parse({
        title: "Retry objective",
        area: "Research",
      })}
      areas={["Research"]}
      onSave={save}
      onClose={() => {}}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Add staged task" }));
  fireEvent.change(screen.getByLabelText("Task 1 title"), {
    target: { value: "Draft task" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create Requirement" }));
  await screen.findByText("Network response unavailable");
  expect(screen.getByLabelText("Task 1 title")).toHaveValue("Draft task");
  fireEvent.click(screen.getByRole("button", { name: "Create Requirement" }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(save.mock.calls[0][2]).toBe(save.mock.calls[1][2]);
  expect(save.mock.calls[0][1]).toEqual(save.mock.calls[1][1]);
});

it("blocks duplicate complete saves and navigation while saving", async () => {
  let finish!: () => void;
  const save = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  render(
    <RequirementEditor
      creating
      initial={requirementInputSchema.parse({
        title: "Save once",
        area: "Research",
      })}
      areas={["Research"]}
      onSave={save}
      onClose={() => {}}
    />,
  );
  const submit = screen.getByRole("button", { name: "Create Requirement" });
  fireEvent.click(submit);
  fireEvent.click(submit);
  expect(save).toHaveBeenCalledOnce();
  expect(
    screen.getByRole("button", { name: "Close working panel" }),
  ).toBeDisabled();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
  finish();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Create Requirement" }),
    ).toBeEnabled(),
  );
});

it("reports an acknowledged creation with failed refresh as saved and closes the unsaved editor", async () => {
  render(<WorkspaceRequirements workspaceId={wid} workspaceType="tenure" />);
  await screen.findByRole("button", { name: /Publish three articles/ });
  fireEvent.click(screen.getByRole("button", { name: "Add Requirement" }));
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Committed objective" },
  });
  fetcher
    .mockImplementationOnce(async () => response({ id: rid }))
    .mockRejectedValueOnce(Error("Refresh failed"));
  fireEvent.click(screen.getByRole("button", { name: "Create Requirement" }));
  await screen.findByText(
    "Requirement created. Reload requirements to view it.",
  );
  expect(
    screen.queryByRole("complementary", { name: "New requirement" }),
  ).not.toBeInTheDocument();
  expect(
    fetcher.mock.calls.filter(([, options]) => options?.method === "POST"),
  ).toHaveLength(1);
});

it("keeps Overview distinct from management filters and opens summary requirements", async () => {
  render(<WorkspaceRequirements workspaceId={wid} workspaceType="tenure" />);
  expect(
    await screen.findByRole("heading", {
      name: "Upcoming requirement deadlines",
    }),
  ).toBeVisible();
  expect(
    screen.getByRole("heading", { name: "Progress by academic area" }),
  ).toBeVisible();
  expect(
    screen.getByText("No attention items in loaded requirements."),
  ).toBeVisible();
  expect(
    screen.queryByLabelText("Search requirements and tasks"),
  ).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: /Publish three articles/ }),
  );
  await screen.findByRole("complementary", { name: item.title });
  fireEvent.click(screen.getByRole("tab", { name: "Requirements" }));
  expect(screen.getByLabelText("Search requirements and tasks")).toBeVisible();
  expect(
    screen.queryByRole("heading", { name: "Progress by academic area" }),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Priority"), {
    target: { value: "high" },
  });
  expect(
    screen.queryByRole("button", { name: /Publish three articles/ }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Overview" }));
  expect(
    screen.getByRole("button", { name: /Publish three articles/ }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "Requirements" }));
  expect(screen.getByLabelText("Priority")).toHaveValue("high");
});

it("renders saved tasks consistently and edits through the compact disclosure", async () => {
  await setup();
  const row = screen.getByText("Draft article", { exact: true }).closest("li")!;
  expect(
    within(row).queryByText("Write the manuscript"),
  ).not.toBeInTheDocument();
  expect(within(row).getByText(/Due December 1, 2026/)).toBeVisible();
  expect(
    within(row).getByText("Complete", { selector: ".record-badge" }),
  ).toBeVisible();
  expect(
    within(row)
      .getByLabelText("More actions for Draft article")
      .closest("details"),
  ).not.toHaveAttribute("open");
  fireEvent.click(within(row).getByLabelText("More actions for Draft article"));
  fireEvent.click(within(row).getByRole("button", { name: "Edit task" }));
  const dialog = screen.getByRole("complementary", { name: "Task details" });
  expect(within(dialog).getByLabelText("Description")).toHaveValue(
    "Write the manuscript",
  );
  fireEvent.change(within(dialog).getByLabelText("Title"), {
    target: { value: "Revised manuscript" },
  });
  fireEvent.click(within(dialog).getByRole("button", { name: "Save changes" }));
  await screen.findByText("Revised manuscript", { exact: true });
  expect(item.tasks[0]).toMatchObject({
    id: tid,
    title: "Revised manuscript",
    description: "Write the manuscript",
    dueDate: "2026-12-01",
  });
});

it.each(["staged", "subsequent"])(
  "renders %s task creation with the same persisted fields and layout",
  async (source) => {
    await setup();
    if (source === "staged") {
      fireEvent.click(screen.getByRole("button", { name: "Add Requirement" }));
      fireEvent.change(screen.getByLabelText("Title"), {
        target: { value: "New academic objective" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Add staged task" }));
      fireEvent.change(screen.getByLabelText("Task 1 title"), {
        target: { value: "Prepare evidence" },
      });
      fireEvent.change(screen.getByLabelText("Task 1 description"), {
        target: { value: "Review manuscript notes" },
      });
      fireEvent.change(screen.getByLabelText("Task 1 due date"), {
        target: { value: "2026-12-15" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Create Requirement" }),
      );
    } else {
      fireEvent.click(screen.getByRole("button", { name: "Add Task" }));
      const dialog = screen.getByRole("complementary", {
        name: "Task details",
      });
      fireEvent.change(within(dialog).getByLabelText("Title"), {
        target: { value: "Prepare evidence" },
      });
      fireEvent.change(within(dialog).getByLabelText("Description"), {
        target: { value: "Review manuscript notes" },
      });
      fireEvent.change(within(dialog).getByLabelText("Due date (optional)"), {
        target: { value: "2026-12-15" },
      });
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Save changes" }),
      );
    }
    const title = await screen.findByText("Prepare evidence", { exact: true });
    const row = title.closest(".shared-task-row")!;
    expect(
      within(row as HTMLElement).queryByText("Review manuscript notes"),
    ).not.toBeInTheDocument();
    expect(
      within(row as HTMLElement).getByText(/Due December 15, 2026/),
    ).toBeVisible();
    expect(
      within(row as HTMLElement).getByText("Not started", {
        selector: ".record-badge",
      }),
    ).toBeVisible();
    expect(
      item.tasks.find((task) => task.title === "Prepare evidence"),
    ).toMatchObject({
      description: "Review manuscript notes",
      dueDate: "2026-12-15",
      status: "not_started",
      priority: "normal",
    });
  },
);

it("opens a task title in the same panel and returns without refetching, restoring focus", async () => {
  await setup();
  const reads = () =>
    fetcher.mock.calls.filter(
      ([url, options]) =>
        url.endsWith(`/requirements/${rid}`) && !options?.method,
    ).length;
  const before = reads();
  const title = screen.getByRole("button", { name: "Draft article" });
  title.focus();
  fireEvent.click(title);
  const task = screen.getByRole("complementary", { name: "Task details" });
  expect(screen.getAllByRole("complementary")).toHaveLength(1);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(within(task).getByLabelText("Description")).toHaveValue(
    "Write the manuscript",
  );
  fireEvent.click(
    within(task).getByRole("button", { name: "Back to requirement" }),
  );
  await screen.findByRole("complementary", { name: item.title });
  expect(screen.getByRole("button", { name: "Draft article" })).toHaveFocus();
  expect(reads()).toBe(before);
});

it("guards nested task Back, requirement switching and panel Close", async () => {
  await setup();
  fireEvent.click(screen.getByRole("button", { name: "Draft article" }));
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "Unsaved academic notes" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Back to requirement" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Description")).toHaveValue(
    "Unsaved academic notes",
  );
  fireEvent.click(
    screen.getByRole("button", { name: /Publish three articles/ }),
  );
  expect(
    screen.getByRole("heading", { name: "Save your changes?" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  expect(item.tasks[0].description).toBe("Write the manuscript");
  expect(
    fetcher.mock.calls.filter(([, options]) => options?.method === "PATCH"),
  ).toHaveLength(0);
});

it("updates parent progress after task editing and keeps fulfillment explicit", async () => {
  await setup();
  fireEvent.click(screen.getByRole("button", { name: "Draft article" }));
  fireEvent.change(screen.getByLabelText("Task status"), {
    target: { value: "in_progress" },
  });
  fireEvent.change(screen.getByLabelText("Priority"), {
    target: { value: "high" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  const parent = await screen.findByRole("complementary", { name: item.title });
  expect(item.tasks[0]).toMatchObject({
    status: "in_progress",
    priority: "high",
  });
  expect(item.status).toBe("not_started");
  expect(
    within(parent).getByRole("progressbar", { name: "Task completion" }),
  ).toHaveAttribute("value", "0");
  expect(within(parent).getByText("High priority")).toBeVisible();
  expect(screen.getByRole("button", { name: "Draft article" })).toHaveFocus();
});

it("preserves a failed task draft, prevents duplicate saves and blocks Back while saving", async () => {
  await setup();
  fireEvent.click(screen.getByRole("button", { name: "Draft article" }));
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Retained task" },
  });
  fetcher.mockRejectedValueOnce(Error("Task write unavailable"));
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await screen.findByText("Task write unavailable");
  expect(screen.getByLabelText("Title")).toHaveValue("Retained task");
  let finish!: () => void;
  fetcher.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve(response({ id: rid }));
      }),
  );
  const save = screen.getByRole("button", { name: "Save changes" });
  fireEvent.click(save);
  fireEvent.click(save);
  expect(
    screen.getByRole("button", { name: "Back to requirement" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Close working panel" }),
  ).toBeDisabled();
  expect(
    fetcher.mock.calls.filter(([, options]) => options?.method === "PATCH"),
  ).toHaveLength(2);
  finish();
  await screen.findByRole("complementary", { name: item.title });
});

it("opens Tasks directory titles directly in the task editor with authorized parent context", async () => {
  render(<WorkspaceRequirements workspaceId={wid} workspaceType="tenure" />);
  await screen.findByRole("button", { name: /Publish three articles/ });
  fireEvent.click(screen.getByRole("tab", { name: "Tasks" }));
  fireEvent.click(screen.getByRole("button", { name: "Draft article" }));
  const task = await screen.findByRole("complementary", {
    name: "Task details",
  });
  expect(within(task).getByLabelText("Description")).toHaveValue(
    "Write the manuscript",
  );
  fireEvent.click(
    within(task).getByRole("button", { name: "Back to requirement" }),
  );
  await screen.findByRole("complementary", { name: item.title });
});

it("keeps archived task notes viewable without exposing mutation controls", async () => {
  item.archived = true;
  render(<WorkspaceRequirements workspaceId={wid} workspaceType="tenure" />);
  await screen.findByText("No upcoming deadlines in loaded requirements.");
  fireEvent.click(screen.getByRole("tab", { name: "Requirements" }));
  fireEvent.change(screen.getByLabelText("Visibility"), {
    target: { value: "archived" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: /Publish three articles/ }),
  );
  await screen.findByRole("complementary", { name: item.title });
  fireEvent.click(screen.getByRole("button", { name: "Draft article" }));
  const editor = screen.getByRole("complementary", { name: "Task details" });
  expect(within(editor).getByLabelText("Description")).toHaveValue(
    "Write the manuscript",
  );
  expect(within(editor).getByLabelText("Title")).toBeDisabled();
  expect(
    within(editor).queryByRole("button", { name: "Save changes" }),
  ).not.toBeInTheDocument();
  fireEvent.click(
    within(editor).getByRole("button", { name: "Back to requirement" }),
  );
  expect(
    screen.getByRole("button", { name: "Reopen Draft article" }),
  ).toBeDisabled();
  expect(
    fetcher.mock.calls.filter(([, options]) => options?.method === "PATCH"),
  ).toHaveLength(0);
});

it("keeps Tasks directory completion and confirmed deletion bound to the selected parent", async () => {
  render(<WorkspaceRequirements workspaceId={wid} workspaceType="tenure" />);
  await screen.findByRole("button", { name: /Publish three articles/ });
  fireEvent.click(screen.getByRole("tab", { name: "Tasks" }));
  const main = document.querySelector(".requirements-main") as HTMLElement;
  fireEvent.click(
    within(main).getByRole("button", { name: "Reopen Draft article" }),
  );
  await waitFor(() => expect(item.tasks[0].status).toBe("not_started"));
  await screen.findByRole("complementary", { name: item.title });
  fireEvent.click(
    within(main).getByLabelText("More actions for Draft article"),
  );
  fireEvent.click(within(main).getByRole("button", { name: "Delete" }));
  expect(item.tasks).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Delete Task" }));
  await waitFor(() => expect(item.tasks).toHaveLength(0));
  const writes = fetcher.mock.calls.filter(
    ([, options]) => options?.method === "PATCH",
  );
  expect(writes.every(([url]) => url.endsWith(`/requirements/${rid}`))).toBe(
    true,
  );
  expect(item.status).toBe("not_started");
});

it("renders authorized staged record badges and previews without saving or losing the draft", () => {
  const open = vi.fn(),
    save = vi.fn();
  render(
    <RequirementEditor
      creating
      initial={requirementInputSchema.parse({
        title: "Uncommitted objective",
        area: "Research",
        relatedRecords: [{ type: "academicRecord", id: recordId }],
      })}
      areas={["Research"]}
      initialRecords={item.resolvedRecords}
      onOpenRecord={open}
      onSave={save}
      onClose={() => {}}
    />,
  );
  expect(screen.getByText("Publications")).toBeVisible();
  expect(
    screen.getByText("Active", { selector: ".record-badge" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Published article" }));
  expect(open).toHaveBeenCalledWith(recordId);
  expect(screen.getByLabelText("Title")).toHaveValue("Uncommitted objective");
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: `Remove record ${recordId}` }),
  );
  expect(
    screen.queryByRole("button", { name: "Published article" }),
  ).not.toBeInTheDocument();
  expect(
    fetcher.mock.calls.filter(
      ([, options]) =>
        options?.method === "POST" || options?.method === "PATCH",
    ),
  ).toHaveLength(0);
});

it.each([true, false])(
  "stages new tag names until Save and retains them across requirement failures (creation=%s)",
  async (creating) => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(Error("Requirement save unavailable"))
      .mockResolvedValue(undefined);
    const tagId = "J".repeat(20);
    fetcher.mockImplementation(async (url: string, options?: RequestInit) =>
      url === "/api/tags" && options?.method === "POST"
        ? response({ id: tagId, name: "Service plan", status: "active" })
        : response({ tags: [], nextCursor: null }),
    );
    render(
      <RequirementEditor
        creating={creating}
        initial={requirementInputSchema.parse({
          title: "Scholarly objective",
          area: "Service",
        })}
        areas={["Service"]}
        onSave={save}
        onClose={() => {}}
      />,
    );
    fireEvent.click(screen.getByText("Global Tags · 0 tags"));
    const input = screen.getByRole("combobox", { name: "Tags" });
    fireEvent.change(input, { target: { value: "  Service   plan  " } });
    await screen.findByRole("option", { name: "Create “Service plan”" });
    fireEvent.keyDown(input, { key: "Enter" });
    await screen.findByRole("button", { name: "Remove tag Service plan" });
    expect(
      screen.getByText(/Service plan/, { selector: ".tag-selected li" }),
    ).toHaveTextContent("(new)");
    const posts = () =>
      fetcher.mock.calls.filter(([, options]) => options?.method === "POST");
    expect(posts()).toHaveLength(0);
    expect(save).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", {
        name: creating ? "Create Requirement" : "Save changes",
      }),
    );
    await screen.findByText("Requirement save unavailable");
    expect(posts()).toHaveLength(1);
    expect(JSON.parse(posts()[0][1]!.body as string)).toEqual({
      name: "Service plan",
    });
    expect(save.mock.calls[0][0].tags).toEqual([tagId]);
    expect(
      screen.getByRole("button", { name: "Remove tag Service plan" }),
    ).toBeVisible();
    expect(screen.getByText(/Some tags may already exist/)).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", {
        name: creating ? "Create Requirement" : "Save changes",
      }),
    );
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
    expect(posts()).toHaveLength(1);
    expect(save.mock.calls[1][0].tags).toEqual([tagId]);
    if (creating) expect(save.mock.calls[0][2]).toBe(save.mock.calls[1][2]);
  },
);

it("retains a staged tag after a lost tag-create response and safely retries the existing name", async () => {
  const save = vi.fn().mockResolvedValue(undefined);
  let writes = 0;
  fetcher.mockImplementation(async (url: string, options?: RequestInit) => {
    if (url === "/api/tags" && options?.method === "POST") {
      if (++writes === 1) throw Error("Tag response lost");
      return response({
        id: "J".repeat(20),
        name: "Research plan",
        status: "active",
      });
    }
    return response({ tags: [], nextCursor: null });
  });
  render(
    <RequirementEditor
      creating
      initial={requirementInputSchema.parse({
        title: "Research objective",
        area: "Research",
      })}
      areas={["Research"]}
      onSave={save}
      onClose={() => {}}
    />,
  );
  fireEvent.click(screen.getByText("Global Tags · 0 tags"));
  fireEvent.change(screen.getByRole("combobox", { name: "Tags" }), {
    target: { value: "Research plan" },
  });
  fireEvent.click(
    await screen.findByRole("option", { name: "Create “Research plan”" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Create Requirement" }));
  await screen.findByText("Tag response lost");
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Create Requirement" }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(save.mock.calls[0][0].tags).toEqual(["J".repeat(20)]);
  expect(writes).toBe(2);
});

it("retries a partially created tag batch without recreating confirmed tags or losing staged names", async () => {
  const save = vi.fn().mockResolvedValue(undefined),
    names: string[] = [];
  let fail = true;
  fetcher.mockImplementation(async (url: string, options?: RequestInit) => {
    if (url === "/api/tags" && options?.method === "POST") {
      const { name } = JSON.parse(options.body as string);
      names.push(name);
      if (name === "Second tag" && fail) {
        fail = false;
        throw Error("Second tag unavailable");
      }
      return response({
        id: (name === "First tag" ? "J" : "K").repeat(20),
        name,
        status: "active",
      });
    }
    return response({ tags: [], nextCursor: null });
  });
  render(
    <RequirementEditor
      creating
      initial={requirementInputSchema.parse({
        title: "Academic objective",
        area: "Research",
      })}
      areas={["Research"]}
      onSave={save}
      onClose={() => {}}
    />,
  );
  fireEvent.click(screen.getByText("Global Tags · 0 tags"));
  for (const name of ["First tag", "Second tag"]) {
    fireEvent.change(screen.getByRole("combobox", { name: "Tags" }), {
      target: { value: name },
    });
    fireEvent.click(
      await screen.findByRole("option", { name: `Create “${name}”` }),
    );
    await screen.findByRole("button", { name: `Remove tag ${name}` });
  }
  fireEvent.click(screen.getByRole("button", { name: "Create Requirement" }));
  await screen.findByText("Second tag unavailable");
  expect(save).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Remove tag First tag" }),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Remove tag Second tag" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Create Requirement" }));
  await waitFor(() => expect(save).toHaveBeenCalledOnce());
  expect(names).toEqual(["First tag", "Second tag", "Second tag"]);
  expect(save.mock.calls[0][0].tags).toEqual(["J".repeat(20), "K".repeat(20)]);
});

it("saves a nested task before Back and before changing the selected requirement", async () => {
  await setup();
  fireEvent.click(screen.getByRole("button", { name: "Draft article" }));
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "Save before Back" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Back to requirement" }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  await screen.findByRole("complementary", { name: item.title });
  expect(item.tasks[0].description).toBe("Save before Back");
  fireEvent.click(screen.getByRole("button", { name: "Draft article" }));
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "Save before selection" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: /Publish three articles/ }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  await screen.findByRole("complementary", { name: item.title });
  expect(item.tasks[0].description).toBe("Save before selection");
});

it("saves before switching to a different requirement and preserves the original destination", async () => {
  const other = {
    ...item,
    id: "S".repeat(20),
    title: "Service objective",
    tasks: [],
  };
  const original = fetcher.getMockImplementation() as (
    url: string,
    options?: RequestInit,
  ) => Promise<ReturnType<typeof response>>;
  fetcher.mockImplementation(async (url: string, options?: RequestInit) =>
    url.endsWith(`/requirements/${other.id}`)
      ? response(other)
      : url.endsWith("/requirements") && !options?.method
        ? response({ requirements: [item, other], nextCursor: null })
        : original(url, options),
  );
  await setup();
  fireEvent.click(screen.getByRole("button", { name: "Draft article" }));
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "Saved before switching objectives" },
  });
  fireEvent.click(screen.getByRole("button", { name: /Service objective/ }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  await screen.findByRole("complementary", { name: "Service objective" });
  expect(item.tasks[0].description).toBe("Saved before switching objectives");
  expect(
    screen.queryByRole("complementary", { name: "Task details" }),
  ).not.toBeInTheDocument();
});

it("saves a nested draft before completing the pending whole-panel close", async () => {
  await setup();
  fireEvent.click(screen.getByRole("button", { name: "Draft article" }));
  fireEvent.change(screen.getByLabelText("Description"), {
    target: { value: "Saved before panel close" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  await waitFor(() =>
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument(),
  );
  expect(item.tasks[0].description).toBe("Saved before panel close");
});

it("opens an authorized off-page task target in the canonical editor and guards Back", async () => {
  const path = `/requirements?workspace=${wid}&requirement=${rid}&task=${tid}`;
  history.replaceState({}, "", path);
  render(<Requirements />);
  await waitFor(() =>
    expect(screen.getByLabelText("Title")).toHaveValue("Draft article"),
  );
  expect(
    fetcher.mock.calls.some(([url]) => url.endsWith(`/requirements/${rid}`)),
  ).toBe(true);
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Unsaved linked task" },
  });
  // Simulate an accepted browser history target; shared guard must revert before exposing it.
  history.pushState({}, "", "/requirements");
  fireEvent(window, new PopStateEvent("popstate", { state: {} }));
  await screen.findByRole("button", { name: "Keep Editing" });
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Title")).toHaveValue("Unsaved linked task");
  expect(location.search).toContain(`task=${tid}`);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  await waitFor(() => expect(location.search).not.toContain("task="));
  expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
});
it("rejects invalid targets before lookup and requires explicit workspace switching", async () => {
  history.replaceState({}, "", "/requirements?task=bad");
  const view = render(<Requirements />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Invalid task link",
  );
  expect(fetcher).not.toHaveBeenCalled();
  view.unmount();
  const select = vi.fn().mockResolvedValue(undefined);
  state.workspace = { selected: { id: wid, type: "tenure" }, select };
  history.replaceState(
    {},
    "",
    `/requirements?workspace=${"X".repeat(20)}&requirement=${rid}&task=${tid}`,
  );
  render(<Requirements />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Switch workspace" }),
  );
  expect(select).toHaveBeenCalledWith("X".repeat(20));
  expect(fetcher).not.toHaveBeenCalled();
});
it("reports deleted task targets without creating an editor or writing data", async () => {
  history.replaceState(
    {},
    "",
    `/requirements?workspace=${wid}&requirement=${rid}&task=${"D".repeat(20)}`,
  );
  render(<Requirements />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "linked task is unavailable",
  );
  expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
  expect(fetcher.mock.calls.some(([, options]) => options?.method)).toBe(false);
});

it("saves a linked task before completing a pending browser navigation", async () => {
  history.replaceState(
    {},
    "",
    `/requirements?workspace=${wid}&requirement=${rid}&task=${tid}`,
  );
  render(<Requirements />);
  await waitFor(() =>
    expect(screen.getByLabelText("Title")).toHaveValue("Draft article"),
  );
  fireEvent.change(screen.getByLabelText("Title"), {
    target: { value: "Saved linked task" },
  });
  history.pushState({}, "", "/requirements");
  fireEvent(window, new PopStateEvent("popstate", { state: {} }));
  fireEvent.click(await screen.findByRole("button", { name: "Save & Exit" }));
  await waitFor(() => expect(item.tasks[0].title).toBe("Saved linked task"));
  await waitFor(() => expect(location.search).toBe(""));
  expect(
    fetcher.mock.calls.filter(([, options]) => options?.method === "PATCH"),
  ).toHaveLength(1);
});

it("orders open tasks by deadline before undated and completed work", async () => {
  const base = item.tasks[0];
  item.tasks.push(
    {
      ...base,
      id: "U".repeat(20),
      title: "Undated",
      status: "not_started",
      dueDate: "",
    },
    {
      ...base,
      id: "V".repeat(20),
      title: "Later",
      status: "in_progress",
      dueDate: "2027-05-02",
    },
    {
      ...base,
      id: "X".repeat(20),
      title: "Earlier",
      status: "in_progress",
      dueDate: "2027-05-01",
    },
  );
  render(<WorkspaceRequirements workspaceId={wid} workspaceType="tenure" />);
  await screen.findByRole("heading", { name: "Progress by academic area" });
  fireEvent.click(screen.getByRole("tab", { name: "Tasks" }));
  const list = screen.getByRole("region", { name: "Workspace requirements" });
  expect(list).toHaveTextContent(
    /Open tasks.*Earlier.*Later.*Undated.*Completed tasks.*Draft article/,
  );
});
