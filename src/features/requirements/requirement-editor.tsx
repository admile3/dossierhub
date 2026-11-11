"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { LinkedRecordRow } from "@/features/references/linked-record-row";
import { ArrowLeft, Plus } from "lucide-react";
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
import {
  normalizeTagName,
  tagIdSchema,
  tagNameSchema,
  type TagLabel,
} from "@/schemas/tag";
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
  externalHistory = false,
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
  onOpenRecord,
}: {
  externalHistory?: boolean;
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
  onOpenRecord?: (id: string) => void;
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
  const createdTags = useRef(new Map<string, string>());
  const [tagSaveWarning, setTagSaveWarning] = useState("");
  const [records, setRecords] = useState<ReferenceResolution[]>([]),
    [picker, setPicker] = useState(false);
  const session = usePanelDraft({
    externalHistory,
    initial: {
      fields: initial,
      initialTasks: [] as TaskInput[],
      newTags: [] as string[],
    },
    validate(value) {
      const parsed = (
        task ? taskInputSchema : requirementInputSchema
      ).safeParse(value.fields);
      if (!parsed.success)
        throw Error(parsed.error.issues[0]?.message ?? "Check the fields.");
      if (value.initialTasks.length > 100)
        throw Error("A requirement supports at most 100 tasks.");
      const newTags = [
        ...new Map(
          value.newTags.map((name) => {
            const parsed = tagNameSchema.parse(name);
            return [normalizeTagName(parsed), parsed];
          }),
        ).values(),
      ];
      if (
        "tags" in parsed.data &&
        parsed.data.tags.length + newTags.length > 30
      )
        throw Error("Choose at most 30 tags.");
      return {
        fields: parsed.data,
        newTags,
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
    save: async (value) => {
      const ids = [] as string[];
      try {
        for (const name of value.newTags) {
          const normalized = normalizeTagName(name);
          let id = createdTags.current.get(normalized);
          if (!id) {
            const response = await fetch("/api/tags", {
              method: "POST",
              credentials: "same-origin",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name }),
            });
            const tag = await response.json();
            if (!response.ok) throw Error(tag.error ?? "Unable to create tag.");
            id = tagIdSchema.parse(tag.id);
            createdTags.current.set(normalized, id);
          }
          ids.push(id);
        }
        await onSave(
          {
            ...value.fields,
            ...("tags" in value.fields
              ? { tags: [...new Set([...value.fields.tags, ...ids])] }
              : {}),
          },
          creating ? value.initialTasks : undefined,
          creating ? creationId : undefined,
        );
      } catch (error) {
        if (value.newTags.length)
          setTagSaveWarning(
            "Some tags may already exist in Global Tags. Your draft is retained; retrying reuses existing names. Cancelling does not delete created tags.",
          );
        throw error;
      }
    },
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
      {tagSaveWarning && (
        <p role="status" className="muted-text text-sm">
          {tagSaveWarning}
        </p>
      )}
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
            <summary>
              Global Tags · {draft.tags.length + session.draft.newTags.length}{" "}
              tags
            </summary>
            <TagPicker
              value={tags}
              onCreate={(name) => {
                const normalized = normalizeTagName(name);
                session.setDraft((old) => ({
                  ...old,
                  newTags: old.newTags.some(
                    (item) => normalizeTagName(item) === normalized,
                  )
                    ? old.newTags
                    : [...old.newTags, name],
                }));
                return { id: `draft:${normalized}`, name, status: "active" };
              }}
              stagedIds={tags
                .filter((tag) => tag.id.startsWith("draft:"))
                .map((tag) => tag.id)}
              creationHint="New tag names stay in this draft until Save. Saving creates reusable Global Tags before saving the requirement; created tags may remain if that save fails or you cancel afterward."
              onChange={(value) => {
                setTags(value);
                session.setDraft((old) => ({
                  ...old,
                  fields: {
                    ...old.fields,
                    tags: value
                      .filter((tag) => tagIdSchema.safeParse(tag.id).success)
                      .map((tag) => tag.id),
                  },
                  newTags: old.newTags.filter((name) =>
                    value.some(
                      (tag) => tag.id === `draft:${normalizeTagName(name)}`,
                    ),
                  ),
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
            <div className="requirements-section-heading">
              <h3>Linked academic records ({draft.relatedRecords.length})</h3>
              <button
                type="button"
                className="button button-secondary"
                disabled={draft.relatedRecords.length >= 20}
                onClick={() => setPicker(true)}
              >
                <Plus size={16} aria-hidden="true" />
                Link Records
              </button>
            </div>
            {draft.relatedRecords.map((ref) => {
              const resolution = records.find(
                (item) => item.ref.id === ref.id,
              ) ??
                initialRecords.find((item) => item.ref.id === ref.id) ?? {
                  availability: "unavailable" as const,
                  ref,
                  type: "academicRecord" as const,
                  title: "Record unavailable",
                  status: "unavailable" as const,
                  href: null,
                };
              return (
                <LinkedRecordRow
                  key={ref.id}
                  resolution={resolution}
                  disabled={busy}
                  removeLabel={`Remove record ${ref.id}`}
                  onOpen={() => onOpenRecord?.(ref.id)}
                  onRemove={() =>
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
                />
              );
            })}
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
                setRecords((old) => [...old, ...items]);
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
