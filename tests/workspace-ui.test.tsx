// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { AcademicWorkspaceProvider } from "@/features/workspaces/workspace-context";
import { WorkspaceSwitcher } from "@/features/workspaces/workspace-switcher";
import { WorkspaceManager } from "@/features/workspaces/workspace-manager";
import type { AcademicWorkspace } from "@/schemas/academic-workspace";
vi.mock("next/navigation", () => ({
  usePathname: () => "/academic-workspaces",
}));
const id = "W".repeat(20);
let rows: AcademicWorkspace[];
let selectedId: string | null;
let fail: boolean;
const fetchMock = vi.fn();
const workspace = (name: string, index = id): AcademicWorkspace => ({
  id: index,
  ownerUid: "owner",
  schemaVersion: 1,
  name,
  type: "phd_defense",
  status: "active",
  createdAt: "2026-10-20T12:00:00Z",
  updatedAt: "2026-10-20T12:00:00Z",
});
beforeEach(() => {
  rows = [];
  selectedId = null;
  fail = false;
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.setAttribute("open", "");
      },
    },
    close: {
      configurable: true,
      value: function (this: HTMLDialogElement) {
        this.removeAttribute("open");
      },
    },
  });
  fetchMock
    .mockReset()
    .mockImplementation(async (url: string, options?: RequestInit) => {
      if (fail)
        return {
          ok: false,
          json: async () => ({ error: "Service unavailable" }),
        };
      const body = options?.body ? JSON.parse(options.body as string) : null;
      if (options?.method === "POST")
        rows.push(workspace(body.name, "N".repeat(20)));
      else if (options?.method === "PATCH") {
        if (url.endsWith("/selection")) selectedId = body.workspaceId;
        else {
          const item = rows.find((item) => url.endsWith(item.id))!;
          Object.assign(item, body);
          if (body.status === "archived" && selectedId === item.id)
            selectedId = null;
        }
      }
      const status = url.includes("status=archived") ? "archived" : "active";
      return {
        ok: true,
        json: async () => ({
          workspaces: rows
            .filter((item) => item.status === status)
            .map((item) => ({ ...item })),
          selectedWorkspace:
            rows.find(
              (item) => item.id === selectedId && item.status === "active",
            ) ?? null,
          nextCursor: null,
        }),
      };
    });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
