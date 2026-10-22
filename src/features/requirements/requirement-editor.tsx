"use client";
import { useEffect, useRef, useState } from "react";
import { useGuardedHistory } from "@/features/library/modal-history";
import { RecordModal } from "@/features/library/record-modal";
import { TagPicker } from "@/features/tags/tag-picker";
import type { TagLabel } from "@/schemas/tag";
import type { Confirmation } from "@/components/shared/confirmation";
import {
  priorities,
  requirementStatuses,
  taskStatuses,
  requirementInputSchema,
  taskInputSchema,
  type RequirementInput,
  type TaskInput,
} from "@/schemas/requirement";

export function RequirementEditor({
  initial,
  task = false,
  areas,
  initialTags = [],
  onSave,
  onClose,
}: {
  initial: RequirementInput | TaskInput;
  task?: boolean;
  areas: string[];
  initialTags?: TagLabel[];
  onSave: (fields: RequirementInput | TaskInput) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [tags, setTags] = useState<TagLabel[]>(
    "tags" in initial
      ? initial.tags.map(
          (id) =>
            initialTags.find((tag) => tag.id === id) ?? {
              id,
              name: "Unavailable tag",
              status: "unavailable" as const,
            },
        )
      : [],
  );
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const submitting = useRef(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const trigger = useRef<HTMLElement | null>(null);
  useEffect(() => {
    trigger.current = document.activeElement as HTMLElement;
  }, []);
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (dirty || busy) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, [dirty, busy]);
  useGuardedHistory(onClose, (resume) => {
    if (submitting.current) return false;
    if (!dirty) return true;
    setConfirmation({
      title: "Discard changes?",
      description: "Your unsaved edits will be lost.",
      confirmLabel: "Discard Changes",
      cancelLabel: "Keep Editing",
      onCancel: () => setConfirmation(undefined),
      onConfirm: () => {
        setConfirmation(undefined);
        resume?.();
        onClose();
      },
    });
    return false;
  });
  function close() {
    if (busy) return;
    if (!dirty) return onClose();
    setConfirmation({
      title: "Discard changes?",
      description: "Your unsaved edits will be lost.",
      confirmLabel: "Discard Changes",
      cancelLabel: "Keep Editing",
      onConfirm: onClose,
      onCancel: () => setConfirmation(undefined),
    });
  }
  const set = (key: string, value: string) =>
    setDraft((old) => ({ ...old, [key]: value }));
  return (
    <RecordModal
      titleId="requirement-editor-title"
      eyebrow={task ? "REQUIREMENT TASK" : "ACADEMIC REQUIREMENT"}
      closeLabel="Close editor"
      className="requirements-editor-modal"
      onRequestClose={close}
      onAfterClose={() => trigger.current?.focus()}
      message=""
      confirmation={confirmation}
      footer={
        <>
          <button
            className="button button-secondary"
            disabled={busy}
            onClick={close}
          >
            Cancel
          </button>
          <button className="button" form="requirement-editor" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </>
      }
    >
      <h2 id="requirement-editor-title" className="record-title" tabIndex={-1}>
        {task ? "Task details" : "Requirement details"}
      </h2>
      <form
        id="requirement-editor"
        className="ui-stack"
        onSubmit={async (event) => {
          event.preventDefault();
          if (submitting.current) return;
          const parsed = (
            task ? taskInputSchema : requirementInputSchema
          ).safeParse(draft);
          if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? "Check the fields.");
            return;
          }
          submitting.current = true;
          setBusy(true);
          setError("");
          try {
            await onSave(parsed.data);
          } catch (error) {
            setError(
              error instanceof Error ? error.message : "Unable to save.",
            );
          } finally {
            submitting.current = false;
            setBusy(false);
          }
        }}
      >
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
        <fieldset disabled={busy} className="ui-stack">
          <label className="form-field">
            <span>Title</span>
            <input
              required
              maxLength={300}
              value={draft.title}
              onChange={(event) => set("title", event.target.value)}
            />
          </label>
          <label className="form-field">
            <span>Description</span>
            <textarea
              maxLength={task ? 1000 : 10000}
              rows={3}
              value={draft.description}
              onChange={(event) => set("description", event.target.value)}
            />
          </label>
          {"area" in draft && (
            <label className="form-field">
              <span>Academic area</span>
              <input
                required
                list="requirement-areas"
                maxLength={100}
                value={draft.area}
                onChange={(event) => set("area", event.target.value)}
              />
              <datalist id="requirement-areas">
                {areas.map((area) => (
                  <option key={area} value={area} />
                ))}
              </datalist>
              <small>
                Choose a suggestion or enter a custom academic area.
              </small>
            </label>
          )}
          <div className="requirements-form-grid">
            <label className="form-field">
              <span>{task ? "Task status" : "Requirement fulfillment"}</span>
              <select
                value={draft.status}
                onChange={(event) => set("status", event.target.value)}
              >
                {Object.entries(task ? taskStatuses : requirementStatuses).map(
                  ([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label className="form-field">
              <span>Priority</span>
              <select
                value={draft.priority}
                onChange={(event) => set("priority", event.target.value)}
              >
                {Object.entries(priorities).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              <span>
                {task ? "Due date (optional)" : "Target date (optional)"}
              </span>
              <input
                type="date"
                value={"dueDate" in draft ? draft.dueDate : draft.targetDate}
                onChange={(event) =>
                  set(task ? "dueDate" : "targetDate", event.target.value)
                }
              />
            </label>
          </div>
          {!task && (
            <p className="muted-text text-sm">
              Fulfillment is your explicit assessment. Completing tasks does not
              fulfill this requirement automatically.
            </p>
          )}
          {"tags" in draft && (
            <details>
              <summary>Organization · {draft.tags.length} tags</summary>
              <TagPicker
                value={tags}
                allowCreate={false}
                onChange={(value) => {
                  setTags(value);
                  setDraft((old) => ({
                    ...old,
                    tags: value.map((tag) => tag.id),
                  }));
                }}
              />
            </details>
          )}
        </fieldset>
      </form>
    </RecordModal>
  );
}
