"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { WorkingPanel } from "@/components/shared/workspace-frame";
import {
  usePanelDraft,
  type DraftGuard,
} from "@/components/shared/use-panel-draft";
import { RecordModal } from "@/features/library/record-modal";
import { LinkedRecordRow } from "@/features/references/linked-record-row";
import { ReferencePicker } from "@/features/references/reference-picker";
import { TagPicker } from "@/features/tags/tag-picker";
import { useAcademicWorkspaces } from "@/features/workspaces/workspace-context";
import { useToast } from "@/components/shared/toast-provider";
import {
  calendarEventInputSchema,
  type CalendarEvent,
  type CalendarEventInput,
} from "@/schemas/calendar-event";
import {
  normalizeTagName,
  tagIdSchema,
  tagNameSchema,
  type TagLabel,
} from "@/schemas/tag";
import type { ReferenceResolution } from "@/schemas/reference";
import { TimeChoice, TimezoneChoice } from "./scheduling-controls";
import { calendarRequest } from "./use-calendar-data";

export function EventEditor({
  event,
  day,
  onSaved,
  onClose,
  onBack,
  onAfterClose,
  onGuard,
  onStateChange,
  onRecord,
  onDelete,
  operationError,
  externalBusy = false,
}: {
  event?: CalendarEvent;
  onDelete?: () => void;
  operationError?: string;
  externalBusy?: boolean;
  day: string;
  onSaved: (id: string, input: CalendarEventInput) => void;
  onClose: () => void;
  onBack?: () => void;
  onAfterClose: () => void;
  onGuard: (guard: DraftGuard | null) => void;
  onStateChange: (state: { dirty: boolean; busy: boolean }) => void;
  onRecord: (id: string) => void;
}) {
  const workspaces = useAcademicWorkspaces(),
    toast = useToast();
  const [tags, setTags] = useState<TagLabel[]>(
    event?.tags.map(
      (id) =>
        event.resolvedTags?.find((tag) => tag.id === id) ?? {
          id,
          name: "Unavailable tag",
          status: "unavailable",
        },
    ) ?? [],
  );
  const [records, setRecords] = useState<ReferenceResolution[]>(
    event?.relatedRecords.map(
      (ref) =>
        event.resolvedRecords?.find((item) => item.ref.id === ref.id) ?? {
          availability: "unavailable",
          ref,
          type: "academicRecord",
          title: "Unavailable record",
          status: "unavailable",
          href: null,
        },
    ) ?? [],
  );
  const [picker, setPicker] = useState(false),
    [warning, setWarning] = useState("");
  const pickerTrigger = useRef<HTMLElement | null>(null);
  function finishExit(proceed: () => void) {
    onStateChange({ dirty: false, busy: false });
    proceed();
  }
  const createdTags = useRef(new Map<string, string>());
  const initial: CalendarEventInput = {
    title: event?.title ?? "",
    description: event?.description ?? "",
    location: event?.location ?? "",
    startDate: event?.startDate ?? day,
    endDate: event?.endDate ?? "",
    allDay: event?.allDay ?? true,
    startTime: event?.startTime || "09:00",
    endTime: event?.endTime || "10:00",
    timeZone:
      event?.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    workspaceId: event?.workspaceId ?? null,
    tags: event?.tags ?? [],
    relatedRecords: event?.relatedRecords ?? [],
  };
  const session = usePanelDraft({
    initial: { fields: initial, newTags: [] as string[] },
    validate(value) {
      const parsed = calendarEventInputSchema.safeParse({
        ...value.fields,
        ...(value.fields.allDay
          ? { startTime: "", endTime: "", timeZone: "" }
          : {}),
      });
      if (!parsed.success)
        throw Error(
          parsed.error.issues.map((issue) => issue.message).join(" "),
        );
      const newTags = [
        ...new Map(
          value.newTags.map((name) => {
            const parsed = tagNameSchema.parse(name);
            return [normalizeTagName(parsed), parsed];
          }),
        ).values(),
      ];
      if (parsed.data.tags.length + newTags.length > 30)
        throw Error("Choose at most 30 tags.");
      return { fields: parsed.data, newTags };
    },
    async save(value) {
      try {
        const ids: string[] = [];
        for (const name of value.newTags) {
          const normalized = normalizeTagName(name);
          let id = createdTags.current.get(normalized);
          if (!id) {
            const tag = await calendarRequest<{ id: string }>("/api/tags", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ name }),
            });
            id = tagIdSchema.parse(tag.id);
            createdTags.current.set(normalized, id);
          }
          ids.push(id);
        }
        const fields = {
          ...value.fields,
          tags: [...new Set([...value.fields.tags, ...ids])],
        };
        const result = await calendarRequest<{ id: string }>(
          event ? `/api/calendar/events/${event.id}` : "/api/calendar/events",
          {
            method: event ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(fields),
          },
        );
        toast.success(event ? "Event saved" : "Event created");
        onSaved(result.id, fields);
      } catch (error) {
        if (value.newTags.length)
          setWarning(
            "Some tags may already exist in Global Tags. Retry reuses confirmed names; cancelling does not delete created tags.",
          );
        toast.error("Unable to save event");
        throw error;
      }
    },
    onClose: () => finishExit(onClose),
    externalHistory: true,
    externalBusy,
  });
  const { dirty, error, confirmation } = session,
    busy = session.busy,
    draft = session.draft.fields;
  useLayoutEffect(() => {
    onGuard(session.requestLeave);
    return () => onGuard(null);
  });
  useLayoutEffect(() => {
    onStateChange({ dirty, busy });
    return () => onStateChange({ dirty: false, busy: false });
  }, [dirty, busy, onStateChange]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector("dialog[open]")
      )
        session.requestLeave(() => finishExit(onBack ?? onClose));
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  });
  function set<K extends keyof CalendarEventInput>(
    key: K,
    value: CalendarEventInput[K],
  ) {
    session.setDraft((old) => ({
      ...old,
      fields: { ...old.fields, [key]: value },
    }));
  }
  const stagedIds = tags
    .filter((tag) => tag.id.startsWith("draft:"))
    .map((tag) => tag.id);
  return (
    <>
      <WorkingPanel
        title={event ? "Edit Event" : "New Event"}
        eyebrow="SCHEDULING"
        onClose={() => session.requestLeave()}
        onAfterClose={onAfterClose}
        closeDisabled={busy}
        backAction={
          onBack && (
            <button
              type="button"
              className="text-link"
              disabled={busy}
              onClick={() => session.requestLeave(() => finishExit(onBack))}
            >
              <ArrowLeft size={16} aria-hidden="true" /> Back to event
            </button>
          )
        }
        footer={
          <div className="calendar-footer-actions">
            {onDelete && (
              <button
                type="button"
                className="button button-secondary calendar-danger"
                disabled={busy}
                onClick={onDelete}
              >
                Delete Event
              </button>
            )}
            <button
              className="button button-secondary"
              disabled={busy}
              onClick={() =>
                session.requestLeave(() => finishExit(onBack ?? onClose))
              }
            >
              Cancel
            </button>
            <button
              className="button button-secondary"
              disabled={busy}
              onClick={() => {
                void session.submit().then((saved) => {
                  if (saved) finishExit(onClose);
                });
              }}
            >
              Save &amp; Exit
            </button>
            <button
              className="button"
              form="calendar-event-form"
              type="submit"
              disabled={busy}
            >
              {busy ? "Saving…" : event ? "Save Changes" : "Create Event"}
            </button>
          </div>
        }
      >
        <p className="muted-text calendar-editor-description">
          {event
            ? "Update your event details, organization, or related records."
            : "Add an appointment, meeting, or academic activity."}
        </p>
        <form
          id="calendar-event-form"
          className="calendar-event-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void session.submit();
          }}
        >
          <fieldset disabled={busy} className="calendar-event-fields">
            <div className="form-field calendar-field-wide">
              <label htmlFor="event-title">Title (required)</label>
              <input
                id="event-title"
                required
                maxLength={300}
                placeholder="e.g., Committee Meeting"
                value={draft.title}
                onChange={(e) => set("title", e.target.value)}
              />
            </div>
            <div className="form-field calendar-field-wide">
              <label htmlFor="event-description">Description</label>
              <textarea
                id="event-description"
                maxLength={10000}
                rows={3}
                placeholder="Add details, agenda items, or other notes (optional)."
                value={draft.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </div>
            <label className="calendar-field-wide calendar-all-day">
              <input
                type="checkbox"
                aria-label="All-day event"
                checked={draft.allDay}
                onChange={(e) => set("allDay", e.target.checked)}
              />
              <span className="calendar-switch-track" aria-hidden="true" />
              <span>
                All-day event
                <small className="muted-text">
                  {draft.allDay
                    ? "Lasts the entire day, without a specific time."
                    : "Specify start and end times for this event."}
                </small>
              </span>
            </label>
            <div className="form-field">
              <label htmlFor="event-start">
                {draft.allDay ? "Date (required)" : "Start date (required)"}
              </label>
              <input
                id="event-start"
                type="date"
                required
                value={draft.startDate}
                onChange={(e) => set("startDate", e.target.value)}
              />
            </div>
            <div className="form-field">
              <label htmlFor="event-end">End date (optional)</label>
              <input
                id="event-end"
                type="date"
                value={draft.endDate}
                onChange={(e) => set("endDate", e.target.value)}
              />
            </div>
            {!draft.allDay && (
              <>
                <TimeChoice
                  name="startTime"
                  label="Start time"
                  initial={draft.startTime || "09:00"}
                  onChange={(value) => set("startTime", value)}
                />
                <TimeChoice
                  name="endTime"
                  label="End time"
                  initial={draft.endTime || "10:00"}
                  onChange={(value) => set("endTime", value)}
                />
                <div className="calendar-field-wide">
                  <TimezoneChoice
                    initial={initial.timeZone}
                    date={draft.startDate}
                    onChange={(value) => set("timeZone", value)}
                  />
                </div>
              </>
            )}
            <div className="form-field calendar-field-wide">
              <label htmlFor="event-location">Location</label>
              <input
                id="event-location"
                maxLength={300}
                placeholder="In person, virtual link, or location…"
                value={draft.location}
                onChange={(e) => set("location", e.target.value)}
              />
            </div>
            <div className="form-field calendar-field-wide">
              <label htmlFor="event-workspace">Academic workspace</label>
              <select
                id="event-workspace"
                value={draft.workspaceId ?? ""}
                onChange={(e) => set("workspaceId", e.target.value || null)}
              >
                <option value="">Account-wide / no workspace</option>
                {workspaces?.workspaces
                  .filter((item) => item.status === "active")
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                {event?.workspaceId &&
                  !workspaces?.workspaces.some(
                    (item) =>
                      item.id === event.workspaceId && item.status === "active",
                  ) && (
                    <option value={event.workspaceId}>
                      {event.workspace?.name ?? "Existing workspace"} (retained)
                    </option>
                  )}
              </select>
            </div>
            {workspaces?.nextCursor && (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => void workspaces.loadMore()}
              >
                More workspace choices
              </button>
            )}
            {workspaces?.error && <p role="alert">{workspaces.error}</p>}
            <div className="calendar-field-wide">
              <TagPicker
                label="# Global tags"
                displayPrefix="#"
                value={tags}
                disabled={busy}
                allowCreate
                stagedIds={stagedIds}
                creationHint="New tags are created only when you save this event. Tags and the event are separate writes; a failed save may leave tags available."
                onCreate={(name) => {
                  const parsed = tagNameSchema.parse(name);
                  return {
                    id: `draft:${normalizeTagName(parsed)}`,
                    name: parsed,
                    status: "active",
                  };
                }}
                onChange={(value) => {
                  setTags(value);
                  session.setDraft((old) => ({
                    ...old,
                    fields: {
                      ...old.fields,
                      tags: value
                        .filter((tag) => !tag.id.startsWith("draft:"))
                        .map((tag) => tag.id),
                    },
                    newTags: value
                      .filter((tag) => tag.id.startsWith("draft:"))
                      .map((tag) => tag.name),
                  }));
                }}
              />
            </div>
            <section
              className="calendar-field-wide ui-stack"
              aria-label="Related Records"
            >
              <h3>Related Records · {records.length} linked</h3>
              {records.map((item) => (
                <LinkedRecordRow
                  key={item.ref.id}
                  resolution={item}
                  disabled={busy}
                  onOpen={() => onRecord(item.ref.id)}
                  removeLabel={`Remove reference ${item.title}`}
                  onRemove={() => {
                    const next = records.filter(
                      (record) => record.ref.id !== item.ref.id,
                    );
                    setRecords(next);
                    set(
                      "relatedRecords",
                      next.map((record) => ({
                        type: "academicRecord",
                        id: record.ref.id,
                      })),
                    );
                  }}
                />
              ))}
              <button
                type="button"
                className="button button-secondary"
                disabled={records.length >= 20}
                onClick={(event) => {
                  pickerTrigger.current = event.currentTarget;
                  setPicker(true);
                }}
              >
                <Plus size={16} aria-hidden="true" /> Link a Record
              </button>
            </section>
          </fieldset>
          {operationError && (
            <p role="alert" className="auth-error">
              {operationError}
            </p>
          )}
          {error && (
            <p role="alert" className="auth-error">
              {error}
            </p>
          )}
          {warning && <p role="alert">{warning}</p>}
        </form>
      </WorkingPanel>
      {confirmation && (
        <RecordModal
          titleId="calendar-unsaved-heading"
          confirmation={confirmation}
          onRequestClose={confirmation.onCancel}
          onAfterClose={() => {}}
          message=""
        >
          <span id="calendar-unsaved-heading" className="sr-only">
            Unsaved event changes
          </span>
        </RecordModal>
      )}
      {picker && (
        <RecordModal
          titleId="calendar-record-picker-heading"
          className="calendar-picker-modal"
          eyebrow="ACADEMIC RECORDS"
          onRequestClose={() => setPicker(false)}
          onAfterClose={() => pickerTrigger.current?.focus()}
          message=""
        >
          <ReferencePicker
            allowDocuments={false}
            multi={{
              linkedIds: records.map((item) => item.ref.id),
              onConfirm: (items) => {
                const next = [
                  ...records,
                  ...items.filter(
                    (item) =>
                      !records.some(
                        (existing) => existing.ref.id === item.ref.id,
                      ),
                  ),
                ];
                setRecords(next);
                set(
                  "relatedRecords",
                  next.map((item) => ({
                    type: "academicRecord",
                    id: item.ref.id,
                  })),
                );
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
