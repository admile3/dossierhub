// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { ToastProvider, useToast } from "@/components/shared/toast-provider";
import { CopyReferenceLink } from "@/features/references/copy-reference-link";
import { RecordForm } from "@/features/library/record-form";
function Controls() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.success("Saved")}>Success</button>
      <button onClick={() => toast.info("Filters cleared")}>Information</button>
      <button
        onClick={() => toast.error("Unable to save", "Please try again.")}
      >
        Error
      </button>
    </>
  );
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
it("announces politely without moving focus, deduplicates repeated success and expires around two seconds", () => {
  render(
    <ToastProvider>
      <Controls />
    </ToastProvider>,
  );
  const button = screen.getByRole("button", { name: "Success" });
  button.focus();
  fireEvent.click(button);
  act(() => vi.advanceTimersByTime(17));
  expect(screen.getByRole("status")).toHaveTextContent("Saved");
  expect(button).toHaveFocus();
  act(() => vi.advanceTimersByTime(983));
  fireEvent.click(button);
  expect(document.querySelectorAll("[data-toast-viewport]")).toHaveLength(1);
  act(() => vi.advanceTimersByTime(1000));
  act(() => vi.advanceTimersByTime(150));
  expect(
    screen.queryByRole("region", { name: "success notification" }),
  ).not.toBeInTheDocument();
});
it("replaces the old message and timer rather than stacking notifications", () => {
  render(
    <ToastProvider>
      <Controls />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByText("Success"));
  act(() => vi.advanceTimersByTime(1000));
  fireEvent.click(screen.getByText("Information"));
  act(() => vi.advanceTimersByTime(1100));
  expect(
    screen.getByRole("region", { name: "info notification" }),
  ).toHaveTextContent("Filters cleared");
  expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  act(() => vi.advanceTimersByTime(900));
  act(() => vi.advanceTimersByTime(150));
  expect(
    screen.queryByRole("region", { name: "info notification" }),
  ).not.toBeInTheDocument();
});
it("keeps errors for five seconds, announces assertively, and supports focused dismissal without losing the action's focus", () => {
  render(
    <ToastProvider>
      <Controls />
    </ToastProvider>,
  );
  const button = screen.getByText("Error");
  button.focus();
  fireEvent.click(button);
  act(() => vi.advanceTimersByTime(17));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Unable to save. Please try again.",
  );
  act(() => vi.advanceTimersByTime(4982));
  expect(
    screen.getByRole("region", { name: "error notification" }),
  ).toBeInTheDocument();
  const dismiss = screen.getByRole("button", { name: "Dismiss notification" });
  act(() => dismiss.focus());
  act(() => vi.advanceTimersByTime(10000));
  expect(dismiss).toBeInTheDocument();
  fireEvent.keyDown(dismiss, { key: "Escape" });
  expect(button).toHaveFocus();
  act(() => vi.advanceTimersByTime(150));
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
  fireEvent.click(button);
  act(() => vi.advanceTimersByTime(5000));
  act(() => vi.advanceTimersByTime(150));
  expect(screen.queryByRole("region")).not.toBeInTheDocument();
});
it("places notifications inside an active native dialog and cleans timers/observer on unmount", () => {
  const disconnected = vi.spyOn(MutationObserver.prototype, "disconnect");
  const view = render(
    <ToastProvider>
      <dialog open>
        <Controls />
      </dialog>
    </ToastProvider>,
  );
  fireEvent.click(screen.getByText("Error"));
  expect(screen.getByRole("region").closest("dialog")).not.toBeNull();
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
  expect(disconnected).toHaveBeenCalled();
});
it("shows copied only after the clipboard resolves, and retains manual recovery on rejection", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  let resolve!: () => void;
  const writeText = vi.fn(
    () =>
      new Promise<void>((done) => {
        resolve = done;
      }),
  );
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  try {
    render(
      <ToastProvider>
        <CopyReferenceLink
          reference={{ type: "academicRecord", id: "A".repeat(20) }}
          title="Record"
        />
      </ToastProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Copy link to Record" }),
    );
    expect(screen.queryByText("Link copied")).not.toBeInTheDocument();
    await act(async () => resolve());
    expect(screen.getByText("Link copied")).toBeInTheDocument();
    writeText.mockRejectedValueOnce(Error("Blocked"));
    fireEvent.click(
      screen.getByRole("button", { name: "Copy link to Record" }),
    );
    await act(async () => {});
    expect(
      screen.getByRole("region", { name: "error notification" }),
    ).toHaveTextContent("Unable to copy link");
    expect(screen.getByLabelText("Item link")).toHaveValue(
      new URL(`/library?record=${"A".repeat(20)}`, location.origin).href,
    );
  } finally {
    if (descriptor) Object.defineProperty(navigator, "clipboard", descriptor);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});
