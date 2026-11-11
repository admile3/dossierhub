// @vitest-environment jsdom
import "./helpers/native-dialog";
import { useState } from "react";
import { RecordModal } from "@/features/library/record-modal";
import { afterEach, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { DraftExample } from "@/features/design-system/draft-example";
import {
  usePanelDraft,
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

it("keeps validation and persistence failures in the shared decision dialog, then saves and exits", async () => {
  render(<DraftExample />);
  fireEvent.click(screen.getByRole("button", { name: "New sample draft" }));
  fireEvent.change(screen.getByLabelText("Sample draft title"), {
    target: { value: "x" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Cancel sample draft" }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  expect(await screen.findByRole("dialog")).toHaveClass(
    "unsaved-confirmation-modal",
  );
  expect(
    within(screen.getByRole("dialog")).getByRole("alert"),
  ).toHaveTextContent("Keep Editing to correct");
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  fireEvent.change(screen.getByLabelText("Sample draft title"), {
    target: { value: "Academic objective" },
  });
  fireEvent.click(screen.getByLabelText("Simulate sample save failure"));
  fireEvent.click(screen.getByRole("button", { name: "Cancel sample draft" }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  await waitFor(() =>
    expect(
      within(screen.getByRole("dialog")).getByRole("alert"),
    ).toHaveTextContent("Draft retained"),
  );
  expect(screen.getByLabelText("Sample draft title")).toHaveValue(
    "Academic objective",
  );
  fireEvent.click(screen.getByRole("button", { name: "Keep Editing" }));
  fireEvent.click(screen.getByLabelText("Simulate sample save failure"));
  fireEvent.click(screen.getByRole("button", { name: "Cancel sample draft" }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  await screen.findByText("Last local save: Academic objective");
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
});

it("retains the first pending intent, blocks duplicate submits and dismissal, and retries the same intent", async () => {
  const a = vi.fn(),
    b = vi.fn();
  let finish!: () => void;
  const save = vi
    .fn()
    .mockRejectedValueOnce(Error("Write unavailable"))
    .mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
  function Harness() {
    const edit = usePanelDraft({
      initial: "",
      validate: (value) => value,
      save,
      onClose: () => {},
    });
    return (
      <>
        <input
          aria-label="Draft"
          value={edit.draft}
          onChange={(e) => edit.setDraft(e.target.value)}
        />
        <button onClick={() => edit.requestLeave(a)}>Exit A</button>
        <button onClick={() => edit.requestLeave(b)}>Exit B</button>
        {edit.confirmation && (
          <RecordModal
            titleId="app-confirmation-title"
            confirmation={edit.confirmation}
            onRequestClose={edit.confirmation.onCancel}
            onAfterClose={() => {}}
            message=""
          >
            <span />
          </RecordModal>
        )}
      </>
    );
  }
  render(<Harness />);
  fireEvent.change(screen.getByLabelText("Draft"), {
    target: { value: "Scholarly draft" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Exit A" }));
  fireEvent.click(screen.getByRole("button", { name: "Exit B" }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  await screen.findByText(/Write unavailable/);
  expect(a).not.toHaveBeenCalled();
  expect(b).not.toHaveBeenCalled();
  const button = screen.getByRole("button", { name: "Save & Exit" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(save).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Keep Editing" })).toBeDisabled();
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { cancelable: true }),
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(a).not.toHaveBeenCalled();
  await act(async () => finish());
  await waitFor(() => expect(a).toHaveBeenCalledOnce());
  expect(b).not.toHaveBeenCalled();
});

it("completes a captured navigation even if the persistence handler unmounts its editor", async () => {
  const navigate = vi.fn();
  function Editor({ commit }: { commit: () => void }) {
    const edit = usePanelDraft({
      initial: "",
      validate: (value) => value,
      save: async () => {
        commit();
        await Promise.resolve();
      },
      onClose: () => {},
    });
    return (
      <>
        <input
          aria-label="Unmounting draft"
          value={edit.draft}
          onChange={(e) => edit.setDraft(e.target.value)}
        />
        <button onClick={() => edit.requestLeave(navigate)}>
          Leave after save
        </button>
        {edit.confirmation && (
          <RecordModal
            titleId="app-confirmation-title"
            confirmation={edit.confirmation}
            onRequestClose={edit.confirmation.onCancel}
            onAfterClose={() => {}}
            message=""
          >
            <span />
          </RecordModal>
        )}
      </>
    );
  }
  function Owner() {
    const [open, setOpen] = useState(true);
    return open ? <Editor commit={() => setOpen(false)} /> : <p>Committed</p>;
  }
  render(<Owner />);
  fireEvent.change(screen.getByLabelText("Unmounting draft"), {
    target: { value: "Draft" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Leave after save" }));
  fireEvent.click(screen.getByRole("button", { name: "Save & Exit" }));
  await screen.findByText("Committed");
  await waitFor(() => expect(navigate).toHaveBeenCalledOnce());
});

it("keeps an unsupported unsaved dialog safely limited to Keep Editing and Discard", () => {
  const cancel = vi.fn(),
    discard = vi.fn();
  render(
    <RecordModal
      titleId="app-confirmation-title"
      confirmation={{
        kind: "unsaved",
        title: "Unsaved changes",
        description: "No compatible save handler.",
        cancelLabel: "Keep Editing",
        confirmLabel: "Discard Changes",
        onCancel: cancel,
        onConfirm: discard,
      }}
      onRequestClose={cancel}
      onAfterClose={() => {}}
      message=""
    >
      <span />
    </RecordModal>,
  );
  expect(
    screen.queryByRole("button", { name: "Save & Exit" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Discard Changes" }));
  expect(discard).toHaveBeenCalledOnce();
});

it("restores the invoking editor control after Escape dismisses an unsaved decision", () => {
  render(<DraftExample />);
  fireEvent.click(screen.getByRole("button", { name: "New sample draft" }));
  fireEvent.change(screen.getByLabelText("Sample draft title"), {
    target: { value: "Draft" },
  });
  const cancel = screen.getByRole("button", { name: "Cancel sample draft" });
  cancel.focus();
  fireEvent.click(cancel);
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { cancelable: true }),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(cancel).toHaveFocus();
  expect(screen.getByLabelText("Sample draft title")).toHaveValue("Draft");
});
