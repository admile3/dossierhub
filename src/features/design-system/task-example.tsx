"use client";
import { useId } from "react";
import { ArrowLeft } from "lucide-react";
import { WorkingPanel } from "@/components/shared/workspace-frame";
import { usePanelDraft } from "@/components/shared/use-panel-draft";
import { RecordModal } from "@/features/library/record-modal";
export type SampleTask = {
  title: string;
  description: string;
  date: string;
  priority: "low" | "normal" | "high";
  status: "not_started" | "in_progress";
  complete: boolean;
};
/** Local sample only; uses the real shared draft lifecycle and one panel slot. */
export function SampleTaskEditor({
  initial,
  onClose,
  onDismiss,
  onSave,
}: {
  initial: SampleTask;
  onClose: () => void;
  onDismiss: () => void;
  onSave: (value: SampleTask) => void;
}) {
  const id = useId();
  const session = usePanelDraft({
    initial,
    validate(value) {
      if (!value.title.trim()) throw Error("Enter a sample task title.");
      return { ...value, title: value.title.trim() };
    },
    async save(value) {
      onSave(value);
    },
    onClose,
  });
  const { draft, busy } = session;
  return (
    <>
      <WorkingPanel
        title="Sample task details"
        eyebrow="LOCAL SAMPLE TASK"
        backAction={
          <button
            className="button button-text panel-back"
            disabled={busy}
            onClick={() => session.requestLeave()}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back to sample requirement
          </button>
        }
        onClose={() => session.requestLeave(onDismiss)}
        onAfterClose={() => {}}
        closeDisabled={busy}
        footer={
          <>
            <button
              className="button button-secondary panel-cancel-action"
              disabled={busy}
              onClick={() => session.requestLeave()}
            >
              Cancel
            </button>
            <button form={id} type="submit" className="button" disabled={busy}>
              Save sample task
            </button>
          </>
        }
      >
        <form
          id={id}
          className="showcase-stack"
          onSubmit={(event) => {
            event.preventDefault();
            void session.submit();
          }}
        >
          <p className="muted-text">
            Local demonstration only. No API requests or Firebase writes.
          </p>
          {session.error && <p role="alert">{session.error}</p>}
          <label className="form-field">
            <span>Sample task title</span>
            <input
              value={draft.title}
              onChange={(e) =>
                session.setDraft((old) => ({ ...old, title: e.target.value }))
              }
            />
          </label>
          <label className="form-field">
            <span>Sample task notes</span>
            <textarea
              value={draft.description}
              onChange={(e) =>
                session.setDraft((old) => ({
                  ...old,
                  description: e.target.value,
                }))
              }
            />
          </label>
          <label className="form-field">
            <span>Sample task due date</span>
            <input
              type="date"
              value={draft.date}
              onChange={(e) =>
                session.setDraft((old) => ({ ...old, date: e.target.value }))
              }
            />
          </label>
          <label className="form-field">
            <span>Sample task priority</span>
            <select
              value={draft.priority}
              onChange={(e) =>
                session.setDraft((old) => ({
                  ...old,
                  priority: e.target.value as SampleTask["priority"],
                }))
              }
            >
              {["low", "normal", "high"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Sample task status</span>
            <select
              value={draft.complete ? "complete" : draft.status}
              onChange={(e) =>
                session.setDraft((old) => ({
                  ...old,
                  complete: e.target.value === "complete",
                  status:
                    e.target.value === "complete"
                      ? old.status
                      : (e.target.value as SampleTask["status"]),
                }))
              }
            >
              <option value="not_started">Not started</option>
              <option value="in_progress">In progress</option>
              <option value="complete">Complete</option>
            </select>
          </label>
        </form>
      </WorkingPanel>
      {session.confirmation && (
        <RecordModal
          titleId="app-confirmation-title"
          eyebrow="UNSAVED SAMPLE"
          closeLabel="Cancel sample discard"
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
