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
  FileText,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Filter,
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
  dateOnlyUTC,
  dateKey,
  isDateOnly,
  localToday,
  monthDays,
  monthLabel,
  moveMonth,
} from "./dates";
import { useCalendarNavigation } from "./navigation";
import { useCalendarData } from "./use-calendar-data";
import { CalendarGrid, type DisplayCalendarEntry } from "./calendar-grid";
import {
  PageHeader,
  ModuleToolbar,
  PageBreadcrumbs,
} from "@/components/shared/page-header";
import { WorkspaceFrame } from "@/components/shared/workspace-frame";
import type { DraftGuard } from "@/components/shared/use-panel-draft";
import { calendarDisplayLabel } from "./week-layout";
import { timeLabel } from "./scheduling-controls";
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
  const draftGuard = useRef<DraftGuard | null>(null);
  const onGuard = useCallback((value: DraftGuard | null) => {
    draftGuard.current = value;
  }, []);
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
  const canLeave = useCallback((resume?: () => void) => {
    if (confirming.current) return false;
    if (guard.current.busy) {
      setMessage("Please wait for the current event operation to finish.");
      return false;
    }
    if (!guard.current.dirty) return true;
    draftGuard.current?.(() => {
      guard.current = { dirty: false, busy: false };
      resume?.();
    });
    return false;
  }, []);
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
      label: calendarDisplayLabel(calendarDateTypes[entry.dateField]),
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
    for (const event of events) {
      const end = dateOnlyUTC(event.endDate || event.startDate);
      if (
        !event.allDay &&
        event.endTime === "00:00" &&
        event.endDate > event.startDate
      )
        end.setUTCDate(end.getUTCDate() - 1);
      const spanEnd = dateKey(end);
      for (const day of days)
        if (day >= event.startDate && day <= spanEnd)
          projected.push({
            id: `calendar:${event.id}:${day}`,
            date: day,
            title: event.title,
            label: event.allDay
              ? "Calendar appointment · All day"
              : `Calendar appointment · ${event.startTime} ${event.timeZone}`,
            time: event.allDay ? "All day" : timeLabel(event.startTime),
            spanStart: event.startDate,
            spanEnd,
            kind: "native",
            eventId: event.id,
          });
    }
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
    const unload = (event: BeforeUnloadEvent) => {
      // Editors use the shared lifecycle; Details can also own a pending delete.
      if (guard.current.busy && !draftGuard.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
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
    const current = new URLSearchParams(window.location.search);
    const closed = navigate(
      current.has("new") || current.has("event")
        ? { new: null, event: null, edit: null }
        : { day: null },
      true,
    );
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
  const recordIncomplete =
    source !== "native" && (!records.complete || !!records.error);
  const nativeIncomplete =
    source !== "records" && (!natives.complete || !!natives.error);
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
    <div className="calendar-module">
      <WorkspaceFrame
        resizable
        panel={
          creating ? (
            <EventEditor
              day={selected || today}
              onSaved={saved}
              onClose={close}
              onAfterClose={restore}
              onGuard={onGuard}
              onStateChange={onStateChange}
              onRecord={(id) => preview.current?.open(id)}
            />
          ) : eventId ? (
            <NativeEventDialog
              key={`${eventId}:${mutation}`}
              id={eventId}
              onGuard={onGuard}
              editing={editing}
              requestConfirmation={requestConfirmation}
              operationBusy={operationBusy}
              onClose={close}
              onEdit={() => navigate({ edit: "1" })}
              onBack={() => navigate({ edit: null }, true)}
              onRecord={(id) => preview.current?.open(id)}
              onSaved={saved}
              onDeleted={(id) => {
                natives.updateNative(null, id);
                setNativeOverrides((previous) =>
                  new Map(previous).set(id, null),
                );
                guard.current = { dirty: false, busy: false };
                close();
              }}
              restore={restore}
              onStateChange={onStateChange}
            />
          ) : null
        }
      >
        <div className="calendar-workspace ui-stack">
          <PageHeader
            title="Calendar"
            eyebrow="Academic scheduling"
            breadcrumbs={
              <PageBreadcrumbs
                items={[
                  { label: "Home", href: "/dashboard" },
                  { label: "Calendar" },
                ]}
              />
            }
            description="Plan appointments alongside dates from your account-wide Record Library."
            navigation={
              <ModuleToolbar
                label="Calendar navigation"
                actions={
                  <>
                    <span
                      className="module-view-indicator"
                      aria-label="Current calendar view"
                    >
                      Month
                    </span>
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
                      <span>Refresh</span>
                    </button>
                  </>
                }
              >
                <div className="ui-inline flex flex-wrap">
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
                    aria-label="Previous month"
                    disabled={
                      !calendarMonthSchema.safeParse(moveMonth(month, -1))
                        .success
                    }
                    onClick={() => filter({ month: moveMonth(month, -1) })}
                  >
                    <ChevronLeft size={18} aria-hidden="true" />
                  </button>
                  <button
                    className="button button-secondary"
                    aria-label="Next month"
                    disabled={
                      !calendarMonthSchema.safeParse(moveMonth(month, 1))
                        .success
                    }
                    onClick={() => filter({ month: moveMonth(month, 1) })}
                  >
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>

                <h2
                  id="calendar-month-heading"
                  tabIndex={-1}
                  data-record-preview-focus
                >
                  {monthLabel(month)}
                </h2>
              </ModuleToolbar>
            }
            utilities={
              <ModuleToolbar label="Calendar utilities">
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
                  <summary>
                    <Filter size={16} aria-hidden="true" /> Filters
                  </summary>
                  <div className="calendar-filters">
                    {source !== "native" && (
                      <fieldset className="calendar-filter-group">
                        <legend>Record Library dates</legend>
                        <div className="form-field">
                          <label htmlFor="calendar-category">
                            Record category
                          </label>
                          <select
                            id="calendar-category"
                            value={params.get("category") ?? ""}
                            onChange={(event) =>
                              filter({ category: event.target.value })
                            }
                          >
                            <option value="">All categories</option>
                            {Object.entries(recordCategories).map(
                              ([id, label]) => (
                                <option key={id} value={id}>
                                  {label}
                                </option>
                              ),
                            )}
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
                            {Object.entries(calendarDateTypes).map(
                              ([id, label]) => (
                                <option key={id} value={id}>
                                  {calendarDisplayLabel(label)}
                                </option>
                              ),
                            )}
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
                            <option value="">
                              All workspaces / account-wide
                            </option>
                            <option value="none">
                              No workspace association
                            </option>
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
                                        .flatMap(
                                          (event) => event.resolvedTags ?? [],
                                        )
                                        .find(
                                          (tag) => tag.id === params.get("tag"),
                                        )?.name ?? "Selected tag",
                                    status:
                                      natives.pages
                                        .flatMap((page) => page.events)
                                        .flatMap(
                                          (event) => event.resolvedTags ?? [],
                                        )
                                        .find(
                                          (tag) => tag.id === params.get("tag"),
                                        )?.status ?? "unavailable",
                                  },
                                ]
                              : []
                          }
                          onChange={(tags) =>
                            filter({ tag: tags[0]?.id ?? null })
                          }
                        />
                        <p className="muted-text text-sm">
                          These filters do not assign workspaces or tags to
                          Record Library dates.
                        </p>
                      </fieldset>
                    )}
                  </div>
                </details>
              </ModuleToolbar>
            }
          >
            <button className="button" onClick={() => addEvent()}>
              <Plus size={18} aria-hidden="true" /> Add Event
            </button>
          </PageHeader>
          {message && <p role="status">{message}</p>}
          <section
            className="calendar-panel"
            aria-labelledby="calendar-month-heading"
          >
            <div className="calendar-coverage" aria-live="polite" role="status">
              {records.error || natives.error
                ? "Some calendar entries couldn’t be loaded."
                : recordIncomplete ||
                    nativeIncomplete ||
                    records.loading ||
                    natives.loading
                  ? "Finishing calendar loading…"
                  : "Calendar is up to date."}
              {(records.error || natives.error) && (
                <button
                  className="text-link"
                  onClick={() => {
                    if (records.error)
                      void records.load(
                        records.pages.at(-1)?.nextCursor ?? undefined,
                      );
                    if (natives.error)
                      void natives.load(
                        natives.pages.at(-1)?.nextCursor ?? undefined,
                      );
                  }}
                >
                  Retry
                </button>
              )}
            </div>
            <CalendarGrid
              month={month}
              label={monthLabel(month)}
              today={today}
              selectedEvent={eventId}
              selected={
                selected || (days.includes(today) ? today : `${month}-01`)
              }
              days={days}
              byDay={byDay}
              onDay={openDay}
              onEntry={openEntry}
            />
          </section>
        </div>
      </WorkspaceFrame>
      {confirmation && (
        <RecordModal
          titleId="calendar-confirm-heading"
          confirmation={confirmation}
          onRequestClose={confirmation.onCancel}
          onAfterClose={() => {}}
          message=""
        >
          <span id="calendar-confirm-heading" className="sr-only">
            Confirm event action
          </span>
        </RecordModal>
      )}
      {!recordId && !creating && !eventId && selected && (
        <RecordModal
          className="calendar-day-modal"
          eyebrow="DAY DETAILS"
          closeLabel="Close day details"
          titleId="calendar-day-heading"
          onRequestClose={close}
          onAfterClose={restore}
          message=""
          footer={
            <div className="calendar-editor-footer">
              <button className="button button-secondary" onClick={close}>
                Close
              </button>
              <button className="button" onClick={() => addEvent(true)}>
                <Plus size={17} aria-hidden="true" />
                Add Event
              </button>
            </div>
          }
        >
          <header className="calendar-day-heading">
            <div>
              <h2
                className="record-title"
                id="calendar-day-heading"
                tabIndex={-1}
              >
                {dayLabel(selected)}
              </h2>
              <p className="muted-text">
                {(byDay.get(selected) ?? []).length
                  ? `${byDay.get(selected)!.length} ${byDay.get(selected)!.length === 1 ? "event" : "events"}`
                  : recordIncomplete || nativeIncomplete
                    ? "Checking this date…"
                    : "No events"}
                {(byDay.get(selected) ?? []).length > 0 &&
                (recordIncomplete || nativeIncomplete)
                  ? " so far"
                  : ""}
              </p>
            </div>
          </header>
          {(byDay.get(selected) ?? []).length ? (
            <ul className="calendar-day-list">
              {byDay.get(selected)!.map((entry) => (
                <li key={entry.id}>
                  <button
                    className={`calendar-day-row calendar-row-${entry.kind}`}
                    aria-label={`${entry.label} · ${entry.title}`}
                    onClick={() => openEntry(entry)}
                  >
                    <span className="calendar-day-icon" aria-hidden="true">
                      {entry.recordId ? (
                        <FileText size={21} />
                      ) : (
                        <CalendarDays size={21} />
                      )}
                    </span>
                    <span>
                      <small>
                        {entry.recordId ? entry.label : "Calendar event"}
                      </small>
                      <strong>{entry.title}</strong>
                      {entry.eventId && (
                        <span className="muted-text text-sm">
                          {entry.label.replace("Calendar appointment · ", "")}
                        </span>
                      )}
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
            <div className="calendar-day-empty">
              <span className="calendar-day-icon" aria-hidden="true">
                <CalendarDays size={32} />
              </span>
              <h3>
                {recordIncomplete || nativeIncomplete
                  ? "No events to show yet"
                  : "No events for this date"}
              </h3>
              <p className="muted-text">
                {recordIncomplete || nativeIncomplete
                  ? "Calendar loading is not finished. Close this view to check the month’s status or retry."
                  : "Add an appointment, meeting, or academic activity to keep track of important dates."}
              </p>
            </div>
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