it.each([true, false])(
  "reports confirmed record persistence=%s accurately and preserves inline save errors",
  async (ok) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok,
        json: async () =>
          ok ? { id: "A".repeat(20) } : { error: "Save denied" },
      }),
    );
    render(
      <ToastProvider>
        <RecordForm
          onSaved={vi.fn().mockResolvedValue(undefined)}
          onCancel={vi.fn()}
        />
      </ToastProvider>,
    );
    fireEvent.change(screen.getByLabelText("Title (required)"), {
      target: { value: "New paper" },
    });
    fireEvent.change(screen.getByLabelText("Accomplishment date (required)"), {
      target: { value: "2026-10-20" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    await act(async () => {});
    expect(
      screen.getByRole("region", {
        name: ok ? "success notification" : "error notification",
      }),
    ).toHaveTextContent(ok ? "Record created" : "Unable to save record");
    if (!ok) {
      expect(screen.getByText("Save denied")).toBeInTheDocument();
      expect(screen.queryByText("Record created")).not.toBeInTheDocument();
    }
  },
);
it("survives a toast's portal target detaching during a modal transition", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "showPopover",
  );
  const show = vi.fn(function (this: HTMLElement) {
    if (!this.isConnected) throw new DOMException("Disconnected popover");
  });
  Object.defineProperty(HTMLElement.prototype, "showPopover", {
    configurable: true,
    value: show,
  });
  const dialog = document.createElement("dialog");
  dialog.open = true;
  document.body.append(dialog);
  try {
    render(
      <ToastProvider>
        <Controls />
      </ToastProvider>,
    );
    dialog.remove(); // Observer delivery follows the synchronous notification render.
    expect(() =>
      fireEvent.click(screen.getByRole("button", { name: "Success" })),
    ).not.toThrow();
    await act(async () => {});
    expect(
      screen.getByRole("region", { name: "success notification" }),
    ).toBeInTheDocument();
    expect(show).toHaveBeenCalled();
    expect(show.mock.contexts.every((element) => element.isConnected)).toBe(
      true,
    );
  } finally {
    dialog.remove();
    if (descriptor)
      Object.defineProperty(HTMLElement.prototype, "showPopover", descriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
  }
});

it("issues one error per rejected creation and retains the draft for retry", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ error: "Save denied" }),
    });
  vi.stubGlobal("fetch", fetcher);
  const onSaved = vi.fn();
  const { result } = renderHook(useToast, {
    wrapper: ({ children }) => (
      <ToastProvider>
        {children}
        <RecordForm onSaved={onSaved} onCancel={vi.fn()} />
      </ToastProvider>
    ),
  });
  const error = vi.spyOn(result.current, "error");
  const success = vi.spyOn(result.current, "success");
  const title = screen.getByLabelText("Title (required)");
  const date = screen.getByLabelText("Accomplishment date (required)");
  fireEvent.change(title, { target: { value: "New paper" } });
  fireEvent.change(date, { target: { value: "2026-10-20" } });
  for (const attempt of [1, 2]) {
    fireEvent.click(screen.getByRole("button", { name: "Save record" }));
    await act(async () => {});
    expect(error).toHaveBeenCalledTimes(attempt);
    expect(error).toHaveBeenCalledWith("Unable to save record");
    expect(success).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(screen.getByText("Save denied")).toBeVisible();
    expect(screen.queryByText("Saving your record…")).not.toBeInTheDocument();
    expect(title).toHaveValue("New paper");
    expect(date).toHaveValue("2026-10-20");
  }
});
it("keeps a lost creation response uncertain and blocks duplicate submission", async () => {
  const fetcher = vi.fn().mockRejectedValue(Error("offline"));
  vi.stubGlobal("fetch", fetcher);
  render(
    <ToastProvider>
      <RecordForm onSaved={vi.fn()} onCancel={vi.fn()} />
    </ToastProvider>,
  );
  fireEvent.change(screen.getByLabelText("Title (required)"), {
    target: { value: "New paper" },
  });
  fireEvent.change(screen.getByLabelText("Accomplishment date (required)"), {
    target: { value: "2026-10-20" },
  });
  const save = screen.getByRole("button", { name: "Save record" });
  fireEvent.click(save);
  await act(async () => {});
  expect(screen.getByRole("alert")).toHaveTextContent(
    "A creation response may have been lost",
  );
  fireEvent.click(save);
  await act(async () => {});
  expect(screen.getByRole("alert")).toHaveTextContent(
    "automatic retry is blocked",
  );
  expect(fetcher).toHaveBeenCalledOnce();
  expect(
    screen.queryByRole("region", { name: /notification/ }),
  ).not.toBeInTheDocument();
  expect(screen.getByLabelText("Title (required)")).toHaveValue("New paper");
});
