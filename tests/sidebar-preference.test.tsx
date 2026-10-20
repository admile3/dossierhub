// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  usePathname: () => "/library",
  useRouter: () => ({ refresh: vi.fn() }),
}));
const originalClose = Object.getOwnPropertyDescriptor(
  HTMLDialogElement.prototype,
  "close",
);
const key = "dossierhub.sidebar.collapsed";
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  // JSDOM does not implement native dialog behavior; this suite tests the rail.
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: vi.fn(),
  });
  localStorage.clear();
  window.dispatchEvent(new StorageEvent("storage", { key }));
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  fireEvent(window, new StorageEvent("storage", { key }));
  cleanup();
  if (originalClose)
    Object.defineProperty(HTMLDialogElement.prototype, "close", originalClose);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
  vi.unstubAllGlobals();
});
function shell() {
  return render(
    <AuthenticatedShell>
      <h1>Library content</h1>
    </AuthenticatedShell>,
  );
}

describe("desktop sidebar preference", () => {
  it("toggles horizontally, preserves accessible navigation and persists the preference", () => {
    const view = shell();
    const toggle = screen.getByRole("button", { name: "Collapse sidebar" });
    expect(toggle.closest("aside")).toBeNull();
    fireEvent.click(toggle);
    expect(view.container.firstChild).toHaveAttribute(
      "data-sidebar-collapsed",
      "true",
    );
    expect(localStorage.getItem(key)).toBe("true");
    const rail = within(screen.getByRole("complementary"));
    const logout = rail.getByRole("button", { name: "Sign out" });
    expect(logout.querySelector("svg")).not.toBeNull();
    expect(logout.querySelector("span")).toHaveClass("workspace-label");
    expect(rail.getByRole("link", { name: "Record Library" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(rail.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
      "title",
      "Dashboard",
    );
    expect(rail.getByRole("button", { name: "Sign out" })).toHaveAttribute(
      "title",
      "Sign out",
    );
    expect(
      screen.getByRole("button", { name: "Expand sidebar" }),
    ).toHaveAttribute("aria-expanded", "false");
    view.unmount();
    const remounted = shell();
    expect(remounted.container.firstChild).toHaveAttribute(
      "data-sidebar-collapsed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(localStorage.getItem(key)).toBe("false");
    expect(remounted.container.firstChild).toHaveAttribute(
      "data-sidebar-collapsed",
      "false",
    );
  });
  it("loads a saved preference and responds to storage changes", () => {
    localStorage.setItem(key, "true");
    const view = shell();
    expect(view.container.firstChild).toHaveAttribute(
      "data-sidebar-collapsed",
      "true",
    );
    localStorage.setItem(key, "false");
    fireEvent(window, new StorageEvent("storage", { key }));
    expect(view.container.firstChild).toHaveAttribute(
      "data-sidebar-collapsed",
      "false",
    );
  });
  it("stays usable if browser storage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Blocked");
    });
    const view = shell();
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(view.container.firstChild).toHaveAttribute(
      "data-sidebar-collapsed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(view.container.firstChild).toHaveAttribute(
      "data-sidebar-collapsed",
      "false",
    );
  });
  it("keeps the same label and icon nodes through rapid toggles", () => {
    const view = shell();
    const rail = within(screen.getByRole("complementary"));
    const button = rail.getByRole("button", { name: "Sign out" });
    const icon = button.querySelector("svg");
    const label = button.querySelector("span");
    for (let index = 0; index < 7; index++) {
      fireEvent.click(
        screen.getByRole("button", {
          name: index % 2 ? "Expand sidebar" : "Collapse sidebar",
        }),
      );
      expect(button.querySelector("svg")).toBe(icon);
      expect(button.querySelector("span")).toBe(label);
    }
    expect(view.container.firstChild).toHaveAttribute(
      "data-sidebar-collapsed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(view.container.firstChild).toHaveAttribute(
      "data-sidebar-collapsed",
      "false",
    );
    expect(localStorage.getItem(key)).toBe("false");
  });
});
