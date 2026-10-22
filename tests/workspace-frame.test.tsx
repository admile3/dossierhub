// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import {
  WorkspaceFrame,
  WorkingPanel,
} from "@/components/shared/workspace-frame";
let containerWidth = 1200;
let notify: () => void;
const key = "dossierhub.working-panel-width";
beforeEach(() => {
  localStorage.clear();
  containerWidth = 1200;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    () => ({
      width: containerWidth,
      height: 800,
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: containerWidth,
      bottom: 800,
      toJSON: () => ({}),
    }),
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        notify = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function Example({
  resizable = true,
  open = true,
}: {
  resizable?: boolean;
  open?: boolean;
}) {
  return (
    <WorkspaceFrame
      resizable={resizable}
      panel={
        open ? (
          <WorkingPanel
            title="Generic editor"
            onClose={() => {}}
            onAfterClose={() => {}}
            autoFocus={false}
            footer={<button>Save draft</button>}
          >
            <input aria-label="Draft" defaultValue="Retained draft" />
          </WorkingPanel>
        ) : undefined
      }
    >
      <button>Main workspace</button>
    </WorkspaceFrame>
  );
}
it("is opt-in, with bounded keyboard resizing, larger steps and local persistence", () => {
  const view = render(<Example resizable={false} />);
  expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  view.rerender(<Example />);
  const handle = screen.getByRole("separator", {
    name: "Resize working panel",
  });
  expect(handle).toHaveAttribute("aria-valuenow", "384");
  fireEvent.keyDown(handle, { key: "ArrowRight" });
  expect(handle).toHaveAttribute("aria-valuenow", "384");
  fireEvent.keyDown(handle, { key: "ArrowLeft", shiftKey: true });
  expect(handle).toHaveAttribute("aria-valuenow", "448");
  expect(localStorage.getItem(key)).toBe("448");
  fireEvent.keyDown(handle, { key: "End" });
  expect(handle).toHaveAttribute("aria-valuenow", "720");
  fireEvent.keyDown(handle, { key: "ArrowLeft" });
  expect(handle).toHaveAttribute("aria-valuenow", "720");
  fireEvent.doubleClick(handle);
  expect(handle).toHaveAttribute("aria-valuenow", "384");
  fireEvent.keyDown(handle, { key: "ArrowLeft" });
  fireEvent.keyDown(handle, { key: "Home" });
  expect(handle).toHaveAttribute("aria-valuenow", "384");
});
it("restores and clamps saved width on container changes without losing draft state", () => {
  localStorage.setItem(key, "680");
  render(<Example />);
  const handle = screen.getByRole("separator");
  expect(handle).toHaveAttribute("aria-valuenow", "680");
  fireEvent.change(screen.getByLabelText("Draft"), {
    target: { value: "Unsaved" },
  });
  containerWidth = 1000;
  act(() => notify());
  expect(handle).toHaveAttribute("aria-valuenow", "520");
  containerWidth = 768;
  act(() => notify());
  expect(screen.queryByRole("separator")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Draft")).toHaveValue("Unsaved");
  containerWidth = 1200;
  act(() => notify());
  expect(screen.getByRole("separator")).toHaveAttribute("aria-valuenow", "680");
});
it("ignores malformed preferences and tolerates unavailable browser storage", () => {
  localStorage.setItem(key, "Infinity");
  const view = render(<Example />);
  expect(screen.getByRole("separator")).toHaveAttribute("aria-valuenow", "384");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("blocked");
  });
  fireEvent.keyDown(screen.getByRole("separator"), { key: "ArrowLeft" });
  expect(screen.getByRole("separator")).toHaveAttribute("aria-valuenow", "400");
  view.rerender(<Example open={false} />);
  expect(screen.queryByRole("separator")).not.toBeInTheDocument();
});
it("cleans up the resize observer and retains panel close lifecycle", () => {
  const disconnect = vi.fn();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect = disconnect;
    },
  );
  const close = vi.fn(),
    after = vi.fn();
  const view = render(
    <WorkspaceFrame
      resizable
      panel={
        <WorkingPanel title="Content" onClose={close} onAfterClose={after}>
          Body
        </WorkingPanel>
      }
    >
      Main
    </WorkspaceFrame>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Close working panel" }));
  expect(close).toHaveBeenCalledOnce();
  view.unmount();
  expect(after).toHaveBeenCalledOnce();
  expect(disconnect).toHaveBeenCalledOnce();
});

it("clamps pointer drags and cancels selection suppression on lost capture and blur", () => {
  vi.stubGlobal("PointerEvent", MouseEvent);
  const capture = vi.fn();
  Object.defineProperty(HTMLElement.prototype, "setPointerCapture", {
    configurable: true,
    value: capture,
  });
  render(<Example />);
  const handle = screen.getByRole("separator");
  fireEvent.pointerDown(handle, { button: 0, clientX: 800 });
  expect(capture).toHaveBeenCalled();
  fireEvent.pointerMove(handle, { clientX: 500 });
  expect(handle).toHaveAttribute("aria-valuenow", "684");
  fireEvent.pointerMove(handle, { clientX: 0 });
  expect(handle).toHaveAttribute("aria-valuenow", "720");
  fireEvent.pointerMove(handle, { clientX: 1000 });
  expect(handle).toHaveAttribute("aria-valuenow", "384");
  fireEvent.lostPointerCapture(handle);
  expect(document.querySelector(".is-resizing")).toBeNull();
  fireEvent.pointerMove(handle, { clientX: 0 });
  expect(handle).toHaveAttribute("aria-valuenow", "384");
  fireEvent.pointerDown(handle, { button: 0, clientX: 800 });
  fireEvent(window, new Event("blur"));
  expect(document.querySelector(".is-resizing")).toBeNull();
  delete (HTMLElement.prototype as unknown as Record<string, unknown>)
    .setPointerCapture;
});
