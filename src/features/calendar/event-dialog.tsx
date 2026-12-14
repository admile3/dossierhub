"use client";
import type { Confirmation } from "@/components/shared/confirmation";
import { useCallback, useEffect, useRef, useState } from "react";
import { WorkingPanel } from "@/components/shared/workspace-frame";
import type { DraftGuard } from "@/components/shared/use-panel-draft";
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
  requestConfirmation,
  editing,
  operationBusy,
  onClose,
  onEdit,
  onBack,
  onRecord,
  onSaved,
  onDeleted,
  restore,
  onStateChange,
  onGuard,
}: {
  id: string;
  onGuard: (guard: DraftGuard | null) => void;
  requestConfirmation: (value: Confirmation) => void;
  editing: boolean;
  operationBusy: boolean;
  onClose: () => void;
  onEdit: () => void;
  onBack: () => void;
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
    let deleted = false;
    try {
      await calendarRequest(`/api/calendar/events/${id}`, { method: "DELETE" });
      deleted = true;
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
      if (!deleted)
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
  useEffect(() => {
    if (editing) return;
    const escape = (key: KeyboardEvent) => {
      if (
        key.key === "Escape" &&
        !key.defaultPrevented &&
        !document.querySelector("dialog[open]") &&
        !busy
      )
        onClose();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [editing, busy, onClose]);
  if (editing && event)
    return (
      <EventEditor
        event={event}
        day={event.startDate}
        onStateChange={editorStateChange}
        onSaved={onSaved}
        onClose={onClose}
        onBack={onBack}
        onGuard={onGuard}
        onAfterClose={() => {}}
        onRecord={onRecord}
        onDelete={requestDelete}
        operationError={error}
        externalBusy={busy}
      />
    );
  return (
    <WorkingPanel
      title={event?.title ?? "Calendar event"}
      eyebrow="CALENDAR EVENT"
      onClose={onClose}
      onAfterClose={restore}
      closeDisabled={busy || operationBusy}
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
              Close
            </button>
            {event && !editing && (
              <button className="button" disabled={busy} onClick={onEdit}>
                Edit Event
              </button>
            )}
          </div>
        </div>
      }
    >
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
      {event && (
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
                                <RecordCategoryBadge category={item.category} />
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
      )}
    </WorkingPanel>
  );
}
