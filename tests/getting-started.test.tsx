// @vitest-environment jsdom
import { it, expect, vi, afterEach } from "vitest";
import {
  cleanup,
  screen,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { GettingStarted, StarterList } from "@/features/getting-started/guide";
import { WorkspaceContent } from "@/features/workspaces/workspace-content";
const state = vi.hoisted(() => ({
  selected: null as null | { id: string; type: string; name: string },
  select: vi.fn(),
  workspaces: [],
  request: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/dashboard",
}));
vi.mock("@/features/workspaces/workspace-context", async (original) => ({
  ...(await original<
    typeof import("@/features/workspaces/workspace-context")
  >()),
  useAcademicWorkspaces: () => state,
  workspaceRequest: state.request,
}));
afterEach(() => {
  cleanup();
  state.selected = null;
  vi.resetAllMocks();
});
it("opens the first visit before a workspace exists and uses the selected path", async () => {
  state.request.mockResolvedValue({ id: "abc" });
  state.select.mockImplementation(async () => {
    state.selected = { id: "abc", name: "Thesis", type: "phd_defense" };
  });
  render(
    <WorkspaceContent showWelcome serverScope={null}>
      Private results
    </WorkspaceContent>,
  );
  expect(screen.queryByText("Private results")).toBeNull();
  fireEvent.click(screen.getByText("Let’s get started"));
  fireEvent.click(screen.getByText("PhD Defense"));
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await screen.findByText(/from qualifying exams to your dissertation defense/);
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(state.request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Create workspace" }));
  await screen.findByText("Add my first academic record");
  expect(state.select).toHaveBeenCalledWith("abc");
  expect(screen.getByText("Add my first academic record")).toBeVisible();
});
it("keeps a failed skip recoverable", async () => {
  state.request.mockRejectedValue(Error());
  render(<GettingStarted automatic />);
  fireEvent.click(screen.getByText("Skip guide"));
  await screen.findByRole("alert");
  expect(state.request).toHaveBeenCalledWith(
    "/api/getting-started",
    expect.objectContaining({ body: '{"progress":"done"}' }),
  );
});
it("does not create anything when replaying the guide", () => {
  state.selected = { id: "abc", type: "tenure", name: "Annual review" };
  render(<GettingStarted />);
  fireEvent.click(screen.getByText("Let’s get started"));
  expect(screen.getByText("Annual review")).toBeVisible();
  expect(screen.queryByText("Create workspace")).toBeNull();
  expect(state.request).not.toHaveBeenCalled();
});
it("retires the checklist once all steps are checked", async () => {
  state.request.mockResolvedValue({ saved: true });
  render(<StarterList initial={["record", "track", "date"]} />);
  fireEvent.click(screen.getByRole("checkbox", { name: /Add a requirement/ }));
  await waitFor(() => expect(screen.queryByText("Dismiss")).toBeNull());
  expect(state.request).toHaveBeenCalledWith(
    "/api/getting-started",
    expect.objectContaining({ body: '{"progress":"done"}' }),
  );
});
it("previews a path without saving and lets the user change it", () => {
  render(<GettingStarted automatic />);
  const click = (name: string) =>
    fireEvent.click(screen.getByRole("button", { name }));
  click("Let’s get started");
  fireEvent.click(screen.getByText("Tenure"));
  click("Continue");
  click("Back");
  expect(screen.getByRole("textbox")).toHaveValue("Tenure");
  click("Continue");
  expect(
    screen.getByText(/Imagine your tenure review is three years away/),
  ).toBeVisible();
  expect(screen.getByText(/teaching portfolio requirement/)).toBeVisible();
  click("Continue");
  click("Edit path or name");
  expect(screen.getByRole("radio", { name: "Tenure" })).toBeChecked();
  fireEvent.click(screen.getByText("PhD Defense"));
  click("Continue");
  expect(screen.getByText(/collecting signatures/)).toBeVisible();
  expect(state.request).not.toHaveBeenCalled();
});
it("uses the saved tenure workspace for next steps", () => {
  state.selected = { id: "abc", name: "My dossier", type: "tenure" };
  render(<GettingStarted />);
  for (const label of ["Let’s get started", "Continue", "Continue"])
    fireEvent.click(screen.getByText(label));
  expect(screen.getByText("Plan my tenure milestones")).toBeVisible();
  expect(screen.getByText("Organize my review requirements")).toBeVisible();
});
