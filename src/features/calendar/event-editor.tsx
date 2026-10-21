"use client";
import { useEffect, useRef, useState } from "react";
import { TagPicker } from "@/features/tags/tag-picker";
import { ReferencePicker } from "@/features/references/reference-picker";
import { useAcademicWorkspaces } from "@/features/workspaces/workspace-context";
import {
  calendarEventInputSchema,
  type CalendarEvent,
  type CalendarEventInput,
} from "@/schemas/calendar-event";
import type { TagLabel } from "@/schemas/tag";
import type { AvailableReference } from "@/schemas/reference";
import { calendarRequest } from "./use-calendar-data";
import { useToast } from "@/components/shared/toast-provider";
export function EventEditor({
  event,
  day,
  onSaved,
  onStateChange,
}: {
  event?: CalendarEvent;
  day: string;
  onSaved: (id: string, input: CalendarEventInput) => void;
  onStateChange: (state: { dirty: boolean; busy: boolean }) => void;
}) {
  const workspaces = useAcademicWorkspaces(),
    toast = useToast();
  const [allDay, setAllDay] = useState(event?.allDay ?? true),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [tags, setTags] = useState<TagLabel[]>(event?.resolvedTags ?? []);
  const [related, setRelated] = useState<
    (
      | AvailableReference
      | { ref: { type: "academicRecord"; id: string }; title: string }
    )[]
  >(
    (event?.relatedRecords ?? []).map((ref) => ({
      ref,
      title:
        event?.resolvedRecords?.find(
          (item) =>
            item.ref.type === "academicRecord" && item.ref.id === ref.id,
        )?.title ?? "Unavailable record",
    })),
  );
  const [picking, setPicking] = useState(false);
  const referenceButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    onStateChange({ dirty, busy });
    return () => onStateChange({ dirty: false, busy: false });
  }, [dirty, busy, onStateChange]);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = calendarEventInputSchema.safeParse({
      ...values,
      allDay,
      workspaceId: values.workspaceId || null,
      tags: tags.map((tag) => tag.id),
      relatedRecords: related.map((value) => value.ref),
    });
    if (!parsed.success) {
      setError(parsed.error.issues.map((issue) => issue.message).join(" "));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await calendarRequest<{ id: string }>(
        event ? `/api/calendar/events/${event.id}` : "/api/calendar/events",
        {
          method: event ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        },
      );
      setDirty(false);
      toast.success(event ? "Event saved" : "Event created");
      onStateChange({ dirty: false, busy: false });
      onSaved(result.id, parsed.data);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to save event.",
      );
      toast.error("Unable to save event");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <form
        id="calendar-event-form"
        className="calendar-event-form"
        onSubmit={submit}
        onChange={() => setDirty(true)}
      >
        <fieldset disabled={busy} className="calendar-event-fields">
          <div className="form-field calendar-field-wide">
            <label htmlFor="event-title">Title (required)</label>
            <input
              id="event-title"
              name="title"
              required
              maxLength={300}
              defaultValue={event?.title ?? ""}
              autoFocus
            />
          </div>
          <label className="calendar-field-wide calendar-all-day">
            <input
              type="checkbox"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
            />
            All-day event
          </label>
          <div className="form-field">
            <label htmlFor="event-start">Start date (required)</label>
            <input
              id="event-start"
              name="startDate"
              type="date"
              required
              defaultValue={event?.startDate ?? day}
            />
          </div>
          <div className="form-field">
            <label htmlFor="event-end">
              {allDay
                ? "Last day (inclusive, optional)"
                : "End date (optional)"}
            </label>
            <input
              id="event-end"
              name="endDate"
              type="date"
              defaultValue={event?.endDate ?? ""}
            />
          </div>
          {!allDay && (
            <>
              <div className="form-field">
                <label htmlFor="event-start-time">Start time</label>
                <input
                  id="event-start-time"
                  name="startTime"
                  type="time"
                  required
                  defaultValue={event?.startTime || "09:00"}
                />
              </div>
              <div className="form-field">
                <label htmlFor="event-end-time">End time</label>
                <input
                  id="event-end-time"
                  name="endTime"
                  type="time"
                  required
                  defaultValue={event?.endTime || "10:00"}
                />
              </div>
              <div className="form-field calendar-field-wide">
                <label htmlFor="event-zone">Timezone (IANA name)</label>
                <input
                  id="event-zone"
                  name="timeZone"
                  required
                  defaultValue={
                    event?.timeZone ||
                    Intl.DateTimeFormat().resolvedOptions().timeZone
                  }
                />
                <p className="muted-text text-sm">
                  Times stay in this zone. Overnight events need an end date.
                  Repeated DST clock times use the first occurrence.
                </p>
              </div>
            </>
          )}
          <div className="form-field calendar-field-wide">
            <label htmlFor="event-description">Description</label>
            <textarea
              id="event-description"
              name="description"
              maxLength={10000}
              rows={3}
              defaultValue={event?.description ?? ""}
            />
          </div>
          <div className="form-field">
            <label htmlFor="event-location">Location</label>
            <input
              id="event-location"
              name="location"
              maxLength={300}
              defaultValue={event?.location ?? ""}
            />
          </div>
          <div className="form-field">
            <label htmlFor="event-workspace">Academic workspace</label>
            <select
              id="event-workspace"
              name="workspaceId"
              defaultValue={event?.workspaceId ?? ""}
            >
              <option value="">Account-wide / no workspace</option>
              {workspaces?.workspaces
                .filter((value) => value.status === "active")
                .map((value) => (
                  <option key={value.id} value={value.id}>
                    {value.name}
                  </option>
                ))}
              {event?.workspaceId &&
                !workspaces?.workspaces.some(
                  (value) =>
                    value.id === event.workspaceId && value.status === "active",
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
              value={tags}
              onChange={(value) => {
                setTags(value);
                setDirty(true);
              }}
              disabled={busy}
              allowCreate={false}
            />
            <p className="muted-text text-sm">
              Classify with existing registered names, without a leading #.
              Archived assignments can be retained or removed.
            </p>
          </div>
          <div className="calendar-field-wide">
            <h3>Related academic records</h3>
            <p className="muted-text text-sm">
              @ references connect this event to records; they do not assign
              records to its workspace.
            </p>
            <ul className="record-chips">
              {related.map((value) => (
                <li key={value.ref.id}>
                  {value.title}
                  <button
                    type="button"
                    aria-label={`Remove reference ${value.title}`}
                    onClick={() => {
                      setRelated((items) =>
                        items.filter((item) => item.ref.id !== value.ref.id),
                      );
                      setDirty(true);
                    }}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="button button-secondary"
              ref={referenceButton}
              disabled={related.length >= 20}
              onClick={() => setPicking(!picking)}
            >
              @ Link academic records
            </button>
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
      </form>
      {picking && !busy && (
        <ReferencePicker
          allowDocuments={false}
          onCancel={() => {
            setPicking(false);
            referenceButton.current?.focus();
          }}
          onSelect={(ref, summary) => {
            if (
              ref.type === "academicRecord" &&
              !related.some((value) => value.ref.id === ref.id)
            ) {
              setRelated((values) => [
                ...values,
                summary as AvailableReference & { ref: typeof ref },
              ]);
              setDirty(true);
            }
            setPicking(false);
            referenceButton.current?.focus();
          }}
        />
      )}
    </>
  );
}
