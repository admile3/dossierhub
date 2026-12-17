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
import { ToastProvider } from "@/components/shared/toast-provider";
import { AcademicWorkspaceProvider } from "@/features/workspaces/workspace-context";
import { WorkspaceSwitcher } from "@/features/workspaces/workspace-switcher";
import { WorkspaceManager } from "@/features/workspaces/workspace-manager";
import type { AcademicWorkspace } from "@/schemas/academic-workspace";
vi.mock("next/navigation", () => ({
  usePathname: () => "/academic-workspaces",
}));
const id = "W".repeat(20),
  otherId = "X".repeat(20);
let rows: AcademicWorkspace[];
let selectedId: string | null | undefined;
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
const originals = Object.fromEntries(
  ["showPopover", "hidePopover", "scrollIntoView"].map((key) => [
    key,
    Object.getOwnPropertyDescriptor(HTMLElement.prototype, key),
  ]),
);
beforeEach(() => {
  rows = [];
  selectedId = undefined;
  fail = false;
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const toggle = (node: HTMLElement, expanded: boolean) => {
    if (node.hasAttribute("data-test-open") === expanded) return;
    if (expanded) node.setAttribute("data-test-open", "");
    else node.removeAttribute("data-test-open");
    const event = new Event("toggle");
    Object.defineProperty(event, "newState", {
      value: expanded ? "open" : "closed",
    });
    node.dispatchEvent(event);
  };
  Object.defineProperties(HTMLElement.prototype, {
    showPopover: {
      configurable: true,
      value: function (this: HTMLElement) {
        toggle(this, true);
      },
    },
    hidePopover: {
      configurable: true,
      value: function (this: HTMLElement) {
        toggle(this, false);
      },
    },
    scrollIntoView: { configurable: true, value: vi.fn() },
  });
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (
    this: Element,
    selector: string,
  ) {
    return selector === ":popover-open"
      ? this.hasAttribute("data-test-open")
      : matches.call(this, selector);
  });
  const style = document.createElement("style");
  style.id = "popover-test-style";
  style.textContent = "[popover]:not([data-test-open]) { display: none; }";
  document.head.append(style);
  fetchMock
    .mockReset()
    .mockImplementation(async (url: string, options?: RequestInit) => {
      if (fail)
        return {
          ok: false,
          json: async () => ({ error: "Service unavailable" }),
        };
      const body = options?.body ? JSON.parse(options.body as string) : null;
      const fallback = () =>
        rows
          .filter((item) => item.status === "active")
          .sort((a, b) => (a.id < b.id ? -1 : 1))[0]?.id ?? null;
      if (options?.method === "POST")
        rows.push({ ...workspace(body.name, "N".repeat(20)), type: body.type });
      else if (options?.method === "PATCH") {
        if (url.endsWith("/selection")) selectedId = body.workspaceId;
        else {
          const item = rows.find((item) => url.endsWith(item.id))!;
          Object.assign(item, body);
          if (body.status === "archived" && selectedId === item.id)
            selectedId = fallback();
          if (
            body.status === "active" &&
            !rows.some(
              (item) => item.id === selectedId && item.status === "active",
            )
          )
            selectedId = fallback();
        }
      }
      if (
        selectedId === undefined &&
        rows.some((item) => item.status === "active")
      )
        selectedId = fallback();
      const status =
        new URL(url, "https://app.test").searchParams.get("status") ?? "active";
      return {
        ok: true,
        json: async () => ({
          workspaces: rows
            .filter((item) => status === "all" || item.status === status)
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
  document.getElementById("popover-test-style")?.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const [key, descriptor] of Object.entries(originals)) {
    if (descriptor)
      Object.defineProperty(HTMLElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, key);
  }
});
function mount(focusCreate = false) {
  return render(
    <ToastProvider>
      <AcademicWorkspaceProvider>
        <WorkspaceSwitcher sidebar />
        <WorkspaceManager focusCreate={focusCreate} />
      </AcademicWorkspaceProvider>
    </ToastProvider>,
  );
}
const choosePath = (name = "PhD Defense") =>
  fireEvent.click(screen.getByRole("radio", { name }));
it("starts with All and reveals an editable suggested name only after a path is selected", async () => {
  mount();
  await screen.findByText(/No academic workspaces yet/);
  expect(screen.getByRole("button", { name: "All" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(screen.queryByLabelText("Workspace name")).not.toBeInTheDocument();
  choosePath();
  expect(screen.getByLabelText("Workspace name")).toHaveValue("PhD Defense");
  choosePath("Tenure");
  expect(screen.getByLabelText("Workspace name")).toHaveValue("Tenure");
  fireEvent.change(screen.getByLabelText("Workspace name"), {
    target: { value: "My academic path" },
  });
  choosePath();
  expect(screen.getByLabelText("Workspace name")).toHaveValue(
    "My academic path",
  );
  fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));
  await screen.findByRole("heading", { name: "My academic path" });
  expect(
    screen.getByRole("region", { name: "success notification" }),
  ).toHaveTextContent("Workspace created");
  expect(rows[0]).toMatchObject({
    name: "My academic path",
    type: "phd_defense",
  });
  expect(screen.getByText(/not yet implemented modules/)).toBeInTheDocument();
});
it("switches immediately through a nonmodal menu, marks selection, and persists on remount", async () => {
  rows = [workspace("Defense"), workspace("Other defense", otherId)];
  selectedId = id;
  let view = mount();
  await screen.findByRole("heading", { name: "Defense" });
  fireEvent.click(
    screen.getByRole("button", { name: "Academic workspace: Defense" }),
  );
  const menu = screen.getByRole("menu", { name: "Academic workspaces" });
  expect(menu).toHaveAttribute("popover", "auto");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(
    within(menu).getByRole("menuitemradio", { name: "Defense" }),
  ).toHaveAttribute("aria-checked", "true");
  fireEvent.click(
    within(menu).getByRole("menuitemradio", { name: "Other defense" }),
  );
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  await screen.findByRole("button", {
    name: "Academic workspace: Other defense",
  });
  expect(selectedId).toBe(otherId);
  view.unmount();
  view = mount();
  await screen.findByRole("button", {
    name: "Academic workspace: Other defense",
  });
  const request = fetchMock.mock.calls.find(
    ([url, options]) =>
      String(url).endsWith("/selection") && options?.method === "PATCH",
  );
  expect(JSON.parse(request![1].body)).toEqual({ workspaceId: otherId });
  view.unmount();
});
it("supports menu arrow keys, Home/End, Escape, and a final creation deep link", async () => {
  rows = [workspace("Defense"), workspace("Other defense", otherId)];
  selectedId = id;
  mount();
  await screen.findByRole("button", { name: "Academic workspace: Defense" });
  const trigger = screen.getByRole("button", {
    name: "Academic workspace: Defense",
  });
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  const menu = screen.getByRole("menu");
  expect(
    within(menu).getByRole("menuitemradio", { name: "Defense" }),
  ).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
  expect(
    within(menu).getByRole("menuitemradio", { name: "Other defense" }),
  ).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: "End" });
  const create = within(menu).getByRole("menuitem", {
    name: "Create New Workspace",
  });
  expect(create).toHaveFocus();
  expect(create).toHaveAttribute(
    "href",
    "/academic-workspaces?action=create#workspace-create-title",
  );
  fireEvent.keyDown(create, { key: "Home" });
  expect(
    within(menu).getByRole("menuitemradio", { name: "Defense" }),
  ).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});
it("focuses the creation interface when requested by the protected route", async () => {
  mount(true);
  expect(
    screen.getByRole("heading", { name: "Create an academic workspace" }),
  ).toHaveFocus();
  await screen.findByText(/No academic workspaces yet/);
});
it("shows All, Active and Archived with correct per-card actions", async () => {
  rows = [
    workspace("Defense"),
    { ...workspace("Archived defense", otherId), status: "archived" },
  ];
  selectedId = id;
  mount();
  await screen.findByRole("heading", { name: "Archived defense" });
  expect(
    screen.getByRole("button", { name: "Archive Defense" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Restore Archived defense" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Active" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("heading", { name: "Archived defense" }),
    ).not.toBeInTheDocument(),
  );
  await screen.findByRole("heading", { name: "Defense" });
  fireEvent.click(screen.getByRole("button", { name: "Archived" }));
  await screen.findByRole("heading", { name: "Archived defense" });
  expect(
    screen.queryByRole("heading", { name: "Defense" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "All" }));
  await screen.findByRole("heading", { name: "Defense" });
  await screen.findByRole("heading", { name: "Archived defense" });
});
it("renames, falls back on archive, clears when none remain, and restores without replacing a valid selection", async () => {
  rows = [workspace("Defense"), workspace("Second defense", otherId)];
  selectedId = id;
  mount();
  await screen.findByRole("heading", { name: "Defense" });
  fireEvent.click(screen.getByRole("button", { name: "Rename Defense" }));
  expect(screen.getByLabelText("New workspace name")).toHaveFocus();
  fireEvent.change(screen.getByLabelText("New workspace name"), {
    target: { value: "Renamed defense" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save name" }));
  await screen.findByRole("heading", { name: "Renamed defense" });
  expect(
    screen.getByRole("region", { name: "success notification" }),
  ).toHaveTextContent("Workspace saved");
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Archive Renamed defense" }),
    ).not.toBeDisabled(),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Archive Renamed defense" }),
  );
  await screen.findByRole("button", {
    name: "Academic workspace: Second defense",
  });
  await screen.findByRole("button", { name: "Restore Renamed defense" });
  expect(
    screen.getByRole("region", { name: "success notification" }),
  ).toHaveTextContent("Workspace archived");
  fireEvent.click(
    screen.getByRole("button", { name: "Restore Renamed defense" }),
  );
  await screen.findByRole("button", { name: "Archive Renamed defense" });
  expect(selectedId).toBe(otherId);
  expect(
    screen.getByRole("region", { name: "success notification" }),
  ).toHaveTextContent("Workspace restored");
  fireEvent.click(
    screen.getByRole("button", { name: "Archive Renamed defense" }),
  );
  await screen.findByRole("button", { name: "Restore Renamed defense" });
  expect(
    screen.getByRole("region", { name: "success notification" }),
  ).toHaveTextContent("Workspace archived");
  fireEvent.click(
    screen.getByRole("button", { name: "Archive Second defense" }),
  );
  await screen.findByRole("button", {
    name: "Academic workspace: Create a workspace",
  });
  expect(selectedId).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Restore Renamed defense" }),
  );
  await screen.findByRole("button", {
    name: "Academic workspace: Renamed defense",
  });
});
it("rejects whitespace names without a create request", async () => {
  mount();
  await screen.findByText(/No academic workspaces yet/);
  choosePath();
  fireEvent.change(screen.getByLabelText("Workspace name"), {
    target: { value: "   " },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Create workspace" }).closest("form")!,
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    /Choose a path and enter/,
  );
  expect(
    fetchMock.mock.calls.some(([, options]) => options?.method === "POST"),
  ).toBe(false);
});
it("clears stale context on refresh failure and offers recovery without false success", async () => {
  rows = [workspace("Defense")];
  selectedId = id;
  mount();
  await screen.findByRole("button", { name: "Academic workspace: Defense" });
  fail = true;
  fireEvent(window, new Event("focus"));
  await screen.findByRole("button", {
    name: "Academic workspace: Workspace unavailable",
  });
  fail = false;
  fireEvent(window, new Event("focus"));
  await screen.findByRole("button", { name: "Academic workspace: Defense" });
});
it("reports a failed menu selection after dismissal without claiming success", async () => {
  rows = [workspace("Defense"), workspace("Second defense", otherId)];
  selectedId = id;
  mount();
  await screen.findByRole("button", { name: "Academic workspace: Defense" });
  fireEvent.click(
    screen.getByRole("button", { name: "Academic workspace: Defense" }),
  );
  fail = true;
  fireEvent.click(
    screen.getByRole("menuitemradio", { name: "Second defense" }),
  );
  await screen.findByRole("button", {
    name: "Academic workspace: Workspace unavailable",
  });
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  expect(
    screen.queryByText("Selected Second defense."),
  ).not.toBeInTheDocument();
});
it("ignores an older refresh after a newer selection has been verified", async () => {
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
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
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
  expect(
    screen.getByRole("button", { name: "Academic workspace: Current defense" }),
  ).toBeInTheDocument();
});

it("handles arrow keys before a delayed native toggle event without closing or resetting focus", async () => {
  rows = [workspace("Defense"), workspace("Second defense", otherId)];
  selectedId = id;
  Object.defineProperty(HTMLElement.prototype, "showPopover", {
    configurable: true,
    value: function (this: HTMLElement) {
      this.setAttribute("data-test-open", "");
    },
  });
  mount();
  const trigger = await screen.findByRole("button", {
    name: "Academic workspace: Defense",
  });
  fireEvent.click(trigger);
  const menu = screen.getByRole("menu");
  expect(
    within(menu).getByRole("menuitemradio", { name: "Defense" }),
  ).toHaveFocus();
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  expect(menu).toHaveAttribute("data-test-open");
  fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
  const next = within(menu).getByRole("menuitemradio", {
    name: "Second defense",
  });
  expect(next).toHaveFocus();
  const event = new Event("toggle");
  Object.defineProperty(event, "newState", { value: "open" });
  fireEvent(menu, event);
  expect(next).toHaveFocus();
  expect(trigger).toHaveAttribute("aria-expanded", "true");
});

it("keeps keyboard focus inside the menu when loading the last workspace page removes Load more", async () => {
  rows = [workspace("Defense"), workspace("Second defense", otherId)];
  selectedId = id;
  const original = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (url: string, options?: RequestInit) => {
    if (!options?.method && !url.includes("status="))
      return {
        ok: true,
        json: async () => ({
          workspaces: url.includes("cursor=") ? [rows[1]] : [rows[0]],
          selectedWorkspace: rows[0],
          nextCursor: url.includes("cursor=") ? null : id,
        }),
      };
    return original(url, options);
  });
  mount();
  fireEvent.click(
    await screen.findByRole("button", { name: "Academic workspace: Defense" }),
  );
  const load = screen.getByRole("menuitem", { name: "Load more workspaces" });
  load.focus();
  fireEvent.click(load);
  await screen.findByRole("menuitemradio", { name: "Second defense" });
  await waitFor(() =>
    expect(
      screen.queryByRole("menuitem", { name: "Load more workspaces" }),
    ).not.toBeInTheDocument(),
  );
  expect(screen.getByRole("menu")).toContainElement(
    document.activeElement as HTMLElement,
  );
});

it("places the current workspace first and identifies the other selection by name", async () => {
  rows = [workspace("Second defense", otherId), workspace("Defense")];
  selectedId = id;
  mount();
  await screen.findByText("Current workspace");
  const [current, other] = screen.getAllByRole("article");
  expect(current).toHaveAttribute("aria-current", "true");
  expect(
    within(current).getByRole("heading", { name: "Defense" }),
  ).toBeVisible();
  expect(
    within(other).getByRole("button", { name: "Select Second defense" }),
  ).toBeEnabled();
});