function mount() {
  return render(
    <AcademicWorkspaceProvider>
      <WorkspaceSwitcher sidebar />
      <WorkspaceManager />
    </AcademicWorkspaceProvider>,
  );
}
it("invites an empty account to create and persist a workspace without auto-selecting it", async () => {
  mount();
  await screen.findByText(/No active academic workspaces yet/);
  expect(
    screen.getByRole("button", {
      name: "Academic workspace: Create a workspace",
    }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Workspace name"), {
    target: { value: "Biology" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));
  await screen.findByRole("heading", { name: "Biology" });
  expect(rows[0]).toMatchObject({ name: "Biology", type: "phd_defense" });
  expect(selectedId).toBeNull();
  expect(
    screen.getByRole("button", {
      name: "Academic workspace: Choose workspace",
    }),
  ).toBeInTheDocument();
  expect(
    fetchMock.mock.calls.every(([url]) =>
      String(url).startsWith("/api/academic-workspaces"),
    ),
  ).toBe(true);
});
it("persists server selection across remounts and refreshes without trusting local storage", async () => {
  rows = [workspace("Defense")];
  let view = mount();
  await screen.findByRole("heading", { name: "Defense" });
  fireEvent.click(
    screen.getByRole("button", {
      name: "Academic workspace: Choose workspace",
    }),
  );
  fireEvent.change(screen.getByLabelText("Current workspace"), {
    target: { value: id },
  });
  await screen.findByRole("button", { name: "Academic workspace: Defense" });
  expect(selectedId).toBe(id);
  view.unmount();
  localStorage.setItem("academicWorkspace", "foreign");
  view = mount();
  await screen.findByRole("button", { name: "Academic workspace: Defense" });
  const request = fetchMock.mock.calls.find(
    ([url, options]) =>
      String(url).endsWith("/selection") && options.method === "PATCH",
  );
  expect(JSON.parse(request![1].body)).toEqual({ workspaceId: id });
  view.unmount();
});
it("renames, archives the selected workspace, lists archived items and restores without selecting", async () => {
  rows = [workspace("Defense")];
  selectedId = id;
  mount();
  await screen.findByRole("heading", { name: "Defense" });
  fireEvent.click(screen.getByRole("button", { name: "Rename Defense" }));
  fireEvent.change(screen.getByLabelText("New workspace name"), {
    target: { value: "Updated defense" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
  await screen.findByRole("heading", { name: "Updated defense" });
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Archive Updated defense" }),
    ).not.toBeDisabled(),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Archive Updated defense" }),
  );
  await screen.findByText(/No active academic workspaces yet/);
  expect(selectedId).toBeNull();
  expect(
    screen.getByRole("button", {
      name: "Academic workspace: Create a workspace",
    }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Show workspaces"), {
    target: { value: "archived" },
  });
  await screen.findByRole("heading", { name: "Updated defense" });
  fireEvent.click(
    screen.getByRole("button", { name: "Restore Updated defense" }),
  );
  await screen.findByText("No archived academic workspaces.");
  expect(selectedId).toBeNull();
  fireEvent.change(screen.getByLabelText("Show workspaces"), {
    target: { value: "active" },
  });
  await screen.findByRole("heading", { name: "Updated defense" });
});
it("hides a stale active context if refresh fails and offers retry without false success", async () => {
  rows = [workspace("Defense")];
  selectedId = id;
  mount();
  await screen.findByRole("button", { name: "Academic workspace: Defense" });
  fail = true;
  fireEvent(window, new Event("focus"));
  await screen.findByRole("button", {
    name: "Academic workspace: Workspace unavailable",
  });
  expect(
    screen.queryByRole("button", { name: "Academic workspace: Defense" }),
  ).not.toBeInTheDocument();
  fail = false;
  fireEvent(window, new Event("focus"));
  await screen.findByRole("button", { name: "Academic workspace: Defense" });
});
it("rejects whitespace names without submitting a create request", async () => {
  mount();
  await screen.findByText(/No active academic workspaces yet/);
  fireEvent.change(screen.getByLabelText("Workspace name"), {
    target: { value: "   " },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Create workspace" }).closest("form")!,
  );
  expect(screen.getByRole("alert")).toHaveTextContent(/Enter a workspace name/);
  expect(
    fetchMock.mock.calls.some(([, options]) => options?.method === "POST"),
  ).toBe(false);
});
it("refreshes selection on focus so a workspace archived in another tab does not stay selected", async () => {
  rows = [workspace("Defense")];
  selectedId = id;
  mount();
  await screen.findByRole("button", { name: "Academic workspace: Defense" });
  rows[0].status = "archived";
  selectedId = null;
  fireEvent(window, new Event("focus"));
  await screen.findByRole("button", {
    name: "Academic workspace: Create a workspace",
  });
});
it("supports direct switching from a keyboard-accessible modal and leaves module navigation separate", async () => {
  rows = [workspace("Defense")];
  mount();
  await screen.findByRole("heading", { name: "Defense" });
  fireEvent.click(
    screen.getByRole("button", {
      name: "Academic workspace: Choose workspace",
    }),
  );
  const panel = screen.getByRole("dialog", { name: "Academic workspace" });
  expect(
    within(panel).getByRole("link", { name: "Manage academic workspaces" }),
  ).toHaveAttribute("href", "/academic-workspaces");
  expect(
    within(panel).getByText(/Record Library remains account-wide/),
  ).toBeInTheDocument();
  fireEvent.click(
    within(panel).getByRole("button", { name: "Close workspace switcher" }),
  );
  expect(panel).not.toHaveAttribute("open");
});

it("reports a failed selection without a saved-success message or stale context", async () => {
  rows = [workspace("Defense")];
  mount();
  await screen.findByRole("heading", { name: "Defense" });
  fail = true;
  fireEvent.click(screen.getByRole("button", { name: "Select" }));
  await screen.findByRole("button", {
    name: "Academic workspace: Workspace unavailable",
  });
  expect(screen.getByRole("alert")).toHaveTextContent("Service unavailable");
  expect(
    screen.queryByText("Workspace selection saved."),
  ).not.toBeInTheDocument();
  expect(selectedId).toBeNull();
});

it("ignores an older refresh response after a newer context has been verified", async () => {
  let resolveOld!: (value: unknown) => void;
  fetchMock.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
  );
  rows = [workspace("Current defense")];
  selectedId = id;
  mount();
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  fireEvent(window, new Event("focus"));
  await screen.findByRole("button", {
    name: "Academic workspace: Current defense",
  });
  await act(async () => {
    resolveOld({
      ok: true,
      json: async () => ({
        workspaces: [],
        selectedWorkspace: null,
        nextCursor: null,
      }),
    });
  });
  await waitFor(() =>
    expect(
      screen.getByRole("button", {
        name: "Academic workspace: Current defense",
      }),
    ).toBeInTheDocument(),
  );
});
