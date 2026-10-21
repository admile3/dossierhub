"use client";
import { useEffect, useState } from "react";
import { RecordModal } from "@/features/library/record-modal";
import { EventEditor } from "./event-editor";
import { calendarRequest } from "./use-calendar-data";
import type {
  CalendarEvent,
  CalendarEventInput,
} from "@/schemas/calendar-event";
import { dayLabel } from "./dates";
import { useToast } from "@/components/shared/toast-provider";
export function eventWhen(event: CalendarEvent) {
  const start = dayLabel(event.startDate),
    end =
      event.endDate && event.endDate !== event.startDate
        ? ` – ${dayLabel(event.endDate)}`
        : "";
  return event.allDay
    ? `${start}${end} · All day`
    : `${start} ${event.startTime}${end || " –"} ${event.endTime} · ${event.timeZone}`;
}
export function NativeEventDialog({
  id,
  editing,
  message,
  operationBusy,
  onClose,
  onEdit,
  onRecord,
  onSaved,
  onDeleted,
  restore,
  onStateChange,
}: {
  id: string;
  editing: boolean;
  message: string;
  operationBusy: boolean;
  onClose: () => void;
  onEdit: () => void;
  onRecord: (id: string) => void;
  onSaved: (id: string, fields: CalendarEventInput) => void;
  onDeleted: (id: string) => void;
  restore: () => void;
  onStateChange: (state: { dirty: boolean; busy: boolean }) => void;
}) {
  const [event, setEvent] = useState<CalendarEvent | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0);
  const toast = useToast();
  useEffect(() => {
    const controller = new AbortController();
    void calendarRequest<CalendarEvent>(`/api/calendar/events/${id}`, {
      signal: controller.signal,
    })
      .then((value) => {
        if (!controller.signal.aborted) {
          setEvent(value);
          setError("");
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [id, retry]);
  useEffect(() => {
    if (!editing) onStateChange({ dirty: false, busy });
    return () => {
      if (!editing) onStateChange({ dirty: false, busy: false });
    };
  }, [busy, editing, onStateChange]);
  async function remove() {
    if (
      busy ||
      !window.confirm(
        "Delete this calendar event? This cannot be undone. Related academic records will be preserved.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await calendarRequest(`/api/calendar/events/${id}`, { method: "DELETE" });
      toast.success("Event deleted");
      onStateChange({ dirty: false, busy: false });
      onDeleted(id);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to delete event.",
      );
      toast.error("Unable to delete event");
    } finally {
      setBusy(false);
    }
  }
  return (
    <RecordModal
      key={id}
      eyebrow="Calendar event"
      closeLabel="Close event details"
      titleId="calendar-event-heading"
      onRequestClose={onClose}
      onAfterClose={restore}
      message={message}
      footer={
        <>
          {editing && event && (
            <button
              className="button"
              form="calendar-event-form"
              type="submit"
              disabled={busy || operationBusy}
            >
              Save event
            </button>
          )}
          <button
            className="button button-secondary"
            disabled={busy}
            onClick={onClose}
          >
            Close event
          </button>
        </>
      }
    >
      <header className="record-detail-header">
        <div>
          <p className="library-eyebrow">
            {editing ? "Edit appointment" : "Event details"}
          </p>
          <h2
            className="record-title"
            id="calendar-event-heading"
            tabIndex={-1}
          >
            {event?.title ?? "Calendar event"}
          </h2>
        </div>
        {event && !editing && (
          <div className="record-detail-actions">
            <button className="button" disabled={busy} onClick={onEdit}>
              Edit event
            </button>
            <button
              className="button button-secondary"
              disabled={busy}
              onClick={() => void remove()}
            >
              Delete event
            </button>
          </div>
        )}
      </header>
      {!event && !error && <p role="status">Loading event details…</p>}
      {error && (
        <div className="auth-error" role="alert">
          <p>{error}</p>
          {!event && (
            <button
              className="button button-secondary"
              onClick={() => setRetry((value) => value + 1)}
            >
              Retry event
            </button>
          )}
        </div>
      )}
      {event &&
        (editing ? (
          <EventEditor
            event={event}
            day={event.startDate}
            onStateChange={onStateChange}
            onSaved={onSaved}
          />
        ) : (
          <div className="calendar-event-detail ui-stack">
            <p className="calendar-event-when">{eventWhen(event)}</p>
            <dl className="calendar-event-metadata">
              <div>
                <dt>Location</dt>
                <dd>{event.location || "Not specified"}</dd>
              </div>
              <div>
                <dt>Academic workspace</dt>
                <dd>
                  {event.workspace?.name ??
                    (event.workspaceId
                      ? "Unavailable workspace"
                      : "Account-wide / no workspace")}
                  {event.workspace?.status === "archived" && " (archived)"}
                </dd>
              </div>
            </dl>
            <section className="record-section">
              <h3>Description</h3>
              <p className="whitespace-pre-wrap">
                {event.description || "No description."}
              </p>
            </section>
            <section className="record-section">
              <h3>Global tags</h3>
              <ul className="record-chips">
                {event.resolvedTags?.map((tag) => (
                  <li key={tag.id}>
                    #{tag.name}
                    {tag.status !== "active" && ` (${tag.status})`}
                  </li>
                ))}
              </ul>
              {!event.tags.length && (
                <p className="muted-text">No tags assigned.</p>
              )}
            </section>
            <section className="record-section">
              <h3>Related academic records</h3>
              <ul className="calendar-related-records">
                {event.resolvedRecords?.map((item) => (
                  <li key={item.ref.id}>
                    {item.availability === "available" ? (
                      <button
                        className="text-link"
                        onClick={() => onRecord(item.ref.id)}
                      >
                        @{item.title}
                        {item.status === "archived" && " (archived)"}
                      </button>
                    ) : (
                      <span className="muted-text">
                        Unavailable academic record
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {!event.relatedRecords.length && (
                <p className="muted-text">No related records.</p>
              )}
            </section>
          </div>
        ))}
    </RecordModal>
  );
}
