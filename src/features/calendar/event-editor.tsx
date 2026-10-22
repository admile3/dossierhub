"use client";
import { FileText, Plus, X } from "lucide-react";
import { TimeChoice, TimezoneChoice } from "./scheduling-controls";
import { useEffect, useRef, useState } from "react";
import { TagPicker } from "@/features/tags/tag-picker";
import { useModalSurface } from "@/features/library/record-modal";
import {
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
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
  const showSurface = useModalSurface();
  useEffect(() => () => showSurface?.(null), [showSurface]);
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
      | {
          ref: { type: "academicRecord"; id: string };
          title: string;
          status?: string;
          category?: AvailableReference["category"];
        }
    )[]
  >(
    (event?.relatedRecords ?? []).map((ref) => {
      const resolved = event?.resolvedRecords?.find(
        (item) => item.ref.id === ref.id,
      );
      return {
        ref,
        title: resolved?.title ?? "Unavailable record",
        status: resolved?.status,
        category:
          resolved?.availability === "available"
            ? resolved.category
            : undefined,
      };
    }),
  );
  const [organizationOpen, setOrganizationOpen] = useState(
    !!event?.workspaceId || !!event?.tags.length,
  );
  const [relatedOpen, setRelatedOpen] = useState(
    !!event?.relatedRecords.length,
  );
  const [workspaceId, setWorkspaceId] = useState(event?.workspaceId ?? "");
  const [tagBusy, setTagBusy] = useState(false);
  const [startDate, setStartDate] = useState(event?.startDate ?? day);
  const [endDate, setEndDate] = useState(event?.endDate ?? "");
  const dateRange = useRef<HTMLDetailsElement>(null);
  const organization = useRef<HTMLDetailsElement>(null),
    references = useRef<HTMLDetailsElement>(null);
  const referenceButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    onStateChange({ dirty, busy: busy || tagBusy });
    return () => onStateChange({ dirty: false, busy: false });
  }, [dirty, busy, tagBusy, onStateChange]);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || tagBusy) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const parsed = calendarEventInputSchema.safeParse({
      ...values,
      allDay,
      workspaceId: values.workspaceId || null,
      tags: tags.map((tag) => tag.id),
      relatedRecords: related.map((value) => value.ref),
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        if (
          (issue.path[0] === "endDate" ||
            (issue.path[0] === "startDate" && endDate)) &&
          dateRange.current
        )
          dateRange.current.open = true;
        if (
          ["workspaceId", "tags"].includes(String(issue.path[0])) &&
          organization.current
        )
          setOrganizationOpen(true);
        if (issue.path[0] === "relatedRecords" && references.current)
          setRelatedOpen(true);
      }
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
              placeholder="e.g., Committee Meeting"
              defaultValue={event?.title ?? ""}
              autoFocus
            />
          </div>
          <label className="calendar-field-wide calendar-all-day">
            <input
              type="checkbox"
              aria-label="All-day event"
              checked={allDay}
              onChange={(e) => setAllDay(e.target.checked)}
            />
            <span className="calendar-switch-track" aria-hidden="true" />
            <span>
              All-day event
              <small className="muted-text">
                {allDay
                  ? "Lasts the entire day, without a specific time."
                  : "Specify start and end times for this event."}
              </small>
            </span>
          </label>
          <div
            className={allDay ? "form-field calendar-field-wide" : "form-field"}
          >
            <label htmlFor="event-start">
              {allDay ? "Date (required)" : "Start date (required)"}
            </label>
            <input
              id="event-start"
              name="startDate"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          {allDay ? (
            <details
              className="calendar-field-wide calendar-date-range"
              ref={dateRange}
              open={!!event?.endDate}
            >
              <summary>End date (optional)</summary>{" "}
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
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </details>
          ) : (
            <>
              {" "}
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
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </>
          )}
          {!allDay && (
            <>
              <TimeChoice
                name="startTime"
                label="Start time"
                initial={event?.startTime || "09:00"}
              />
              <TimeChoice
                name="endTime"
                label="End time"
                initial={event?.endTime || "10:00"}
              />
              <div className="calendar-zone-field calendar-field-wide">
                <TimezoneChoice
                  initial={
                    event?.timeZone ||
                    Intl.DateTimeFormat().resolvedOptions().timeZone
                  }
                  date={startDate}
                />
              </div>
            </>
          )}
          <div className="form-field calendar-field-wide">
            <label htmlFor="event-location">Location</label>
            <input
              id="event-location"
              name="location"
              placeholder="e.g., Main Campus, Room 302 or Zoom"
              maxLength={300}
              defaultValue={event?.location ?? ""}
            />
          </div>
          <div className="form-field calendar-field-wide">
            <label htmlFor="event-description">Description</label>
            <textarea
              id="event-description"
              name="description"
              placeholder="Add details, agenda items, or other notes (optional)."
              maxLength={10000}
              rows={event ? 2 : 3}
              defaultValue={event?.description ?? ""}
            />
          </div>
          <details
            className="calendar-editor-disclosure calendar-field-wide"
            ref={organization}
            open={organizationOpen}
            onToggle={(e) => setOrganizationOpen(e.currentTarget.open)}
          >
            <summary>
              Organization{" "}
              <span className="muted-text">
                · {workspaceId ? "1 workspace" : "No workspace"} ·{" "}
                {tags.length
                  ? `${tags.length} ${tags.length === 1 ? "tag" : "tags"}`
                  : "No tags"}
              </span>
            </summary>
            <div className="ui-stack">
              <div className="form-field">
                <label htmlFor="event-workspace">Academic workspace</label>
                <select
                  id="event-workspace"
                  name="workspaceId"
                  value={workspaceId}
                  onChange={(e) => setWorkspaceId(e.target.value)}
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
                        value.id === event.workspaceId &&
                        value.status === "active",
                    ) && (
                      <option value={event.workspaceId}>
                        {event.workspace?.name ?? "Existing workspace"}{" "}
                        (retained)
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
                  creationHint="New tags remain available even if you cancel this event."
                  displayPrefix="#"
                  onCreated={() => toast.success("Global tag created")}
                  allowCreate
                  onBusyChange={setTagBusy}
                />
              </div>
            </div>
          </details>
          <details
            className="calendar-editor-disclosure calendar-field-wide"
            ref={references}
            open={relatedOpen}
            onToggle={(e) => setRelatedOpen(e.currentTarget.open)}
          >
            <summary>
              Related Records{" "}
              <span className="muted-text">
                ·{" "}
                {related.length
                  ? `${related.length} linked`
                  : "No linked records"}
              </span>
            </summary>
            <div className="ui-stack">
              <ul className="calendar-reference-list">
                {related.map((value) => (
                  <li key={value.ref.id}>
                    <FileText size={18} aria-hidden="true" />
                    <span title={value.title}>
                      {value.title}
                      <span className="record-badges">
                        {value.category && (
                          <RecordCategoryBadge category={value.category} />
                        )}
                        {value.status === "active" ||
                        value.status === "archived" ? (
                          <RecordStatusBadge status={value.status} />
                        ) : (
                          value.status && (
                            <small className="muted-text">
                              Unavailable record
                            </small>
                          )
                        )}
                      </span>
                    </span>
                    <button
                      className="workspace-icon-button"
                      type="button"
                      aria-label={`Remove reference ${value.title}`}
                      onClick={() => {
                        setRelated((items) =>
                          items.filter((item) => item.ref.id !== value.ref.id),
                        );
                        setDirty(true);
                      }}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="button button-secondary"
                ref={referenceButton}
                disabled={related.length >= 20}
                onClick={() =>
                  showSurface?.({
                    titleId: "calendar-record-picker-heading",
                    eyebrow: "ACADEMIC RECORDS",
                    className: "calendar-picker-modal",
                    closeLabel: "Close record picker",
                    onClose: () => showSurface(null),
                    content: (
                      <ReferencePicker
                        allowDocuments={false}
                        multi={{
                          linkedIds: related.map((item) => item.ref.id),
                          onConfirm: (records) => {
                            setRelated((previous) => [
                              ...previous,
                              ...records.filter(
                                (item) =>
                                  !previous.some(
                                    (existing) =>
                                      existing.ref.id === item.ref.id,
                                  ),
                              ),
                            ]);
                            setDirty(true);
                            setRelatedOpen(true);
                            showSurface(null);
                          },
                        }}
                        onCancel={() => showSurface(null)}
                      />
                    ),
                  })
                }
              >
                <Plus size={16} aria-hidden="true" /> Link a Record
              </button>
            </div>
          </details>
        </fieldset>
        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}
      </form>
    </>
  );
}
