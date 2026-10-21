"use client";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
} from "lucide-react";
import {
  calendarDateTypes,
  calendarMonthSchema,
  calendarQuerySchema,
  type CalendarPage,
} from "@/schemas/calendar";
import {
  calendarEventIdSchema,
  nativeCalendarQuerySchema,
  type NativeEventSummary,
  type CalendarEventInput,
  type NativeEventPage,
} from "@/schemas/calendar-event";
import { recordCategories } from "@/schemas/record";
import { Library, type RecordPreviewHandle } from "@/features/library/library";
import { RecordModal } from "@/features/library/record-modal";
import {
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
import { TagPicker } from "@/features/tags/tag-picker";
import { useAcademicWorkspaces } from "@/features/workspaces/workspace-context";
import {
  dayLabel,
  isDateOnly,
  localToday,
  monthDays,
  monthLabel,
  moveMonth,
} from "./dates";
import { useCalendarNavigation } from "./navigation";
import { useCalendarData } from "./use-calendar-data";
import { CalendarGrid, type DisplayCalendarEntry } from "./calendar-grid";
import { EventEditor } from "./event-editor";
import type { Confirmation } from "@/components/shared/confirmation";
import { NativeEventDialog } from "./event-dialog";
const subscribeToToday = (callback: () => void) => {
  window.addEventListener("focus", callback);
  return () => window.removeEventListener("focus", callback);
};
const todaySnapshot = () => localToday(new Date());
export function Calendar() {
  const [confirmation, setConfirmation] = useState<Confirmation | undefined>();
  const confirming = useRef(false);
  const guard = useRef({ dirty: false, busy: false });
  const [nativeOverrides, setNativeOverrides] = useState(
    new Map<string, NativeEventSummary | null>(),
  );
  const [message, setMessage] = useState(""),
    [operationBusy, setOperationBusy] = useState(false),
    [mutation, setMutation] = useState(0);
  const onStateChange = useCallback(
    (value: { dirty: boolean; busy: boolean }) => {
      guard.current = value;
      setOperationBusy(value.busy);
    },
    [],
  );
  const requestConfirmation = useCallback((value: Confirmation) => {
    if (confirming.current) return;
    confirming.current = true;
    const clear = () => {
      confirming.current = false;
      setConfirmation(undefined);
    };
    setConfirmation({
      ...value,
      onCancel: () => {
        clear();
        value.onCancel();
      },
      onConfirm: () => {
        clear();
        value.onConfirm();
      },
    });
  }, []);
  const canLeave = useCallback(
    (resume?: () => void) => {
      if (confirming.current) return false;
      if (guard.current.busy) {
        setMessage("Please wait for the current event operation to finish.");
        return false;
      }
      if (!guard.current.dirty) return true;
      requestConfirmation({
        title: "Discard changes?",
        description:
          "You have unsaved changes to this event. Discarding will remove those edits. Global tags you created will remain available.",
        confirmLabel: "Discard Changes",
        cancelLabel: "Keep Editing",
        onCancel: () => {},
        onConfirm: () => {
          guard.current.dirty = false;
          resume?.();
        },
      });
      return false;
    },
    [requestConfirmation],
  );
  const { url, navigate, changed } = useCalendarNavigation(canLeave);
  const today = useSyncExternalStore(subscribeToToday, todaySnapshot, () => "");
  const preview = useRef<RecordPreviewHandle>(null),
    returnFocus = useRef<HTMLElement | null>(null),
    scroll = useRef(0),
    initialized = useRef(false);
  const params = new URLSearchParams(url.split("?")[1]?.split("#")[0] ?? "");
  const month = `${params.get("month") ?? today.slice(0, 7)}`,
    source = `${params.get("source") ?? "all"}`,
    selected = params.get("day") ?? "",
    eventId = params.get("event"),
    creating = params.get("new") === "1",
    editing = params.get("edit") === "1",
    recordId = params.get("record");
  const recordParams = new URLSearchParams({ month });
  for (const key of ["category", "status", "dateType"])
    if (params.has(key)) recordParams.set(key, params.get(key)!);
  const nativeParams = new URLSearchParams({ month });
  for (const key of ["workspace", "tag"])
    if (params.has(key)) nativeParams.set(key, params.get(key)!);
  const valid =
    !!today &&
    calendarQuerySchema.safeParse(Object.fromEntries(recordParams)).success &&
    nativeCalendarQuerySchema.safeParse(Object.fromEntries(nativeParams))
      .success &&
    ["all", "native", "records"].includes(source) &&
    (!selected || isDateOnly(selected)) &&
    (!eventId || calendarEventIdSchema.safeParse(eventId).success) &&
    !params.has("cursor");
  const records = useCalendarData<CalendarPage>(
    "/api/calendar",
    recordParams.toString(),
    valid && source !== "native",
  );
  const nativeQueryKey = `${nativeParams}`;
  const natives = useCalendarData<NativeEventPage>(
    "/api/calendar/events",
    nativeQueryKey,
    valid && source !== "records",
  );
  const days = useMemo(
    () => (/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? monthDays(month) : []),
    [month],
  );
  const entries = useMemo(() => {
    const projected: DisplayCalendarEntry[] = [
      ...new Map(
        records.pages
          .flatMap((page) => page.entries)
          .map((entry) => [entry.id, entry]),
      ).values(),
    ].map((entry) => ({
      id: entry.id,
      date: entry.date,
      title: entry.title,
      label: calendarDateTypes[entry.dateField],
      kind: entry.dateField,
      recordId: entry.sourceId,
      category: entry.category,
      status: entry.status,
    }));
    const nativeFilters = new URLSearchParams(nativeQueryKey);
    const eventMap = new Map(
      natives.pages
        .flatMap((page) => page.events)
        .map((event) => [event.id, event]),
    );
    for (const [id, event] of nativeOverrides) {
      if (event) eventMap.set(id, event);
      else eventMap.delete(id);
    }
    const events =
      source === "records"
        ? []
        : [...eventMap.values()].filter(
            (event) =>
              (!nativeFilters.get("workspace") ||
                (nativeFilters.get("workspace") === "none"
                  ? !event.workspaceId
                  : event.workspaceId === nativeFilters.get("workspace"))) &&
              (!nativeFilters.get("tag") ||
                event.tags.includes(nativeFilters.get("tag")!)),
          );
    for (const event of events)
      for (const day of days)
        if (
          day >= event.startDate &&
          day <= (event.endDate || event.startDate) &&
          !(
            !event.allDay &&
            day === event.endDate &&
            event.endTime === "00:00" &&
            day !== event.startDate
          )
        )
          projected.push({
            id: `calendar:${event.id}:${day}`,
            date: day,
            title: event.title,
            label: event.allDay
              ? "Calendar appointment · all day"
              : `Calendar appointment · ${event.startTime} ${event.timeZone}`,
            kind: "native",
            eventId: event.id,
          });
    return projected.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.title.localeCompare(b.title) ||
        a.id.localeCompare(b.id),
    );
  }, [
    records.pages,
    natives.pages,
    days,
    nativeOverrides,
    source,
    nativeQueryKey,
  ]);
  const byDay = useMemo(() => {
    const map = new Map<string, DisplayCalendarEntry[]>();
    for (const entry of entries)
      map.set(entry.date, [...(map.get(entry.date) ?? []), entry]);
    return map;
  }, [entries]);
  const workspace = useAcademicWorkspaces();
  useEffect(() => {
    if (valid && !initialized.current) {
      initialized.current = true;
      preview.current?.restoreFromURL();
    }
  }, [valid]);
  useEffect(() => {
    const listener = (event: BeforeUnloadEvent) => {
      if (guard.current.dirty || guard.current.busy) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", listener);
    return () => window.removeEventListener("beforeunload", listener);
  }, []);
  const restore = useCallback(() => {
    if (returnFocus.current?.isConnected)
      returnFocus.current.focus({ preventScroll: true });
    window.scrollTo({ top: scroll.current, behavior: "instant" });
  }, []);
  function remember() {
    if (!selected && !eventId && !creating && !recordId) {
      returnFocus.current = document.activeElement as HTMLElement;
      scroll.current = window.scrollY;
    }
    setMessage("");
  }
  function openDay(day: string) {
    remember();
    navigate({ day, event: null, edit: null, new: null, record: null });
  }
  function openEntry(entry: DisplayCalendarEntry) {
    remember();
    if (entry.recordId) {
      navigate({ record: entry.recordId });
      preview.current?.open(entry.recordId);
    } else if (entry.eventId) navigate({ event: entry.eventId, edit: null });
  }
  function addEvent(fromDay = false) {
    remember();
    navigate({
      new: "1",
      event: null,
      edit: null,
      record: null,
      ...(fromDay ? {} : { day: null }),
    });
  }
  function close() {
    const closed = creating
      ? navigate({ new: null }, true)
      : eventId
        ? navigate({ event: null, edit: null }, true)
        : navigate({ day: null }, true);
    if (closed) setMessage("");
  }
  function filter(changes: Record<string, string | null>) {
    navigate({
      ...changes,
      day: null,
      event: null,
      edit: null,
      new: null,
      record: null,
    });
  }
  function saved(id: string, fields: CalendarEventInput) {
    // A confirmed local display projection carries no fabricated owner/timestamps.
    const event: NativeEventSummary = {
      id,
      title: fields.title,
      startDate: fields.startDate,
      endDate: fields.endDate,
      allDay: fields.allDay,
      startTime: fields.startTime,
      endTime: fields.endTime,
      timeZone: fields.timeZone,
      workspaceId: fields.workspaceId,
      tags: fields.tags,
    };
    const visible =
      days.some(
        (day) =>
          day >= fields.startDate &&
          day <= (fields.endDate || fields.startDate),
      ) &&
      (!params.get("workspace") ||
        (params.get("workspace") === "none"
          ? !fields.workspaceId
          : fields.workspaceId === params.get("workspace"))) &&
      (!params.get("tag") || fields.tags.includes(params.get("tag")!));
    natives.updateNative(visible ? event : null, id);
    setNativeOverrides((previous) => new Map(previous).set(id, event));
    guard.current = { dirty: false, busy: false };
    setMessage("");
    setMutation((value) => value + 1);
    navigate({ new: null, edit: null, event: id }, true);
  }
  const recordPage = records.pages.at(-1),
    nativePage = natives.pages.at(-1);
  const recordIncomplete =
    source !== "native" &&
    (!recordPage || !!recordPage.nextCursor || !!records.error);
  const nativeIncomplete =
    source !== "records" &&
    (!nativePage || !!nativePage.nextCursor || !!natives.error);
  if (!today || !url) return <p role="status">Loading calendar…</p>;
  if (!valid)
    return (
      <div className="surface-card">
        <h1>Calendar</h1>
        <p role="alert">This calendar link is invalid.</p>
        <a className="button button-secondary" href="/calendar">
          Reset calendar
        </a>
      </div>
    );
  return (
    <div className="calendar-module ui-stack">
      <header className="surface-card library-module-header">
        <div>
          <p className="library-eyebrow">Academic dates & appointments</p>
          <h1>Calendar</h1>
          <p className="muted-text">
            Plan appointments alongside dates from your account-wide Record
            Library.
          </p>
        </div>
        <button className="button" onClick={() => addEvent()}>
          <Plus size={18} aria-hidden="true" />
          Add Event
        </button>
      </header>
      <section
        className="surface-card calendar-panel"
        aria-labelledby="calendar-month-heading"
      >
        <div className="calendar-toolbar">
          <h2
            id="calendar-month-heading"
            tabIndex={-1}
            data-record-preview-focus
          >
            {monthLabel(month)}
          </h2>
          <div className="calendar-toolbar-actions">
            <button
              className="button button-secondary"
              aria-label="Previous month"
              disabled={
                !calendarMonthSchema.safeParse(moveMonth(month, -1)).success
              }
              onClick={() => filter({ month: moveMonth(month, -1) })}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              className="button button-secondary"
              onClick={() =>
                month === today.slice(0, 7)
                  ? openDay(today)
                  : filter({ month: today.slice(0, 7) })
              }
            >
              Today
            </button>
            <button
              className="button button-secondary"
              aria-label="Next month"
              disabled={
                !calendarMonthSchema.safeParse(moveMonth(month, 1)).success
              }
              onClick={() => filter({ month: moveMonth(month, 1) })}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <button
              className="button button-secondary"
              disabled={records.loading || natives.loading}
              onClick={() => {
                void records.load(undefined, true);
                void natives.load(undefined, true).then((page) => {
                  if (page) setNativeOverrides(new Map());
                });
              }}
            >
              <RefreshCw size={16} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>
        <div className="calendar-filter-heading">
          <div className="form-field">
            <label htmlFor="calendar-source">Show</label>
            <select
              id="calendar-source"
              value={source}
              onChange={(event) => filter({ source: event.target.value })}
            >
              <option value="all">Appointments & academic dates</option>
              <option value="native">Calendar appointments</option>
              <option value="records">Record Library dates</option>
            </select>
          </div>
          <details className="calendar-filter-details">
            <summary>Filters</summary>
            <div className="calendar-filters">
              {source !== "native" && (
                <fieldset className="calendar-filter-group">
                  <legend>Record Library dates</legend>
                  <div className="form-field">
                    <label htmlFor="calendar-category">Record category</label>
                    <select
                      id="calendar-category"
                      value={params.get("category") ?? ""}
                      onChange={(event) =>
                        filter({ category: event.target.value })
                      }
                    >
                      <option value="">All categories</option>
                      {Object.entries(recordCategories).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="calendar-status">Record status</label>
                    <select
                      id="calendar-status"
                      value={params.get("status") ?? "all"}
                      onChange={(event) =>
                        filter({ status: event.target.value })
                      }
                    >
                      <option value="all">All records</option>
                      <option value="active">Active</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="calendar-date-type">Date type</label>
                    <select
                      id="calendar-date-type"
                      value={params.get("dateType") ?? "all"}
                      onChange={(event) =>
                        filter({ dateType: event.target.value })
                      }
                    >
                      <option value="all">All date types</option>
                      {Object.entries(calendarDateTypes).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </fieldset>
              )}
              {source !== "records" && (
                <fieldset className="calendar-filter-group">
                  <legend>Native appointments only</legend>
                  <div className="form-field">
                    <label htmlFor="calendar-workspace">
                      Workspace association
                    </label>
                    <select
                      id="calendar-workspace"
                      value={params.get("workspace") ?? ""}
                      onChange={(event) =>
                        filter({ workspace: event.target.value })
                      }
                    >
                      <option value="">All workspaces / account-wide</option>
                      <option value="none">No workspace association</option>
                      {workspace?.workspaces.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                    {workspace?.nextCursor && (
                      <button
                        className="text-link"
                        onClick={() => void workspace.loadMore()}
                      >
                        More workspaces
                      </button>
                    )}
                  </div>
                  <TagPicker
                    label="# Appointment tag"
                    allowCreate={false}
                    includeArchived
                    multiple={false}
                    value={
                      params.get("tag")
                        ? [
                            {
                              id: params.get("tag")!,
                              name:
                                natives.pages
                                  .flatMap((page) => page.events)
                                  .flatMap((event) => event.resolvedTags ?? [])
                                  .find((tag) => tag.id === params.get("tag"))
                                  ?.name ?? "Selected tag",
                              status:
                                natives.pages
                                  .flatMap((page) => page.events)
                                  .flatMap((event) => event.resolvedTags ?? [])
                                  .find((tag) => tag.id === params.get("tag"))
                                  ?.status ?? "unavailable",
                            },
                          ]
                        : []
                    }
                    onChange={(tags) => filter({ tag: tags[0]?.id ?? null })}
                  />
                  <p className="muted-text text-sm">
                    These filters do not assign workspaces or tags to Record
                    Library dates.
                  </p>
                </fieldset>
              )}
            </div>
          </details>
        </div>
        <div className="calendar-coverage" aria-live="polite" role="status">
          {source !== "native" && (
            <p>
              {records.loading
                ? "Checking academic records…"
                : recordIncomplete
                  ? "Record coverage incomplete. Load more records to check for additional dates."
                  : "All matching academic records checked."}{" "}
              {records.progress}
            </p>
          )}
          {source !== "records" && (
            <p>
              {natives.loading
                ? "Loading appointments…"
                : nativeIncomplete
                  ? "Appointment coverage incomplete."
                  : "All matching appointments loaded."}{" "}
              {natives.progress}
            </p>
          )}
        </div>
        {records.error && (
          <p className="auth-error" role="alert">
            {records.error}{" "}
            <button
              className="text-link"
              onClick={() =>
                void records.load(recordPage?.nextCursor ?? undefined)
              }
            >
              Retry records
            </button>
          </p>
        )}
        {natives.error && (
          <p className="auth-error" role="alert">
            {natives.error}{" "}
            <button
              className="text-link"
              onClick={() =>
                void natives.load(nativePage?.nextCursor ?? undefined)
              }
            >
              Retry appointments
            </button>
          </p>
        )}
        <CalendarGrid
          month={month}
          label={monthLabel(month)}
          today={today}
          selected={selected || (days.includes(today) ? today : `${month}-01`)}
          days={days}
          byDay={byDay}
          onDay={openDay}
          onEntry={openEntry}
        />
        <div className="flex flex-wrap ui-inline">
          {recordPage?.nextCursor && (
            <button
              className="button button-secondary"
              disabled={records.loading}
              onClick={() => void records.load(recordPage.nextCursor!)}
            >
              {records.loading ? "Checking records…" : "Load more records"}
            </button>
          )}
          {nativePage?.nextCursor && (
            <button
              className="button button-secondary"
              disabled={natives.loading}
              onClick={() => void natives.load(nativePage.nextCursor!)}
            >
              {natives.loading
                ? "Loading appointments…"
                : "Load more appointments"}
            </button>
          )}
        </div>
        <details className="calendar-retrieval-details">
          <summary>Calendar coverage</summary>
          <p>
            {records.pages.reduce((sum, page) => sum + page.scanned, 0)}{" "}
            academic records checked. Record traversal and appointment
            pagination are independent. Cached months are snapshots; Refresh
            after source edits or changes made elsewhere.
          </p>
        </details>
      </section>
      {!recordId && creating && (
        <RecordModal
          className="calendar-editor-modal"
          eyebrow="SCHEDULING"
          confirmation={confirmation}
          closeLabel="Close event editor"
          titleId="calendar-create-heading"
          onRequestClose={close}
          onAfterClose={restore}
          message={message}
          footer={
            <div className="calendar-footer-actions">
              <button className="button button-secondary" onClick={close}>
                Cancel
              </button>
              <button
                className="button"
                type="submit"
                form="calendar-event-form"
                disabled={operationBusy}
              >
                {operationBusy ? "Saving…" : "Create Event"}
              </button>
            </div>
          }
        >
          <h2
            id="calendar-create-heading"
            className="record-title"
            tabIndex={-1}
          >
            New Event
          </h2>
          <EventEditor
            day={selected || today}
            onSaved={saved}
            onStateChange={onStateChange}
          />
        </RecordModal>
      )}
      {!recordId && !creating && eventId && (
        <NativeEventDialog
          key={`${eventId}:${mutation}`}
          id={eventId}
          editing={editing}
          confirmation={confirmation}
          requestConfirmation={requestConfirmation}
          message={message}
          operationBusy={operationBusy}
          onClose={close}
          onEdit={() => navigate({ edit: "1" })}
          onRecord={(id) =>
            openEntry({
              id,
              title: "",
              date: selected,
              label: "",
              kind: "",
              recordId: id,
            })
          }
          onSaved={saved}
          onDeleted={(id) => {
            natives.updateNative(null, id);
            setNativeOverrides((previous) => new Map(previous).set(id, null));
            guard.current = { dirty: false, busy: false };
            close();
          }}
          restore={restore}
          onStateChange={onStateChange}
        />
      )}
      {!recordId && !creating && !eventId && selected && (
        <RecordModal
          eyebrow="Calendar · Day details"
          closeLabel="Close day details"
          titleId="calendar-day-heading"
          onRequestClose={close}
          onAfterClose={restore}
          message=""
          footer={
            <>
              <button className="button" onClick={() => addEvent(true)}>
                <Plus size={17} aria-hidden="true" />
                Add Event
              </button>
              <button className="button button-secondary" onClick={close}>
                Close day
              </button>
            </>
          }
        >
          <header className="calendar-day-heading">
            <CalendarDays aria-hidden="true" />
            <div>
              <h2
                className="record-title"
                id="calendar-day-heading"
                tabIndex={-1}
              >
                {dayLabel(selected)}
              </h2>
              <p className="muted-text">
                {(byDay.get(selected) ?? []).length} currently loaded events
              </p>
            </div>
          </header>
          {recordIncomplete || nativeIncomplete ? (
            <p className="calendar-day-coverage">
              Coverage is incomplete. Additional events may not yet be loaded.
            </p>
          ) : null}
          {(byDay.get(selected) ?? []).length ? (
            <ul className="calendar-day-list">
              {byDay.get(selected)!.map((entry) => (
                <li key={entry.id}>
                  <button onClick={() => openEntry(entry)}>
                    <span
                      className={`calendar-entry-mark calendar-event-${entry.kind}`}
                      aria-hidden="true"
                    />
                    <span>
                      <small>{entry.label}</small>
                      <strong>{entry.title}</strong>
                      {entry.category && entry.status && (
                        <span className="record-badges">
                          <RecordCategoryBadge category={entry.category} />
                          <RecordStatusBadge status={entry.status} />
                        </span>
                      )}
                    </span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted-text">
              No events are currently loaded for this date.
            </p>
          )}
        </RecordModal>
      )}
      <Library
        initialPage={{ records: [], nextCursor: null }}
        previewOnly
        previewRef={preview}
        onPreviewNavigation={changed}
        previewRefreshNotice="Record saved. Refresh Calendar to update academic dates."
      />
    </div>
  );
}
