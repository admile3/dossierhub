"use client";
import type { Confirmation } from "@/components/shared/confirmation";
import { useCallback, useEffect, useRef, useState } from "react";
import { RecordModal } from "@/features/library/record-modal";
import { EventEditor } from "./event-editor";
import { calendarRequest } from "./use-calendar-data";
import type {
  CalendarEvent,
  CalendarEventInput,
} from "@/schemas/calendar-event";
import {
  BookOpen,
  CalendarDays,
  ChevronRight,
  Building2,
  MapPin,
  Trash2,
} from "lucide-react";
import { eventSchedule } from "./event-presentation";
import {
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
import { useToast } from "@/components/shared/toast-provider";
export function eventWhen(event: CalendarEvent) {
  const schedule = eventSchedule(event);
  return `${schedule.dates} · ${schedule.times}${schedule.zone ? ` · ${schedule.zone}` : ""}`;
}
export function NativeEventDialog({
  id,
  confirmation,
  requestConfirmation,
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
  confirmation?: Confirmation;
  requestConfirmation: (value: Confirmation) => void;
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
  const editorState = useRef({ dirty: false, busy: false });
  const editorStateChange = useCallback(
    (value: { dirty: boolean; busy: boolean }) => {
      editorState.current = value;
      onStateChange(value);
    },
    [onStateChange],
  );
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
    if (busy || operationBusy) return;
    setBusy(true);
    onStateChange({ dirty: editorState.current.dirty, busy: true });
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
      onStateChange({ dirty: editorState.current.dirty, busy: false });
    }
  }
  function requestDelete() {
    requestConfirmation({
      title: "Delete this event?",
      description: `Delete '${event?.title}' from your calendar? This action cannot be undone.`,
      confirmLabel: "Delete Event",
      cancelLabel: "Keep Event",
      onCancel: () => {},
      onConfirm: () => void remove(),
    });
  }
  return (
    <RecordModal
      key={id}
      className={
        editing ? "calendar-editor-modal" : "calendar-event-view-modal"
      }
      eyebrow={editing ? "SCHEDULING" : "CALENDAR EVENT"}
      confirmation={confirmation}
      closeLabel="Close event details"
      titleId="calendar-event-heading"
      onRequestClose={onClose}
      onAfterClose={restore}
      message={message}
      footer={
        <div className="calendar-editor-footer">
          {event && (
            <button
              className="button button-secondary calendar-danger"
              disabled={busy || operationBusy}
              onClick={requestDelete}
            >
              <Trash2 size={17} aria-hidden="true" /> Delete Event
            </button>
          )}
          <div className="calendar-footer-actions">
            <button
              className="button button-secondary"
              disabled={busy || operationBusy}
              onClick={onClose}
            >
              {editing ? "Cancel" : "Close"}
            </button>
            {event && !editing && (
              <button className="button" disabled={busy} onClick={onEdit}>
                Edit Event
              </button>
            )}
            {editing && event && (
              <button
                className="button"
                form="calendar-event-form"
                type="submit"
                disabled={busy || operationBusy}
              >
                {busy || operationBusy ? "Saving…" : "Save Changes"}
              </button>
            )}
          </div>
        </div>
      }
    >
      <header className="record-detail-header">
        <div>
          <h2
            className="record-title"
            id="calendar-event-heading"
            tabIndex={-1}
          >
            {editing ? "Edit Event" : (event?.title ?? "Calendar event")}
          </h2>
        </div>
      </header>
      {editing && (
        <p className="calendar-editor-description muted-text">
          Update your event details, organization, or related records.
        </p>
      )}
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
            onStateChange={editorStateChange}
            onSaved={onSaved}
          />
        ) : (
          <div className="calendar-event-detail">
            <section
              className="event-scheduling-summary"
              aria-label="Event schedule"
            >
              <div className="event-schedule-line">
                <span className="entity-icon" aria-hidden="true">
                  <CalendarDays size={26} />
                </span>
                <div>
                  <strong>{eventSchedule(event).dates}</strong>
                  <p>
                    {eventSchedule(event).times}
                    {!event.allDay && ` · ${eventSchedule(event).zone}`}
                  </p>
                </div>
              </div>
              {(event.location || event.workspaceId) && (
                <dl className="event-metadata-grid">
                  {event.location && (
                    <div>
                      <span className="entity-icon" aria-hidden="true">
                        <MapPin size={23} />
                      </span>
                      <div>
                        <dt>Location</dt>
                        <dd>{event.location}</dd>
                      </div>
                    </div>
                  )}
                  {event.workspaceId && (
                    <div>
                      <span className="entity-icon" aria-hidden="true">
                        <Building2 size={23} />
                      </span>
                      <div>
                        <dt>Academic workspace</dt>
                        <dd>
                          {event.workspace?.name ?? "Unavailable workspace"}
                          {event.workspace?.status === "archived" &&
                            " (archived)"}
                        </dd>
                      </div>
                    </div>
                  )}
                </dl>
              )}
            </section>
            {event.description && (
              <section className="event-view-section">
                <h3>Description</h3>
                <p className="whitespace-pre-wrap">{event.description}</p>
              </section>
            )}
            {event.tags.length > 0 && (
              <section className="event-view-section">
                <h3>Global tags</h3>
                <ul className="record-chips event-view-tags">
                  {event.tags.map((id) => {
                    const tag = event.resolvedTags?.find(
                      (value) => value.id === id,
                    );
                    return (
                      <li key={id}>
                        #{tag?.name ?? "Unavailable tag"}
                        {tag?.status &&
                          tag.status !== "active" &&
                          ` (${tag.status})`}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
            {event.relatedRecords.length > 0 && (
              <section className="event-view-section">
                <h3>Related academic records</h3>
                <ul className="event-linked-records">
                  {event.relatedRecords.map((ref) => {
                    const item = event.resolvedRecords?.find(
                      (value) => value.ref.id === ref.id,
                    );
                    return (
                      <li key={ref.id}>
                        {item?.availability === "available" ? (
                          <button
                            type="button"
                            className="event-record-row"
                            onClick={() => onRecord(ref.id)}
                            aria-label={`Open record ${item.title}`}
                          >
                            <span className="entity-icon" aria-hidden="true">
                              <BookOpen size={24} />
                            </span>
                            <span>
                              <strong title={item.title}>{item.title}</strong>
                              <span className="event-record-meta">
                                Academic Record ·{" "}
                                {item.category && (
                                  <RecordCategoryBadge
                                    category={item.category}
                                  />
                                )}
                                <RecordStatusBadge status={item.status} />
                              </span>
                            </span>
                            <ChevronRight size={19} aria-hidden="true" />
                          </button>
                        ) : (
                          <div className="event-record-row is-unavailable">
                            <span className="entity-icon" aria-hidden="true">
                              <BookOpen size={24} />
                            </span>
                            <span>
                              <strong>Unavailable academic record</strong>
                              <small className="muted-text">
                                This reference is retained.
                              </small>
                            </span>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        ))}
    </RecordModal>
  );
}
