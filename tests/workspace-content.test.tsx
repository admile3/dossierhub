// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
const state = vi.hoisted(() => ({
  id: "A",
  loading: false,
  busy: false,
  error: "",
  path: "/dashboard",
  refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => state.path,
  useRouter: () => ({ refresh: state.refresh }),
}));
vi.mock("@/features/workspaces/workspace-context", () => ({
  useAcademicWorkspaces: () => ({ ...state, selected: { id: state.id } }),
}));
import { WorkspaceContent } from "@/features/workspaces/workspace-content";
afterEach(() => {
  cleanup();
  state.id = "A";
  state.path = "/dashboard";
  state.busy = false;
  state.refresh.mockClear();
});
it("withholds stale server content until the new selected workspace response arrives", () => {
  const view = render(
    <WorkspaceContent serverScope="A">
      Workspace A private results
    </WorkspaceContent>,
  );
  expect(screen.getByText("Workspace A private results")).toBeVisible();
  state.id = "B";
  view.rerender(
    <WorkspaceContent serverScope="A">
      Workspace A private results
    </WorkspaceContent>,
  );
  expect(
    screen.queryByText("Workspace A private results"),
  ).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Loading selected workspace",
  );
  expect(state.refresh).toHaveBeenCalledTimes(1);
  view.rerender(
    <WorkspaceContent serverScope="B">
      Workspace B private results
    </WorkspaceContent>,
  );
  expect(screen.getByText("Workspace B private results")).toBeVisible();
});
it("keeps account workspace management available independently of academic selection", () => {
  state.path = "/academic-workspaces";
  render(
    <WorkspaceContent serverScope={null}>Manage workspaces</WorkspaceContent>,
  );
  expect(screen.getByText("Manage workspaces")).toBeVisible();
  expect(state.refresh).not.toHaveBeenCalled();
});
it("withholds academic content while a guarded workspace selection is in flight", () => {
  state.busy = true;
  render(
    <WorkspaceContent serverScope="A">Old academic content</WorkspaceContent>,
  );
  expect(screen.queryByText("Old academic content")).not.toBeInTheDocument();
});
