"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
  ListChecks,
  Plus,
  Target,
} from "lucide-react";
import {
  useAcademicWorkspaces,
  workspaceRequest,
  workspaceMutation,
} from "@/features/workspaces/workspace-context";
import { WorkspaceSwitcher } from "@/features/workspaces/workspace-switcher";
import { useToast } from "@/components/shared/toast-provider";
import type { Confirmation } from "@/components/shared/confirmation";
import { RecordModal } from "@/features/library/record-modal";
import { ReferencePicker } from "@/features/references/reference-picker";
import { Library, type RecordPreviewHandle } from "@/features/library/library";
import {
  LocalTimestamp,
  readableDate,
  RecordCategoryBadge,
  RecordStatusBadge,
} from "@/features/library/record-detail";
import {
  priorities,
  requirementStatuses,
  taskStatuses,
  taskProgress,
  requirementInputSchema,
  taskInputSchema,
  type Requirement,
  type RequirementInput,
  type TaskInput,
  type RequirementTask,
  type RequirementPage,
} from "@/schemas/requirement";
import { RequirementEditor } from "./requirement-editor";

// Empty titles are drafts only; server parsing is always mandatory.
const newRequirement = (area: string): RequirementInput => ({
  title: "",
  description: "",
  area,
  status: "not_started",
  priority: "normal",
  targetDate: "",
  tags: [],
  relatedRecords: [],
});
const newTask: TaskInput = {
  title: "",
  description: "",
  status: "not_started",
  priority: "normal",
  dueDate: "",
};
function fields(item: Requirement): RequirementInput {
  return requirementInputSchema.parse(
    Object.fromEntries(
      Object.keys(requirementInputSchema.shape).map((key) => [
        key,
        item[key as keyof Requirement],
      ]),
    ),
  );
}
function Status({
  value,
  archived = false,
}: {
  value: Requirement["status"];
  archived?: boolean;
}) {
  return (
    <span
      className={`requirement-status requirement-status-${archived ? "archived" : value}`}
    >
      {archived ? "Archived" : requirementStatuses[value]}
    </span>
  );
}
function Progress({ tasks }: { tasks: RequirementTask[] }) {
  const progress = taskProgress(tasks);
  return (
    <div className="requirement-progress">
      <progress
        aria-label="Task completion"
        max={100}
        value={progress.percent}
      />
      <span>{progress.percent}%</span>
    </div>
  );
}
export function Requirements() {
  const context = useAcademicWorkspaces();
  const workspaceId = context?.selected?.id;
  // Remount workspace-local state on every selection change; no previous data flashes.
  return (
    <div className="ui-stack requirements-module">
      <header className="requirements-page-header">
        <div>
          <p className="muted-text text-sm">
            <Link href="/dashboard">Home</Link> / Academic workspace
          </p>
          <h1 className="record-title">Requirements &amp; Tasks</h1>
          <p className="muted-text">
            Plan academic objectives, manage the work, and connect supporting
            records.
          </p>
        </div>
        <WorkspaceSwitcher />
      </header>
      {context?.loading || context?.busy ? (
        <p role="status">Loading academic workspace…</p>
      ) : context?.error ? (
        <div role="alert">
          {context.error}
          <button
            className="button button-secondary"
            onClick={() => void context.refresh().catch(() => {})}
          >
            Retry
          </button>
        </div>
      ) : workspaceId ? (
        <WorkspaceRequirements
          key={workspaceId}
          workspaceId={workspaceId}
          workspaceType={context.selected!.type}
        />
      ) : (
        <section className="surface-card ui-stack">
          <h2>Select an academic workspace</h2>
          <p>
            Requirements belong to a workspace. Choose one above or create one
            to begin.
          </p>
          <Link className="button" href="/academic-workspaces">
            Manage Workspaces
          </Link>
        </section>
      )}
    </div>
  );
}
export function WorkspaceRequirements({
  workspaceId,
  workspaceType,
}: {
  workspaceId: string;
  workspaceType: "tenure" | "phd_defense";
}) {
  const [page, setPage] = useState<RequirementPage>({
    requirements: [],
    nextCursor: null,
  });
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [tab, setTab] = useState("Overview"),
    [search, setSearch] = useState(""),
    [status, setStatus] = useState("all"),
    [priority, setPriority] = useState("all"),
    [area, setArea] = useState("all"),
    [archive, setArchive] = useState("active");
  const [selected, setSelected] = useState<Requirement | null>(null),
    [detailLoading, setDetailLoading] = useState(false);
  const [editor, setEditor] = useState<{
    kind: "requirement" | "task";
    initial: RequirementInput | TaskInput;
    taskId?: string;
    creating?: boolean;
  } | null>(null);
  const [picker, setPicker] = useState(false),
    [confirmation, setConfirmation] = useState<Confirmation>();
  const sequence = useRef(0),
    operation = useRef(false),
    mounted = useRef(true),
    origin = useRef<HTMLElement | null>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null),
    preview = useRef<RecordPreviewHandle>(null);
  const toast = useToast();
  const base = `/api/academic-workspaces/${workspaceId}/requirements`;
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    workspaceRequest<RequirementPage>(base, { signal: controller.signal })
      .then((value) => {
        if (!controller.signal.aborted) setPage(value);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [base]);
  async function loadMore(reset = false) {
    if (operation.current) return;
    operation.current = true;
    setLoading(true);
    setError("");
    try {
      const value = await workspaceRequest<RequirementPage>(
        `${base}${!reset && page.nextCursor ? `?cursor=${page.nextCursor}` : ""}`,
      );
      if (mounted.current)
        setPage((old) => ({
          ...value,
          requirements: [
            ...new Map(
              [...(reset ? [] : old.requirements), ...value.requirements].map(
                (item) => [item.id, item],
              ),
            ).values(),
          ],
        }));
    } catch (error) {
      if (mounted.current)
        setError(
          error instanceof Error
            ? error.message
            : "Unable to load requirements.",
        );
    } finally {
      operation.current = false;
      if (mounted.current) setLoading(false);
    }
  }
  async function open(id: string) {
    if (operation.current) return;
    const current = ++sequence.current;
    origin.current = document.activeElement as HTMLElement;
    setSelected(null);
    setDetailLoading(true);
    setError("");
    try {
      const item = await workspaceRequest<Requirement>(`${base}/${id}`);
      if (mounted.current && current === sequence.current) {
        setSelected(item);
        requestAnimationFrame(() => detailHeading.current?.focus());
      }
    } catch (error) {
      if (mounted.current && current === sequence.current)
        setError(
          error instanceof Error
            ? error.message
            : "Unable to load requirement.",
        );
    } finally {
      if (mounted.current && current === sequence.current)
        setDetailLoading(false);
    }
  }
  async function mutate(change: Record<string, unknown>) {
    if (!selected || operation.current)
      throw Error("Please wait for the current operation.");
    operation.current = true;
    setBusy(true);
    setError("");
    try {
      await workspaceRequest(
        `${base}/${selected.id}`,
        workspaceMutation({ ...change, revision: selected.revision }),
      );
      // A committed write followed by a failed read must not be reported as an unsaved write.
      setEditor(null);
      setPicker(false);
      try {
        const item = await workspaceRequest<Requirement>(
          `${base}/${selected.id}`,
        );
        if (mounted.current) {
          setSelected(item);
          setPage((old) => ({
            ...old,
            requirements: old.requirements.map((row) =>
              row.id === item.id ? item : row,
            ),
          }));
        }
      } catch {
        if (mounted.current) {
          setSelected(null);
          setError(
            "Changes were saved, but could not be refreshed. Reload requirements before editing again.",
          );
        }
      }
      toast.success("Requirement updated");
    } catch (error) {
      toast.error("Unable to update requirement");
      throw error;
    } finally {
      operation.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function action(change: Record<string, unknown>) {
    try {
      await mutate(change);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to update requirement.",
      );
    }
  }
  function confirm(
    title: string,
    description: string,
    label: string,
    perform: () => void,
  ) {
    origin.current = document.activeElement as HTMLElement;
    setConfirmation({
      title,
      description,
      confirmLabel: label,
      cancelLabel: "Cancel",
      onCancel: () => setConfirmation(undefined),
      onConfirm: () => {
        setConfirmation(undefined);
        perform();
      },
    });
  }
  const suggested =
    workspaceType === "tenure"
      ? [
          "Teaching",
          "Research & Creative Activity",
          "Service & Leadership",
          "Professional Development",
        ]
      : [
          "Dissertation",
          "Research",
          "Committee Preparation",
          "Defense & Submission",
        ];
  const areas = [
    ...new Set([...suggested, ...page.requirements.map((item) => item.area)]),
  ];
  const active = page.requirements.filter((item) => !item.archived),
    fulfilled = active.filter((item) => item.status === "fulfilled").length;
  const allTasks = active.flatMap((item) => item.tasks),
    progress = taskProgress(allTasks);
  const visible = page.requirements.filter(
    (item) =>
      (archive === "all" || item.archived === (archive === "archived")) &&
      (status === "all" || item.status === status) &&
      (priority === "all" || item.priority === priority) &&
      (area === "all" || item.area === area) &&
      (!search.trim() ||
        [
          item.title,
          item.description,
          item.area,
          ...item.tasks.flatMap((task) => [task.title, task.description]),
        ].some((text) =>
          text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
        )),
  );
  const closeDetail = () => {
    ++sequence.current;
    setSelected(null);
    setDetailLoading(false);
    origin.current?.focus();
  };
  const incomplete = loading || !!page.nextCursor || !!error;
  return (
    <>
      <div
        role="tablist"
        aria-label="Requirements views"
        className="requirements-tabs"
      >
        {["Overview", "Requirements", "Tasks", "Timeline"].map(
          (name, index, tabs) => (
            <button
              key={name}
              id={`requirements-tab-${name}`}
              role="tab"
              aria-selected={tab === name}
              aria-controls="requirements-view"
              tabIndex={tab === name ? 0 : -1}
              onClick={() => setTab(name)}
              onKeyDown={(event) => {
                if (
                  ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
                ) {
                  event.preventDefault();
                  const next =
                    event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? 3
                        : (index + (event.key === "ArrowRight" ? 1 : -1) + 4) %
                          4;
                  setTab(tabs[next]);
                  document
                    .getElementById(`requirements-tab-${tabs[next]}`)
                    ?.focus();
                }
              }}
            >
              {name}
            </button>
          ),
        )}
      </div>
      <div className="requirements-summary">
        {[
          [Target, `${fulfilled}/${active.length}`, "Requirements fulfilled"],
          [
            ListChecks,
            `${progress.complete}/${progress.total}`,
            "Tasks complete",
          ],
          [
            BookOpen,
            String(
              active.reduce(
                (count, item) => count + item.relatedRecords.length,
                0,
              ),
            ),
            "Record links",
          ],
          [
            CheckCircle2,
            `${active.filter((item) => item.targetDate && item.status !== "fulfilled").length}`,
            "Open requirements with targets",
          ],
        ].map(([Icon, value, label]) => {
          const Component = Icon as typeof Target;
          return (
            <section className="surface-card" key={String(label)}>
              <Component size={22} aria-hidden="true" />
              <div>
                <strong>{String(value)}</strong>
                <p className="muted-text text-sm">{String(label)}</p>
              </div>
            </section>
          );
        })}
      </div>
      <p className="muted-text text-sm" role="status">
        {incomplete
          ? "Summaries and filters cover loaded requirements only. Load remaining requirements for a complete workspace view."
          : "All workspace requirements loaded."}{" "}
        Task completion and requirement fulfillment are independent.
      </p>
      {error && (
        <div role="alert" className="auth-error">
          {error}{" "}
          <button
            className="button button-secondary"
            disabled={loading || busy}
            onClick={() => {
              closeDetail();
              void loadMore(true);
            }}
          >
            Reload requirements
          </button>
        </div>
      )}
      {loading && <p role="status">Loading requirements…</p>}
      <div
        id="requirements-view"
        role="tabpanel"
        aria-labelledby={`requirements-tab-${tab}`}
        className="ui-stack"
      >
        <div className="requirements-toolbar">
          <label className="form-field requirements-search">
            <span>Search requirements and tasks</span>
            <input
              type="search"
              maxLength={300}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <label className="form-field">
            <span>Requirement status</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              {Object.entries(requirementStatuses).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Requirement priority</span>
            <select
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            >
              <option value="all">All priorities</option>
              {Object.entries(priorities).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Academic area</span>
            <select
              value={area}
              onChange={(event) => setArea(event.target.value)}
            >
              <option value="all">All areas</option>
              {areas.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>Visibility</span>
            <select
              value={archive}
              onChange={(event) => setArchive(event.target.value)}
            >
              <option value="active">Active</option>
              <option value="archived">Archived</option>
              <option value="all">All</option>
            </select>
          </label>
          <button
            className="button"
            disabled={busy || detailLoading}
            onClick={() =>
              setEditor({
                kind: "requirement",
                initial: newRequirement(suggested[0]),
                creating: true,
              })
            }
          >
            <Plus size={18} aria-hidden="true" /> Add Requirement
          </button>
        </div>
        <div
          className={`requirements-columns ${selected || detailLoading ? "has-detail" : ""}`}
        >
          <section aria-label="Workspace requirements" className="ui-stack">
            {tab === "Timeline" ? (
              <div className="surface-card">
                <h2>Timeline</h2>
                <p className="muted-text">
                  Timeline planning and Calendar integration are deferred.
                  Target and due dates remain available in requirement details
                  and Tasks.
                </p>
              </div>
            ) : tab === "Tasks" ? (
              <div className="surface-card ui-stack">
                <h2>Tasks</h2>
                {visible.flatMap((item) =>
                  item.tasks.map((task) => (
                    <button
                      key={`${item.id}-${task.id}`}
                      className="requirement-task-summary"
                      onClick={() => void open(item.id)}
                    >
                      <ListChecks size={20} aria-hidden="true" />
                      <span>
                        <strong>{task.title}</strong>
                        <small>
                          {item.title} · {taskStatuses[task.status]} ·{" "}
                          {priorities[task.priority]} priority
                          {task.dueDate
                            ? ` · ${readableDate(task.dueDate)}`
                            : ""}
                        </small>
                      </span>
                      <ChevronRight size={18} aria-hidden="true" />
                    </button>
                  )),
                )}
                {!visible.some((item) => item.tasks.length) && (
                  <p className="muted-text">
                    No tasks in the matching loaded requirements.
                  </p>
                )}
              </div>
            ) : (
              <>
                {!visible.length && !loading && (
                  <section className="surface-card">
                    <h2>
                      {incomplete
                        ? "No matching requirements loaded yet"
                        : "No matching requirements"}
                    </h2>
                    <p className="muted-text">
                      Add a requirement or adjust your filters to begin.
                    </p>
                  </section>
                )}
                {areas
                  .filter((name) => visible.some((item) => item.area === name))
                  .map((name) => {
                    const items = visible.filter((item) => item.area === name);
                    return (
                      <details key={name} className="requirement-area" open>
                        <summary>
                          <GraduationCap size={22} aria-hidden="true" />
                          <span>
                            <strong>{name}</strong>
                            <small>
                              {items.length} requirements ·{" "}
                              {items.reduce(
                                (sum, item) => sum + item.tasks.length,
                                0,
                              )}{" "}
                              tasks ·{" "}
                              {
                                items.filter(
                                  (item) => item.status === "fulfilled",
                                ).length
                              }{" "}
                              fulfilled
                            </small>
                          </span>
                        </summary>
                        <ul>
                          {items.map((item) => (
                            <li key={item.id}>
                              <button
                                className={`requirement-row ${selected?.id === item.id ? "is-selected" : ""}`}
                                aria-pressed={selected?.id === item.id}
                                disabled={busy}
                                onClick={() => void open(item.id)}
                              >
                                <span className="requirement-row-title">
                                  <strong>{item.title}</strong>
                                  <small>
                                    {item.tasks.length} tasks ·{" "}
                                    {item.relatedRecords.length} linked records
                                    · {priorities[item.priority]} priority
                                  </small>
                                </span>
                                <Progress tasks={item.tasks} />
                                <Status
                                  value={item.status}
                                  archived={item.archived}
                                />
                                <ChevronRight size={18} aria-hidden="true" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </details>
                    );
                  })}
              </>
            )}
            {page.nextCursor && (
              <button
                className="button button-secondary"
                disabled={loading || busy}
                onClick={() => void loadMore()}
              >
                Load more requirements
              </button>
            )}
          </section>
          {detailLoading ? (
            <aside className="surface-card" role="status">
              Loading requirement details…
            </aside>
          ) : (
            selected && (
              <aside
                className="requirements-detail surface-card ui-stack"
                aria-labelledby="requirement-detail-title"
              >
                <div className="requirements-detail-heading">
                  <div>
                    <p className="eyebrow">ACADEMIC REQUIREMENT</p>
                    <h2
                      id="requirement-detail-title"
                      className="record-title"
                      tabIndex={-1}
                      ref={detailHeading}
                    >
                      {selected.title}
                    </h2>
                  </div>
                  <button
                    className="button button-secondary"
                    disabled={busy}
                    onClick={closeDetail}
                  >
                    Close
                  </button>
                </div>
                <div className="ui-inline flex flex-wrap">
                  <Status
                    value={selected.status}
                    archived={selected.archived}
                  />
                  <span className="requirement-status">{selected.area}</span>
                  <span className="requirement-status">
                    {priorities[selected.priority]} priority
                  </span>
                </div>
                <section className="ui-stack">
                  <h3>Description</h3>
                  <p className="whitespace-pre-wrap">
                    {selected.description || "No description provided."}
                  </p>
                  {selected.targetDate && (
                    <p className="muted-text">
                      Target: {readableDate(selected.targetDate)}
                    </p>
                  )}
                </section>
                <section className="ui-stack">
                  <h3>Task progress</h3>
                  <Progress tasks={selected.tasks} />
                  <p className="muted-text text-sm">
                    {taskProgress(selected.tasks).complete} of{" "}
                    {selected.tasks.length} tasks complete. Fulfillment is
                    assessed separately.
                  </p>
                  <button
                    className="button button-secondary"
                    disabled={busy || selected.archived}
                    onClick={() =>
                      void action({
                        action: "edit",
                        fields: {
                          ...fields(selected),
                          status:
                            selected.status === "fulfilled"
                              ? "in_progress"
                              : "fulfilled",
                        },
                      })
                    }
                  >
                    {selected.status === "fulfilled"
                      ? "Reopen requirement"
                      : "Mark requirement fulfilled"}
                  </button>
                </section>
                <section className="ui-stack">
                  <div className="requirements-section-heading">
                    <h3>Tasks ({selected.tasks.length})</h3>
                    <button
                      className="button button-secondary"
                      disabled={
                        busy ||
                        selected.archived ||
                        selected.tasks.length >= 100
                      }
                      onClick={() =>
                        setEditor({ kind: "task", initial: newTask })
                      }
                    >
                      Add Task
                    </button>
                  </div>
                  <ul className="requirements-task-list">
                    {selected.tasks.map((task) => (
                      <li key={task.id}>
                        <div className="requirements-task-heading">
                          <button
                            className="workspace-icon-button"
                            aria-label={`${task.status === "complete" ? "Reopen" : "Complete"} ${task.title}`}
                            disabled={busy || selected.archived}
                            onClick={() =>
                              void action({
                                action: "task-save",
                                taskId: task.id,
                                fields: {
                                  ...taskInputSchema.parse({
                                    title: task.title,
                                    description: task.description,
                                    status: task.status,
                                    priority: task.priority,
                                    dueDate: task.dueDate,
                                  }),
                                  status:
                                    task.status === "complete"
                                      ? "not_started"
                                      : "complete",
                                },
                              })
                            }
                          >
                            <CheckCircle2
                              aria-hidden="true"
                              className={
                                task.status === "complete"
                                  ? "requirement-complete"
                                  : "muted-text"
                              }
                              size={22}
                            />
                          </button>
                          <span>
                            <strong>{task.title}</strong>
                            <small>
                              {taskStatuses[task.status]} ·{" "}
                              {priorities[task.priority]} priority
                              {task.dueDate
                                ? ` · ${readableDate(task.dueDate)}`
                                : ""}
                            </small>
                          </span>
                        </div>
                        {task.description && (
                          <p className="muted-text text-sm">
                            {task.description}
                          </p>
                        )}
                        <div className="requirements-task-actions">
                          <button
                            className="button button-secondary"
                            disabled={busy || selected.archived}
                            onClick={() =>
                              setEditor({
                                kind: "task",
                                taskId: task.id,
                                initial: {
                                  title: task.title,
                                  description: task.description,
                                  status: task.status,
                                  priority: task.priority,
                                  dueDate: task.dueDate,
                                },
                              })
                            }
                          >
                            Edit task
                          </button>
                          <button
                            className="button button-secondary"
                            disabled={busy || selected.archived}
                            onClick={() =>
                              confirm(
                                "Delete task?",
                                `Remove '${task.title}'? Its previous revisions remain in requirement history.`,
                                "Delete Task",
                                () =>
                                  void action({
                                    action: "task-delete",
                                    taskId: task.id,
                                  }),
                              )
                            }
                          >
                            Delete
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {!selected.tasks.length && (
                    <p className="muted-text">
                      No tasks yet. Add the work needed to achieve this
                      requirement.
                    </p>
                  )}
                </section>
                <section className="ui-stack">
                  <div className="requirements-section-heading">
                    <h3>
                      Linked academic records ({selected.relatedRecords.length})
                    </h3>
                    <button
                      className="button button-secondary"
                      disabled={
                        busy ||
                        selected.archived ||
                        selected.relatedRecords.length >= 20
                      }
                      onClick={() => {
                        origin.current = document.activeElement as HTMLElement;
                        setPicker(true);
                      }}
                    >
                      Link Records
                    </button>
                  </div>
                  {selected.resolvedRecords?.map((resolution) => (
                    <div
                      key={resolution.ref.id}
                      className="requirements-reference"
                    >
                      <button
                        className="requirement-reference-open"
                        disabled={resolution.availability !== "available"}
                        onClick={() => preview.current?.open(resolution.ref.id)}
                      >
                        <BookOpen size={22} aria-hidden="true" />
                        <span>
                          <strong>
                            {resolution.availability === "available"
                              ? resolution.title
                              : "Record unavailable"}
                          </strong>
                          {resolution.availability === "available" && (
                            <span className="ui-inline flex flex-wrap">
                              {resolution.category && (
                                <RecordCategoryBadge
                                  category={resolution.category}
                                />
                              )}
                              <RecordStatusBadge status={resolution.status} />
                            </span>
                          )}
                        </span>
                        <ChevronRight size={18} aria-hidden="true" />
                      </button>
                      <button
                        className="workspace-icon-button"
                        title="Unlink record"
                        aria-label={`Unlink ${resolution.availability === "available" ? resolution.title : "unavailable record"}`}
                        disabled={busy || selected.archived}
                        onClick={() =>
                          void action({
                            action: "edit",
                            fields: {
                              ...fields(selected),
                              relatedRecords: selected.relatedRecords.filter(
                                (ref) => ref.id !== resolution.ref.id,
                              ),
                            },
                          })
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {!selected.relatedRecords.length && (
                    <p className="muted-text">
                      Link existing library records as supporting evidence.
                      Records remain independently owned in your library.
                    </p>
                  )}
                </section>
                {!!selected.resolvedTags?.length && (
                  <section>
                    <h3>Global tags</h3>
                    <ul className="record-chips">
                      {selected.resolvedTags.map((tag) => (
                        <li key={tag.id}>
                          {tag.name}
                          {tag.status !== "active" ? ` (${tag.status})` : ""}
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <details className="record-technical">
                  <summary>History &amp; ownership</summary>
                  <p>Owner: You · Revision {selected.revision}</p>
                  <p>
                    Created: <LocalTimestamp value={selected.createdAt} />
                  </p>
                  <p>
                    Updated: <LocalTimestamp value={selected.updatedAt} />
                  </p>
                  <p className="muted-text text-sm">
                    Changes retain an immutable server-side revision history. A
                    history browser is not included in this foundation.
                  </p>
                </details>
                <div className="requirements-detail-actions">
                  <button
                    className="button button-secondary"
                    disabled={busy}
                    onClick={() =>
                      confirm(
                        selected.archived
                          ? "Restore requirement?"
                          : "Archive requirement?",
                        "Tasks, record links, and history will be preserved.",
                        selected.archived ? "Restore" : "Archive",
                        () =>
                          void action({
                            action: "archive",
                            archived: !selected.archived,
                          }),
                      )
                    }
                  >
                    {selected.archived
                      ? "Restore requirement"
                      : "Archive requirement"}
                  </button>
                  <button
                    className="button"
                    disabled={busy || selected.archived}
                    onClick={() =>
                      setEditor({
                        kind: "requirement",
                        initial: fields(selected),
                      })
                    }
                  >
                    Edit Requirement
                  </button>
                </div>
                {busy && <p role="status">Saving changes…</p>}
              </aside>
            )
          )}
        </div>
      </div>
      {editor && (
        <RequirementEditor
          initial={editor.initial}
          task={editor.kind === "task"}
          areas={areas}
          initialTags={selected?.resolvedTags}
          onClose={() => setEditor(null)}
          onSave={async (value) => {
            if (editor.kind === "task")
              return mutate({
                action: "task-save",
                ...(editor.taskId ? { taskId: editor.taskId } : {}),
                fields: value,
              });
            // Creation uses a draft independent of the currently selected requirement.
            if (editor.creating) {
              const { id } = await workspaceRequest<{ id: string }>(
                base,
                workspaceMutation(value, "POST"),
              );
              setEditor(null);
              toast.success("Requirement created");
              try {
                const item = await workspaceRequest<Requirement>(
                  `${base}/${id}`,
                );
                setPage((old) => ({
                  ...old,
                  requirements: [
                    ...new Map(
                      [...old.requirements, item].map((row) => [row.id, row]),
                    ).values(),
                  ],
                }));
                setSelected(item);
              } catch {
                setError(
                  "Requirement created. Reload requirements to view it.",
                );
              }
            } else await mutate({ action: "edit", fields: value });
          }}
        />
      )}
      {picker && selected && (
        <RecordModal
          titleId="calendar-record-picker-heading"
          eyebrow="ACADEMIC RECORDS"
          className="calendar-picker-modal requirements-picker-modal"
          closeLabel="Close record picker"
          onRequestClose={() => {
            if (!busy) setPicker(false);
          }}
          onAfterClose={() => origin.current?.focus()}
          message={busy ? "Saving record links…" : error}
        >
          <fieldset className="requirements-picker-controls" disabled={busy}>
            <ReferencePicker
              contextLabel="requirement"
              allowDocuments={false}
              multi={{
                linkedIds: selected.relatedRecords.map((ref) => ref.id),
                onConfirm: (records) => {
                  void action({
                    action: "edit",
                    fields: {
                      ...fields(selected),
                      relatedRecords: [
                        ...selected.relatedRecords,
                        ...records.map((item) => ({
                          type: "academicRecord" as const,
                          id: item.ref.id,
                        })),
                      ],
                    },
                  });
                },
              }}
              onCancel={() => {
                if (!busy) setPicker(false);
              }}
            />
          </fieldset>
        </RecordModal>
      )}
      {confirmation && (
        <RecordModal
          titleId="app-confirmation-title"
          eyebrow="REQUIREMENT"
          closeLabel="Cancel confirmation"
          onRequestClose={confirmation.onCancel}
          onAfterClose={() => origin.current?.focus()}
          message=""
          confirmation={confirmation}
        >
          <span />
        </RecordModal>
      )}
      <Library
        initialPage={{ records: [], nextCursor: null }}
        previewOnly
        previewRef={preview}
        previewRefreshNotice="Record saved. Reopen this requirement to refresh linked record metadata."
      />
    </>
  );
}
