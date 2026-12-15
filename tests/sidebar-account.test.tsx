// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { AuthenticatedShell } from "@/components/shared/authenticated-shell";
vi.mock("next/navigation", () => ({
  usePathname: () => "/library/tags",
  useRouter: () => ({ refresh: vi.fn() }),
}));
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("opens functional Profile and Settings surfaces, keeping real sign-out and preference behavior", async () => {
  const fetch = vi.fn().mockResolvedValue({ ok: false });
  vi.stubGlobal("fetch", fetch);
  render(
    <AuthenticatedShell displayName="Alex Morgan">
      Private content
    </AuthenticatedShell>,
  );
  const sidebar = within(
    screen.getByRole("complementary", { name: "Workspace sidebar" }),
  );
  expect(sidebar.getByRole("link", { name: "Record Library" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  fireEvent.click(sidebar.getByRole("button", { name: "Profile" }));
  const profile = within(screen.getByRole("dialog", { name: "Profile" }));
  expect(profile.getByRole("heading", { name: "Alex Morgan" })).toBeVisible();
  fireEvent.click(profile.getByRole("button", { name: "Sign out" }));
  expect(fetch).toHaveBeenCalledWith("/api/auth/session", {
    method: "DELETE",
    credentials: "same-origin",
  });
  expect(await profile.findByRole("alert")).toHaveTextContent(
    "Unable to sign out",
  );
  fireEvent.click(profile.getByRole("button", { name: "Close profile" }));
  fireEvent.click(sidebar.getByRole("button", { name: "Settings" }));
  const settings = within(screen.getByRole("dialog", { name: "Settings" }));
  fireEvent.click(settings.getByRole("radio", { name: "Dark" }));
  fireEvent.click(settings.getByRole("radio", { name: "Compact" }));
  expect(document.documentElement).toHaveAttribute("data-theme", "dark");
  expect(document.documentElement).toHaveAttribute("data-density", "compact");
  expect(localStorage.getItem("dossierhub.appearance")).toContain("compact");
  fireEvent.click(settings.getByRole("button", { name: "Done" }));
  expect(
    screen.queryByRole("dialog", { name: "Settings" }),
  ).not.toBeInTheDocument();
});
