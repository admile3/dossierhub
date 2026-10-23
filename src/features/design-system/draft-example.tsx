"use client";
import { useRef, useState } from "react";
import { usePanelDraft } from "@/components/shared/use-panel-draft";
import {
  WorkspaceFrame,
  WorkingPanel,
} from "@/components/shared/workspace-frame";
import { RecordModal } from "@/features/library/record-modal";
function Editor({
  onClose,
  onSaved,
  onAfterClose,
}: {
  onClose: () => void;
  onSaved: (name: string) => void;
  onAfterClose: () => void;
}) {
  const [fail, setFail] = useState(false);
  const [slow, setSlow] = useState(false);
  const session = usePanelDraft({
    initial: { title: "", items: [] as string[] },
    validate: (draft) => {
      if (draft.title.trim().length < 3)
        throw Error("Enter at least three characters.");
      return { ...draft, title: draft.title.trim() };
    },
    save: async (draft) => {
      if (slow) await new Promise((resolve) => setTimeout(resolve, 750));
      else await Promise.resolve();
      if (fail)
        throw Error(
          "Sample save failed. Draft retained; disable failure and retry.",
        );
      onSaved(draft.title);
    },
    onClose,
  });
  return (
    <>
      <WorkingPanel
        title="New sample item"
        eyebrow="LOCAL DRAFT"
        closeDisabled={session.busy}
        onClose={() => session.requestLeave()}
        onAfterClose={onAfterClose}
        footer={
          <>
            <button
              className="button button-secondary panel-cancel-action"
              disabled={session.busy}
              onClick={() => session.requestLeave()}
            >
              Cancel sample draft
            </button>
            <button
              className="button"
              disabled={session.busy}
              onClick={() => void session.submit()}
            >
              {session.busy ? "Saving sample…" : "Save sample draft"}
            </button>
          </>
        }
      >
        <div className="ui-stack">
          <label className="form-field">
            <span>Sample draft title</span>
            <input
              value={session.draft.title}
              onChange={(e) =>
                session.setDraft((old) => ({ ...old, title: e.target.value }))
              }
            />
          </label>
          <p role="status">
            {session.dirty
              ? "Unsaved sample changes"
              : session.saved
                ? "Sample saved locally"
                : "New unsaved item"}
          </p>
          <button
            type="button"
            className="button button-secondary"
            onClick={() =>
              session.setDraft((old) => ({
                ...old,
                items: [...old.items, `Related item ${old.items.length + 1}`],
              }))
            }
          >
            Stage sample relationship
          </button>
          <ul>
            {session.draft.items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <label className="ui-choice">
            <input
              type="checkbox"
              checked={fail}
              onChange={(e) => setFail(e.target.checked)}
            />
            Simulate sample save failure
          </label>
          <label className="ui-choice">
            <input
              type="checkbox"
              checked={slow}
              onChange={(event) => setSlow(event.target.checked)}
            />
            Simulate slow sample save
          </label>
          {session.error && <p role="alert">{session.error}</p>}
          <button
            type="button"
            className="button button-secondary"
            disabled={session.busy}
            onClick={() => session.requestLeave(session.reset)}
          >
            Reset sample draft
          </button>
        </div>
      </WorkingPanel>
      {session.confirmation && (
        <RecordModal
          titleId="app-confirmation-title"
          eyebrow="UNSAVED SAMPLE"
          closeLabel="Cancel discard confirmation"
          onRequestClose={session.confirmation.onCancel}
          onAfterClose={() => {}}
          message=""
          confirmation={session.confirmation}
        >
          <span />
        </RecordModal>
      )}
    </>
  );
}
export function DraftExample() {
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false),
    [saved, setSaved] = useState("");
  return (
    <div className="showcase-draft-demo">
      <WorkspaceFrame
        resizable
        panel={
          open ? (
            <Editor
              onClose={() => setOpen(false)}
              onSaved={setSaved}
              onAfterClose={() => trigger.current?.focus()}
            />
          ) : undefined
        }
      >
        <div className="ui-stack">
          <p>
            Prepare a complete draft and its relationships before saving. This
            sample never makes requests. Edit a title, then Cancel to try Keep
            Editing, Discard Changes or Save & Exit. Use the failure and
            slow-save options to inspect recovery and disabled states.
          </p>
          <button
            type="button"
            className="button"
            ref={trigger}
            onClick={() => setOpen(true)}
            disabled={open}
          >
            New sample draft
          </button>
          {saved && <p role="status">Last local save: {saved}</p>}
        </div>
      </WorkspaceFrame>
    </div>
  );
}
