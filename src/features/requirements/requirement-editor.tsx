"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { WorkingPanel } from "@/components/shared/workspace-frame";
import {
  usePanelDraft,
  type DraftGuard,
} from "@/components/shared/use-panel-draft";
import { CreatableSelect } from "@/components/shared/creatable-select";
import { RecordModal } from "@/features/library/record-modal";
import { TagPicker } from "@/features/tags/tag-picker";
import { ReferencePicker } from "@/features/references/reference-picker";
import type { ReferenceResolution } from "@/schemas/reference";
import type { TagLabel } from "@/schemas/tag";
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
  creating = false,
  readOnly = false,
  areas,
  initialTags = [],
  initialRecords = [],
  onSave,
  onClose,
  onGuard,
  onDismiss,
  onAfterClose,
}: {
  initial: RequirementInput | TaskInput;
  task?: boolean;
  creating?: boolean;
  readOnly?: boolean;
  areas: string[];
  initialTags?: TagLabel[];
  initialRecords?: ReferenceResolution[];
  onSave: (
    fields: RequirementInput | TaskInput,
    initialTasks?: TaskInput[],
    creationId?: string,
  ) => Promise<void>;
  onClose: () => void;
  onDismiss?: () => void;
  onAfterClose?: () => void;
  onGuard?: (guard: DraftGuard | null) => void;
}) {
  const id = useId(),
    trigger = useRef<HTMLElement | null>(null);
  const [creationId] = useState(() =>
    crypto.randomUUID().replaceAll("-", "").slice(0, 20),
  );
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
  const [records, setRecords] = useState<
      { ref: { id: string }; title: string }[]
    >([]),
    [picker, setPicker] = useState(false);
  const session = usePanelDraft({
    initial: { fields: initial, initialTasks: [] as TaskInput[] },
    validate(value) {
      const parsed = (
        task ? taskInputSchema : requirementInputSchema
      ).safeParse(value.fields);
      if (!parsed.success)
        throw Error(parsed.error.issues[0]?.message ?? "Check the fields.");
      if (value.initialTasks.length > 100)
        throw Error("A requirement supports at most 100 tasks.");
      return {
        fields: parsed.data,
        initialTasks: value.initialTasks.map((item, index) => {
          const task = taskInputSchema.safeParse(item);
          if (!task.success)
            throw Error(
              `Task ${index + 1}: ${task.error.issues[0]?.message ?? "Check the fields."}`,
            );
          return task.data;
        }),
      };
    },
    save: (value) =>
      onSave(
        value.fields,
        creating ? value.initialTasks : undefined,
        creating ? creationId : undefined,
      ),
    onClose,
  });
  const { busy, error, confirmation } = session,
    draft = session.draft.fields;
  useEffect(() => {
    trigger.current = document.activeElement as HTMLElement;
    return () => {
      if (trigger.current?.isConnected) trigger.current.focus();
    };
  }, []);
  useLayoutEffect(() => {
    onGuard?.(session.requestLeave);
    return () => onGuard?.(null);
  });
  function set(key: string, value: string) {
    session.setDraft((old) => ({
      ...old,
      fields: { ...old.fields, [key]: value },
    }));
  }
  function setDraft(
    update: (
      fields: RequirementInput | TaskInput,
    ) => RequirementInput | TaskInput,
  ) {
    session.setDraft((old) => ({ ...old, fields: update(old.fields) }));
  }
  function updateTask(index: number, key: string, value: string) {
    session.setDraft((old) => ({
      ...old,
      initialTasks: old.initialTasks.map((item, i) =>
        i === index ? { ...item, [key]: value } : item,
      ),
    }));
  }
  const footer = (
    <>
      <button
        type="button"
        className="button button-secondary panel-cancel-action"
        disabled={busy}
        onClick={() => session.requestLeave()}
      >
        Cancel
      </button>
      {!readOnly && (
        <button type="submit" className="button" form={id} disabled={busy}>
          {busy ? "Saving…" : creating ? "Create Requirement" : "Save changes"}
        </button>
      )}
    </>
  );
  const form = (
    <form
      id={id}
      className="ui-stack"
      aria-busy={busy}
      onSubmit={(event) => {
        event.preventDefault();
        if (!readOnly) void session.submit();
      }}
    >
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
      {readOnly && (
        <p className="muted-text">
          Archived requirement: task details are read-only. Restore the
          requirement to make changes.
        </p>
      )}
      <fieldset disabled={busy || readOnly} className="ui-stack">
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
          <CreatableSelect
            label="Academic area"
            value={draft.area}
            options={areas}
            onChange={(value) => set("area", value)}
          />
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
            <summary>Global Tags · {draft.tags.length} tags</summary>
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
        {creating && (
          <section className="ui-stack">
            <h3>Staged tasks ({session.draft.initialTasks.length})</h3>
            {session.draft.initialTasks.map((item, index) => (
              <fieldset key={index} className="staged-task">
                <legend>Task {index + 1}</legend>
                {(["title", "description", "dueDate"] as const).map((field) => (
                  <label key={field} className="form-field">
                    <span>
                      Task {index + 1}{" "}
                      {field === "dueDate" ? "due date" : field}
                    </span>
                    <input
                      type={field === "dueDate" ? "date" : "text"}
                      maxLength={field === "title" ? 300 : 1000}
                      value={item[field]}
                      onChange={(event) =>
                        updateTask(index, field, event.target.value)
                      }
                    />
                  </label>
                ))}
                <label className="form-field">
                  <span>Task {index + 1} status</span>
                  <select
                    value={item.status}
                    onChange={(event) =>
                      updateTask(index, "status", event.target.value)
                    }
                  >
                    {Object.entries(taskStatuses).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  <span>Task {index + 1} priority</span>
                  <select
                    value={item.priority}
                    onChange={(event) =>
                      updateTask(index, "priority", event.target.value)
                    }
                  >
                    {Object.entries(priorities).map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() =>
                    session.setDraft((old) => ({
                      ...old,
                      initialTasks: old.initialTasks.filter(
                        (_, i) => i !== index,
                      ),
                    }))
                  }
                >
                  Remove task {index + 1}
                </button>
              </fieldset>
            ))}
            <button
              type="button"
              className="button button-secondary"
              disabled={session.draft.initialTasks.length >= 100}
              onClick={() =>
                session.setDraft((old) => ({
                  ...old,
                  initialTasks: [
                    ...old.initialTasks,
                    {
                      title: "",
                      description: "",
                      status: "not_started",
                      priority: "normal",
                      dueDate: "",
                    },
                  ],
                }))
              }
            >
              Add staged task
            </button>
            <p className="muted-text text-sm">
              Tasks and links remain unsaved until Create Requirement.
            </p>
          </section>
        )}
        {"relatedRecords" in draft && (
          <section className="ui-stack">
            <h3>Linked academic records ({draft.relatedRecords.length})</h3>
            {draft.relatedRecords.map((ref) => (
              <div className="ui-inline" key={ref.id}>
                <span>
                  {records.find((item) => item.ref.id === ref.id)?.title ??
                    initialRecords.find((item) => item.ref.id === ref.id)
                      ?.title ??
                    "Existing record"}
                </span>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-label={`Remove record ${ref.id}`}
                  onClick={() =>
                    session.setDraft((old) => ({
                      ...old,
                      fields: {
                        ...old.fields,
                        relatedRecords:
                          "relatedRecords" in old.fields
                            ? old.fields.relatedRecords.filter(
                                (item) => item.id !== ref.id,
                              )
                            : [],
                      },
                    }))
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              type="button"
              className="button button-secondary"
              disabled={draft.relatedRecords.length >= 20}
              onClick={() => setPicker(true)}
            >
              Link Records
            </button>
          </section>
        )}
      </fieldset>
    </form>
  );
  return (
    <>
      <WorkingPanel
        title={
          task
            ? "Task details"
            : creating
              ? "New requirement"
              : "Edit requirement"
        }
        eyebrow={task ? "REQUIREMENT TASK" : "REQUIREMENT"}
        backAction={
          task && (
            <button
              type="button"
              className="button button-text panel-back"
              disabled={busy}
              onClick={() => session.requestLeave()}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Back to requirement
            </button>
          )
        }
        onClose={() => session.requestLeave(onDismiss ?? onClose)}
        onAfterClose={onAfterClose ?? (() => {})}
        closeDisabled={busy}
        footer={footer}
      >
        <div className="requirement-panel-content">{form}</div>
      </WorkingPanel>
      {confirmation && (
        <RecordModal
          titleId="app-confirmation-title"
          eyebrow="UNSAVED CHANGES"
          closeLabel="Cancel discard confirmation"
          onRequestClose={confirmation.onCancel}
          onAfterClose={() => {}}
          message=""
          confirmation={confirmation}
        >
          <span />
        </RecordModal>
      )}
      {picker && "relatedRecords" in draft && (
        <RecordModal
          titleId="calendar-record-picker-heading"
          eyebrow="ACADEMIC RECORDS"
          className="calendar-picker-modal requirements-picker-modal"
          closeLabel="Close record picker"
          onRequestClose={() => setPicker(false)}
          onAfterClose={() => {}}
          message=""
        >
          <ReferencePicker
            contextLabel="requirement"
            allowDocuments={false}
            multi={{
              linkedIds: draft.relatedRecords.map((ref) => ref.id),
              onConfirm: (items) => {
                setRecords((old) => [
                  ...old,
                  ...items.map((item) => ({
                    ref: item.ref,
                    title: item.title,
                  })),
                ]);
                setDraft((old) => ({
                  ...old,
                  relatedRecords: [
                    ...("relatedRecords" in old ? old.relatedRecords : []),
                    ...items.map((item) => ({
                      type: "academicRecord" as const,
                      id: item.ref.id,
                    })),
                  ],
                }));
                setPicker(false);
              },
            }}
            onCancel={() => setPicker(false)}
          />
        </RecordModal>
      )}
    </>
  );
}
