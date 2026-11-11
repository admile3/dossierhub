// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { AppearanceControl } from "@/features/appearance/appearance-control";
import {
  appearanceBootstrapScript,
  appearanceStorageKey,
  normalizeAppearance,
} from "@/features/appearance/preferences";

const originalShow = Object.getOwnPropertyDescriptor(
  HTMLDialogElement.prototype,
  "showModal",
);
const originalClose = Object.getOwnPropertyDescriptor(
  HTMLDialogElement.prototype,
  "close",
);
let media: {
  matches: boolean;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
};
beforeEach(() => {
  media = {
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  vi.stubGlobal("matchMedia", () => media);
  localStorage.clear();
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.density;
  // Real modal keyboard/focus behavior is additionally checked in Chromium.
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
      this.querySelector("button")?.focus();
    }),
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    }),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  fireEvent(window, new StorageEvent("storage", { key: appearanceStorageKey }));
  cleanup();
  for (const [key, original] of [
    ["showModal", originalShow],
    ["close", originalClose],
  ] as const) {
    if (original)
      Object.defineProperty(HTMLDialogElement.prototype, key, original);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
  }
});
function open() {
  const view = render(<AppearanceControl sidebar />);
  fireEvent.click(screen.getByRole("button", { name: "Appearance" }));
  return view;
}
describe("appearance preferences", () => {
  it("defaults to System and Comfortable with a labeled keyboard-accessible panel", () => {
    open();
    expect(screen.getByRole("dialog", { name: "Appearance" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Color theme" })).toBeVisible();
    expect(
      screen.getByRole("group", { name: "Display density" }),
    ).toBeVisible();
    expect(screen.getByRole("radio", { name: "System" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Comfortable" })).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Close appearance" }),
    ).toHaveFocus();
    expect(document.documentElement).toHaveAttribute("data-theme", "system");
  });
  it("persists independent selections across remounts without changing sidebar preference", () => {
    localStorage.setItem("dossierhub.sidebar.collapsed", "true");
    const view = open();
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(screen.getByRole("radio", { name: "Comfortable" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Compact" }));
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(JSON.parse(localStorage.getItem(appearanceStorageKey)!)).toEqual({
      theme: "dark",
      density: "compact",
    });
    expect(localStorage.getItem("dossierhub.sidebar.collapsed")).toBe("true");
    view.unmount();
    open();
    expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Compact" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(document.documentElement).toHaveAttribute("data-density", "compact");
  });
  it("keeps System selected and synchronizes changes from another tab", () => {
    open();
    localStorage.setItem(
      appearanceStorageKey,
      JSON.stringify({ theme: "system", density: "compact" }),
    );
    fireEvent(
      window,
      new StorageEvent("storage", { key: appearanceStorageKey }),
    );
    expect(screen.getByRole("radio", { name: "System" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Compact" })).toBeChecked();
    expect(document.documentElement).toHaveAttribute("data-theme", "system");
    localStorage.removeItem(appearanceStorageKey);
    fireEvent(
      window,
      new StorageEvent("storage", { key: appearanceStorageKey }),
    );
    expect(screen.getByRole("radio", { name: "Comfortable" })).toBeChecked();
  });
  it("uses safe defaults for invalid saved values and initializes before hydration", () => {
    expect(
      normalizeAppearance({ theme: "unexpected", density: "tiny" }),
    ).toEqual({ theme: "system", density: "comfortable" });
    for (const [saved, expected] of [
      ["not json", { theme: "system", density: "comfortable" }],
      ["null", { theme: "system", density: "comfortable" }],
      [
        JSON.stringify({ theme: "dark", density: "compact" }),
        { theme: "dark", density: "compact" },
      ],
    ] as const) {
      localStorage.setItem(appearanceStorageKey, saved);
      new Function(appearanceBootstrapScript)();
      expect(document.documentElement.dataset.theme).toBe(expected.theme);
      expect(document.documentElement.dataset.density).toBe(expected.density);
    }
  });
  it("remains usable and reports session-only changes when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Blocked");
    });
    open();
    fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    fireEvent.click(screen.getByRole("radio", { name: "Compact" }));
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(document.documentElement).toHaveAttribute("data-density", "compact");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Browser storage is unavailable",
    );
  });
  it("wraps Tab/Shift+Tab inside the settings dialog and supports closing", () => {
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([
      new DOMRect(),
    ] as unknown as DOMRectList);
    open();
    const first = screen.getByRole("button", { name: "Close appearance" });
    const last = screen.getByRole("button", { name: "Done" });
    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.click(last);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("preserves bootstrapped preferences through the hydration default snapshot", async () => {
    localStorage.setItem(
      appearanceStorageKey,
      JSON.stringify({ theme: "dark", density: "compact" }),
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(<AppearanceControl />);
    document.body.appendChild(container);
    new Function(appearanceBootstrapScript)();
    const previousValues: (string | null)[] = [];
    const observer = new MutationObserver((records) =>
      records.forEach((record) => previousValues.push(record.oldValue)),
    );
    observer.observe(document.documentElement, {
      attributes: true,
      attributeOldValue: true,
      attributeFilter: ["data-theme", "data-density"],
    });
    let root: ReturnType<typeof hydrateRoot>;
    await act(async () => {
      root = hydrateRoot(container, <AppearanceControl />);
    });
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(document.documentElement).toHaveAttribute("data-density", "compact");
    expect(previousValues).not.toContain("system");
    expect(previousValues).not.toContain("comfortable");
    observer.disconnect();
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
  it("closes the settings modal when its navigation becomes hidden at a breakpoint", () => {
    open();
    const [eventName, listener] = media.addEventListener.mock.calls[0];
    expect(eventName).toBe("change");
    media.matches = false;
    act(() => listener());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
