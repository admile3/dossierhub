// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { MenuExample } from "@/features/design-system/menu-example";

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw Error("Local menu sample must not fetch");
    }),
  );
});
afterEach(() => {
  expect(fetch).not.toHaveBeenCalled();
  cleanup();
  vi.unstubAllGlobals();
});
function setup() {
  render(
    <div className="academic-shell">
      <MenuExample />
    </div>,
  );
  return screen.getByRole("button", { name: "Candidate sample actions" });
}
it("portals into the explicit shell host and exposes disabled and destructive items", async () => {
  const trigger = setup();
  fireEvent.click(trigger);
  const menu = await screen.findByRole("menu", {
    name: "Candidate sample actions",
  });
  expect(menu.closest("[data-menu-pilot-host]")).toBeInTheDocument();
  expect(menu.closest(".menu-pilot-scroller")).toBeNull();
  expect(screen.getByRole("menuitem", { name: /Move sample/ })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  const destructive = screen.getByRole("menuitem", { name: "Delete sample" });
  expect(destructive).toHaveAttribute("data-destructive", "true");
  fireEvent.click(destructive);
  await waitFor(() =>
    expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
  );
  expect(screen.getByRole("status")).toHaveTextContent("No data was deleted");
});
it("supports keyboard opening, End, Escape and trigger focus restoration", async () => {
  const trigger = setup();
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  const menu = await screen.findByRole("menu");
  fireEvent.keyDown(menu, { key: "c" });
  await waitFor(() =>
    expect(screen.getByRole("menuitem", { name: "Copy sample" })).toHaveFocus(),
  );
  fireEvent.keyDown(menu, { key: "End" });
  await waitFor(() =>
    expect(
      screen.getByRole("menuitem", { name: "Delete sample" }),
    ).toHaveFocus(),
  );
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  await waitFor(() =>
    expect(screen.queryByRole("menu")).not.toBeInTheDocument(),
  );
  await waitFor(() => expect(trigger).toHaveFocus());
});
it("hands focus to the existing WorkingPanel and returns it on close", async () => {
  const trigger = setup();
  trigger.focus();
  fireEvent.click(trigger);
  fireEvent.click(await screen.findByRole("menuitem", { name: "View sample" }));
  const heading = await screen.findByRole("heading", {
    name: "Local sample details",
  });
  await waitFor(() => expect(heading).toHaveFocus());
  expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Close sample details" }));
  await waitFor(() => expect(trigger).toHaveFocus());
});
