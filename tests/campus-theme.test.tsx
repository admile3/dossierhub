// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { WelcomeActions } from "@/features/dashboard/welcome";
const state = vi.hoisted(() => ({ selected: { name: "Tenure", id: "one" } }));
vi.mock("@/features/workspaces/workspace-context", () => ({
  useAcademicWorkspaces: () => state,
}));
it("uses a neutral default and restores only the selected workspace campus", () => {
  const header = () => <WelcomeActions displayName="Adam" />;
  const { rerender } = render(header());
  const picker = () => screen.getByRole("combobox") as HTMLSelectElement;
  expect(picker().value).toBe("plain");
  fireEvent.change(picker(), { target: { value: "uk" } });
  expect(picker().value).toBe("uk");
  state.selected.id = "two";
  rerender(header());
  expect(picker().value).toBe("plain");
  state.selected.id = "one";
  rerender(header());
  expect(picker().value).toBe("uk");
  fireEvent.change(picker(), { target: { value: "plain" } });
  expect(picker().value).toBe("plain");
  cleanup();
  localStorage.clear();
});
