// @vitest-environment jsdom
import "./helpers/native-dialog";
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { DraftExample } from "@/features/design-system/draft-example";
import {
  requestPanelNavigation,
  hasActivePanelDraft,
} from "@/components/shared/use-panel-draft";
import { CreatableSelect } from "@/components/shared/creatable-select";
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it("stages and validates local drafts, retains failed saves, retries and guards edits after success", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  render(<DraftExample />);
  fireEvent.click(screen.getByRole("button", { name: "New sample draft" }));
  expect(hasActivePanelDraft()).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Save sample draft" }));
  expect(screen.getByRole("alert")).toHaveTextContent("three characters");
  fireEvent.change(screen.getByLabelText("Sample draft title"), {
    target: { value: "Review objective" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Stage sample relationship" }),
  );
  fireEvent.click(screen.getByLabelText("Simulate sample save failure"));
  fireEvent.click(screen.getByRole("button", { name: "Save sample draft" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Draft retained");
  expect(screen.getByText("Related item 1")).toBeVisible();
  fireEvent.click(screen.getByLabelText("Simulate sample save failure"));
  fireEvent.click(screen.getByRole("button", { name: "Save sample draft" }));
  await screen.findByText("Sample saved locally");
  fireEvent.change(screen.getByLabelText("Sample draft title"), {
    target: { value: "New changes" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Cancel sample draft" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByLabelText("Sample draft title")).toHaveValue(
    "New changes",
  );
  const pendingUnload = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(pendingUnload);
  expect(pendingUnload.defaultPrevented).toBe(true);
  const proceed = vi.fn(() => {
    const approvedUnload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(approvedUnload);
    expect(approvedUnload.defaultPrevented).toBe(false);
  });
  act(() => {
    expect(requestPanelNavigation(proceed)).toBe(false);
  });
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  expect(proceed).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
  await waitFor(() => expect(hasActivePanelDraft()).toBe(false));
});
it("offers every area, normalizes existing options, creates only explicitly and consumes Escape", () => {
  const change = vi.fn();
  render(
    <CreatableSelect
      label="Academic area"
      value="Teaching"
      options={["Teaching", "Research", "research", "Service"]}
      onChange={change}
    />,
  );
  const field = screen.getByRole("combobox");
  fireEvent.focus(field);
  expect(screen.getAllByRole("option")).toHaveLength(3);
  fireEvent.change(field, { target: { value: "  Custom   Area " } });
  expect(change).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: "Enter" });
  expect(change).toHaveBeenCalledWith("Custom Area");
  fireEvent.focus(field);
  fireEvent.change(field, { target: { value: "research" } });
  expect(
    screen.queryByRole("option", { name: /Create/ }),
  ).not.toBeInTheDocument();
  fireEvent.keyDown(field, { key: "Escape" });
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});

it("resets a full staged draft only after explicit discard confirmation", () => {
  render(<DraftExample />);
  fireEvent.click(screen.getByRole("button", { name: "New sample draft" }));
  fireEvent.change(screen.getByLabelText("Sample draft title"), {
    target: { value: "Unsaved sample" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Stage sample relationship" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Reset sample draft" }));
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  expect(screen.getByText("Related item 1")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Reset sample draft" }));
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  expect(screen.getByLabelText("Sample draft title")).toHaveValue("");
  expect(screen.queryByText("Related item 1")).not.toBeInTheDocument();
  expect(screen.getByText("New unsaved item")).toBeVisible();
});
