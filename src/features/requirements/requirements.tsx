"use client";
import Link from "next/link";
import { useTaskNavigation } from "./task-navigation";
import { taskTargetFromURL } from "@/schemas/dashboard";
import type { DraftGuard } from "@/components/shared/use-panel-draft";
import { PageHeader, PageBreadcrumbs } from "@/components/shared/page-header";
import { LinkedRecordRow } from "@/features/references/linked-record-row";
import { TaskRow } from "@/components/shared/task-row";
import { ActionMore } from "@/components/shared/action-more";
import { RequirementsOverview } from "./requirements-overview";
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Plus } from "lucide-react";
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
import { LocalTimestamp, readableDate } from "@/features/library/record-detail";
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
import {
  WorkspaceFrame,
  WorkingPanel,
} from "@/components/shared/workspace-frame";
import {
  Badge,
  DirectoryToolbar,
  ExpandableGroup,
  ProgressIndicator,
  SearchField,
  SelectableRow,
  Tabs,
} from "@/components/shared/visual";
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
    <Badge
      tone={
        archived
          ? "neutral"
          : value === "fulfilled"
            ? "success"
            : value === "in_progress"
              ? "info"
              : "neutral"
      }
    >
      {archived ? "Archived" : requirementStatuses[value]}
    </Badge>
  );
}
function Progress({ tasks }: { tasks: RequirementTask[] }) {
  return (
    <ProgressIndicator
      value={taskProgress(tasks).percent}
      label="Task completion"
      tone="success"
    />
  );
}
function countLabel(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function RequirementsHeader({ action }: { action?: ReactNode } = {}) {
  const context = useAcademicWorkspaces();
  return (
    <PageHeader
      title="Requirements & Tasks"
      eyebrow="Academic progress"
      breadcrumbs={
        <PageBreadcrumbs
          items={[
            { label: "Home", href: "/dashboard" },
            {
              label: "Requirements & Tasks",
              ...(context?.selected ? { href: "/requirements" } : {}),
            },
            ...(context?.selected ? [{ label: context.selected.name }] : []),
          ]}
        />
      }
    >
      <div className="header-actions">
        <WorkspaceSwitcher />
        {action}
      </div>
    </PageHeader>
  );
}
export function Requirements() {
  const context = useAcademicWorkspaces();
  const navigation = useTaskNavigation();
  let target: ReturnType<typeof taskTargetFromURL> = null,
    targetError = "";
  try {
    target = taskTargetFromURL(navigation.url || "/requirements");
  } catch {
    targetError = "Invalid task link.";
  }

  const workspaceId = context?.selected?.id;
  // Remount workspace-local state on every selection change; no previous data flashes.
  return (
    <div className="ui-stack requirements-module">
      {(!workspaceId ||
        context?.loading ||
        context?.busy ||
        context?.error) && <RequirementsHeader />}
      {!navigation.url ? (
        <p role="status">Loading task navigation…</p>
      ) : targetError ? (
        <p role="alert">{targetError}</p>
      ) : target &&
        target.workspace !== context?.selected?.id &&
        !context?.loading &&
        !context?.busy ? (
        <section className="surface-card ui-stack">
          <h2>Switch workspace to open this task</h2>
          <p>
            Confirm the workspace change before opening the linked requirement
            and task.
          </p>
          <button
            className="button"
            onClick={() =>
              void context?.select(target!.workspace).catch(() => {})
            }
          >
            Switch workspace
          </button>
          {context?.error && <p role="alert">{context.error}</p>}
        </section>
      ) : context?.loading || context?.busy ? (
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
          taskTarget={
            target?.task
              ? { requirement: target.requirement, task: target.task }
              : undefined
          }
          onTargetClose={navigation.clearTarget}
          onNavigationGuard={navigation.setGuard}
          externalHistory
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
  taskTarget,
  onTargetClose,
  onNavigationGuard,
  externalHistory = false,
}: {
  workspaceId: string;
  workspaceType: "tenure" | "phd_defense";
  taskTarget?: { requirement: string; task: string };
  onTargetClose?: () => void;
  onNavigationGuard?: (guard: DraftGuard | null) => void;
  externalHistory?: boolean;
}) {
  const [page, setPage] = useState<RequirementPage>({
    requirements: [],
    nextCursor: null,
  });
  const [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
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
  const editorGuard = useRef<DraftGuard | null>(null);
  const [editorVersion, setEditorVersion] = useState(0);
  const [picker, setPicker] = useState(false),
    [confirmation, setConfirmation] = useState<Confirmation>();
  const sequence = useRef(0),
    operation = useRef(false),
    mounted = useRef(true),
    origin = useRef<HTMLElement | null>(null);
  const preview = useRef<RecordPreviewHandle>(null);
  const [returningTask, setReturningTask] = useState(false);
  const taskReturn = useRef<{ id?: string; scroll: number } | null>(null);
  const panelOrigin = useRef<HTMLElement | null>(null),
    addButton = useRef<HTMLButtonElement>(null),
    restorePanelFocus = useRef(false);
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
  function showEditor(next: NonNullable<typeof editor>) {
    const proceed = () => {
      restorePanelFocus.current = false;
      setReturningTask(next.kind === "task");
      if (next.kind === "task")
        taskReturn.current = {
          id: next.taskId,
          scroll:
            (
              document.activeElement?.closest(
                ".working-panel-body",
              ) as HTMLElement | null
            )?.scrollTop ?? 0,
        };
      else taskReturn.current = null;
      setEditor(next);
      setEditorVersion((old) => old + 1);
    };
    if (editorGuard.current) editorGuard.current(proceed);
    else proceed();
  }
  useEffect(() => {
    if (editor || busy || !selected || !taskReturn.current) return;
    const target = taskReturn.current;
    taskReturn.current = null;
    const title = target.id
      ? document
          .getElementById(`task-${target.id}`)
          ?.querySelector<HTMLButtonElement>(".shared-task-title")
      : document.getElementById("requirement-add-task");
    const body = title?.closest(".working-panel-body");
    if (body) body.scrollTop = target.scroll;
    title?.focus({ preventScroll: true });
  }, [editor, selected, busy]);
  function open(id: string) {
    const proceed = () => {
      setEditor(null);
      void readOpen(id);
    };
    if (editorGuard.current) editorGuard.current(proceed);
    else proceed();
  }
  async function readOpen(id: string) {
    if (operation.current) return;
    taskReturn.current = null;
    setReturningTask(false);
    const current = ++sequence.current;
    panelOrigin.current = document.activeElement as HTMLElement;
    restorePanelFocus.current = false;
    setSelected(null);
    setDetailLoading(true);
    setError("");
    try {
      const item = await workspaceRequest<Requirement>(`${base}/${id}`);
      if (mounted.current && current === sequence.current) {
        setSelected(item);
        return item;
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
  async function mutate(change: Record<string, unknown>, target = selected) {
    if (!target || operation.current)
      throw Error("Please wait for the current operation.");
    operation.current = true;
    setBusy(true);
    setError("");
    try {
      await workspaceRequest(
        `${base}/${target.id}`,
        workspaceMutation({ ...change, revision: target.revision }),
      );
      // A committed write followed by a failed read must not be reported as an unsaved write.
      setEditor(null);
      setPicker(false);
      try {
        const item = await workspaceRequest<Requirement>(
          `${base}/${target.id}`,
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
  async function action(change: Record<string, unknown>, target?: Requirement) {
    try {
      await mutate(change, target);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Unable to update requirement.",
      );
    }
  }
  function directoryTask(
    requirementId: string,
    taskId: string,
    intent: "edit" | "toggle" | "delete",
  ) {
    const proceed = async () => {
      if (operation.current) return;
      setEditor(null);
      const target =
        selected?.id === requirementId
          ? selected
          : await readOpen(requirementId);
      const task = target?.tasks.find((item) => item.id === taskId);
      if (!target || !task || (target.archived && intent !== "edit")) return;
      const input: TaskInput = {
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        dueDate: task.dueDate,
      };
      if (intent === "edit") {
        taskReturn.current = { id: task.id, scroll: 0 };
        restorePanelFocus.current = false;
        setReturningTask(true);
        setEditor({ kind: "task", taskId: task.id, initial: input });
        setEditorVersion((old) => old + 1);
      } else if (intent === "toggle") {
        await action(
          {
            action: "task-save",
            taskId: task.id,
            fields: {
              ...input,
              status: task.status === "complete" ? "not_started" : "complete",
            },
          },
          target,
        );
      } else
        confirm(
          "Delete task?",
          `Remove '${task.title}'? Its previous revisions remain in requirement history.`,
          "Delete Task",
          () => void action({ action: "task-delete", taskId: task.id }, target),
        );
    };
    if (editorGuard.current) editorGuard.current(() => void proceed());
    else void proceed();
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
  useEffect(() => {
    onNavigationGuard?.((proceed) => {
      if (operation.current) return;
      if (editorGuard.current) editorGuard.current(proceed);
      else proceed();
    });
    return () => onNavigationGuard?.(null);
  });
  const linkedTaskOp = useRef<
    | ((
        target: { requirement: string; task: string } | undefined,
        isCancelled: () => boolean,
      ) => Promise<void>)
    | null
  >(null);
  const hadLinkedTarget = useRef(false);
  useLayoutEffect(() => {
    linkedTaskOp.current = async (target, isCancelled) => {
      if (!target) {
        if (hadLinkedTarget.current) {
          setEditor(null);
          hadLinkedTarget.current = false;
        }
        return;
      }
      hadLinkedTarget.current = true;
      setEditor(null);
      const item = await readOpen(target.requirement);
      if (isCancelled() || !item) return;
      const task = item.tasks.find((value) => value.id === target.task);
      if (!task) {
        setError("The linked task is unavailable or has been deleted.");
        return;
      }
      taskReturn.current = { id: task.id, scroll: 0 };
      setReturningTask(true);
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
      });
      setEditorVersion((value) => value + 1);
    };
  });
  useEffect(() => {
    let cancelled = false;
    const target = taskTarget?.task
      ? { requirement: taskTarget.requirement, task: taskTarget.task }
      : undefined;
    void linkedTaskOp.current?.(target, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [taskTarget?.requirement, taskTarget?.task]);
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
  const filterCount = [
    status !== "all",
    priority !== "all",
    area !== "all",
    archive !== "active",
  ].filter(Boolean).length;
  const agenda =
    tab === "Tasks"
      ? visible
          .flatMap((item) => item.tasks.map((task) => ({ item, task })))
          .sort(
            (a, b) =>
              Number(a.task.status === "complete") -
                Number(b.task.status === "complete") ||
              (a.task.dueDate || "9999-99-99").localeCompare(
                b.task.dueDate || "9999-99-99",
              ),
          )
      : [];
  const closeDetail = () => {
    if (operation.current) return;
    restorePanelFocus.current = true;
    taskReturn.current = null;
    ++sequence.current;
    setSelected(null);
    setDetailLoading(false);
  };
  const incomplete = loading || !!page.nextCursor || !!error;
  const restoreOrigin = () => {
    if (restorePanelFocus.current) {
      if (panelOrigin.current?.isConnected) panelOrigin.current.focus();
      else addButton.current?.focus();
    }
  };
  const panel: ReactNode = detailLoading ? (
    <WorkingPanel
      key="requirement-loading"
      title="Loading requirement…"
      eyebrow="REQUIREMENT"
      onClose={closeDetail}
      onAfterClose={restoreOrigin}
    >
      <p role="status">Loading requirement details…</p>
    </WorkingPanel>
  ) : selected ? (
    <WorkingPanel
      key={selected.id}
      autoFocus={!returningTask}
      title={selected.title}
      eyebrow="REQUIREMENT"
      closeDisabled={busy}
      onClose={closeDetail}
      onAfterClose={restoreOrigin}
      footer={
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
            {selected.archived ? "Restore requirement" : "Archive requirement"}
          </button>
          <button
            className="button"
            disabled={busy || selected.archived}
            onClick={() =>
              showEditor({
                kind: "requirement",
                initial: fields(selected),
              })
            }
          >
            Edit Requirement
          </button>
        </div>
      }
    >
      <div className="requirement-panel-content">
        {error && (
          <div role="alert" className="auth-error">
            {error}
            <button
              className="button button-secondary"
              disabled={loading || busy}
              onClick={() => {
                closeDetail();
                onTargetClose?.();
                void loadMore(true);
              }}
            >
              Reload requirements
            </button>
          </div>
        )}
        <div className="ui-inline flex flex-wrap">
          <Status value={selected.status} archived={selected.archived} />
          <Badge>{selected.area}</Badge>
          <Badge tone={selected.priority === "high" ? "danger" : "neutral"}>
            {priorities[selected.priority]} priority
          </Badge>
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
            {taskProgress(selected.tasks).complete} of {selected.tasks.length}{" "}
            tasks complete. Fulfillment is assessed separately.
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
              id="requirement-add-task"
              className="button button-secondary"
              disabled={
                busy || selected.archived || selected.tasks.length >= 100
              }
              onClick={() => showEditor({ kind: "task", initial: newTask })}
            >
              Add Task
            </button>
          </div>
          <ul className="requirements-task-list">
            {selected.tasks.map((task) => (
              <li key={task.id}>
                <TaskRow
                  title={task.title}
                  id={`task-${task.id}`}
                  priority={
                    <Badge
                      tone={task.priority === "high" ? "danger" : "neutral"}
                    >
                      <span
                        className={
                          task.priority === "low" ? "muted-text" : undefined
                        }
                      >
                        {priorities[task.priority]} priority
                      </span>
                    </Badge>
                  }
                  onOpen={() =>
                    showEditor({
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
                  metadata={
                    task.dueDate
                      ? `Due ${readableDate(task.dueDate)}`
                      : undefined
                  }
                  complete={task.status === "complete"}
                  disabled={busy}
                  completionDisabled={selected.archived}
                  onToggle={() =>
                    void action({
                      action: "task-save",
                      taskId: task.id,
                      fields: {
                        ...taskInputSchema.parse({
                          title: task.title,
                          description: task.description,
                          priority: task.priority,
                          dueDate: task.dueDate,
                          status: task.status,
                        }),
                        status:
                          task.status === "complete"
                            ? "not_started"
                            : "complete",
                      },
                    })
                  }
                  status={
                    <Badge
                      tone={
                        task.status === "complete"
                          ? "success"
                          : task.status === "in_progress"
                            ? "info"
                            : "neutral"
                      }
                    >
                      {taskStatuses[task.status]}
                    </Badge>
                  }
                  actions={
                    <ActionMore title={task.title}>
                      <button
                        className="button button-secondary"
                        disabled={busy || selected.archived}
                        onClick={() =>
                          showEditor({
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
                    </ActionMore>
                  }
                />
              </li>
            ))}
          </ul>
          {!selected.tasks.length && (
            <p className="muted-text">
              No tasks yet. Add the work needed to achieve this requirement.
            </p>
          )}
        </section>
        <section className="ui-stack">
          <div className="requirements-section-heading">
            <h3>Linked academic records ({selected.relatedRecords.length})</h3>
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
            <LinkedRecordRow
              key={resolution.ref.id}
              resolution={resolution}
              disabled={busy}
              removeDisabled={selected.archived}
              onOpen={() => preview.current?.open(resolution.ref.id)}
              onRemove={() =>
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
            />
          ))}
          {!selected.relatedRecords.length && (
            <p className="muted-text">
              Link existing library records as supporting evidence. Records
              remain independently owned in your library.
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
            Changes retain an immutable server-side revision history. A history
            browser is not included in this foundation.
          </p>
        </details>
        {busy && <p role="status">Saving changes…</p>}
      </div>
    </WorkingPanel>
  ) : undefined;
  const editorPanel = editor ? (
    <RequirementEditor
      key={editorVersion}
      initial={editor.initial}
      creating={editor.creating}
      initialRecords={selected?.resolvedRecords}
      onOpenRecord={(id) => preview.current?.open(id)}
      onGuard={(guard) => {
        editorGuard.current = guard;
      }}
      task={editor.kind === "task"}
      readOnly={editor.kind === "task" && selected?.archived}
      areas={areas}
      initialTags={selected?.resolvedTags}
      externalHistory={externalHistory}
      onClose={() => {
        setEditor(null);
        onTargetClose?.();
      }}
      onDismiss={
        editor.kind === "task"
          ? () => {
              setEditor(null);
              closeDetail();
            }
          : undefined
      }
      onAfterClose={editor.kind === "task" ? restoreOrigin : undefined}
      onSave={async (value, initialTasks, creationId) => {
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
            workspaceMutation({ ...value, initialTasks, creationId }, "POST"),
          );
          setEditor(null);
          toast.success("Requirement created");
          try {
            const item = await workspaceRequest<Requirement>(`${base}/${id}`);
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
            setSelected(null);
            setError("Requirement created. Reload requirements to view it.");
          }
        } else await mutate({ action: "edit", fields: value });
      }}
    />
  ) : undefined;
  return (
    <>
      <div className="requirements-workspace">
        <WorkspaceFrame panel={editorPanel ?? panel} resizable>
          <div className="requirements-main">
            <RequirementsHeader
              action={
                <button
                  className="button"
                  ref={addButton}
                  disabled={busy || detailLoading}
                  onClick={() =>
                    showEditor({
                      kind: "requirement",
                      initial: newRequirement(suggested[0]),
                      creating: true,
                    })
                  }
                >
                  <Plus size={18} aria-hidden="true" /> Add Requirement
                </button>
              }
            />
            <Tabs
              label="Requirements views"
              options={["Overview", "Requirements", "Tasks"]}
              value={tab}
              onChange={setTab}
              panelId="requirements-view"
            />
            {tab === "Overview" && !loading && !error && (
              <dl className="plan-totals">
                <div>
                  <dt>Requirements fulfilled</dt>
                  <dd>
                    {fulfilled} <small>of {active.length}</small>
                  </dd>
                </div>
                <div>
                  <dt>Tasks complete</dt>
                  <dd>
                    {progress.complete} <small>of {progress.total}</small>
                  </dd>
                </div>
                <div>
                  <dt>Open targets</dt>
                  <dd>
                    {
                      active.filter(
                        (item) =>
                          item.targetDate && item.status !== "fulfilled",
                      ).length
                    }
                  </dd>
                </div>
                <div>
                  <dt>Record links</dt>
                  <dd>
                    {active.reduce(
                      (n, item) => n + item.relatedRecords.length,
                      0,
                    )}
                  </dd>
                </div>
              </dl>
            )}
            {incomplete && (
              <p className="muted-text text-sm" role="status">
                {loading
                  ? "Loading requirements…"
                  : "Summaries and filters cover loaded requirements only. Load remaining requirements for a complete workspace view."}
              </p>
            )}
            {error && !panel && (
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
              aria-label={`${tab} requirements view`}
              className="ui-stack"
            >
              {tab === "Overview" ? (
                !loading &&
                !error && (
                  <RequirementsOverview
                    requirements={active}
                    selectedId={selected?.id}
                    disabled={busy || loading}
                    onSelect={(id) => void open(id)}
                  />
                )
              ) : (
                <>
                  <DirectoryToolbar
                    label="Requirement search and filters"
                    search={
                      <div className="plan-search">
                        <SearchField
                          label="Search requirements and tasks"
                          value={search}
                          onChange={setSearch}
                          placeholder="Search requirements and tasks…"
                        />
                        <button
                          type="button"
                          className="button button-secondary"
                          aria-expanded={filtersOpen}
                          onClick={() => setFiltersOpen((open) => !open)}
                        >
                          Filters{filterCount ? ` (${filterCount})` : ""}
                        </button>
                      </div>
                    }
                    filters={
                      <>
                        {" "}
                        <label className="form-field">
                          <span>Status</span>
                          <select
                            value={status}
                            onChange={(event) => setStatus(event.target.value)}
                          >
                            <option value="all">All statuses</option>
                            {Object.entries(requirementStatuses).map(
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
                            value={priority}
                            onChange={(event) =>
                              setPriority(event.target.value)
                            }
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
                          <span>Area</span>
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
                      </>
                    }
                  />

                  <section
                    aria-label="Workspace requirements"
                    className="ui-stack"
                  >
                    {tab === "Tasks" ? (
                      <div className="plan-agenda">
                        {agenda.map(({ item, task }, index) => {
                          const complete = task.status === "complete";
                          const first =
                            !index ||
                            complete !==
                              (agenda[index - 1].task.status === "complete");
                          return (
                            <Fragment key={`${item.id}-${task.id}`}>
                              {first && (
                                <h2>
                                  {complete ? "Completed tasks" : "Open tasks"}
                                </h2>
                              )}
                              <TaskRow
                                title={task.title}
                                priority={
                                  <Badge
                                    tone={
                                      task.priority === "high"
                                        ? "danger"
                                        : "neutral"
                                    }
                                  >
                                    <span
                                      className={
                                        task.priority === "low"
                                          ? "muted-text"
                                          : undefined
                                      }
                                    >
                                      {priorities[task.priority]} priority
                                    </span>
                                  </Badge>
                                }
                                metadata={`${item.title}${task.dueDate ? ` · Due ${readableDate(task.dueDate)}` : ""}`}
                                complete={task.status === "complete"}
                                disabled={busy}
                                onOpen={() =>
                                  directoryTask(item.id, task.id, "edit")
                                }
                                onToggle={
                                  item.archived
                                    ? undefined
                                    : () =>
                                        directoryTask(
                                          item.id,
                                          task.id,
                                          "toggle",
                                        )
                                }
                                actions={
                                  !item.archived && (
                                    <ActionMore title={task.title}>
                                      <button
                                        className="button button-secondary"
                                        disabled={busy}
                                        onClick={() =>
                                          directoryTask(
                                            item.id,
                                            task.id,
                                            "edit",
                                          )
                                        }
                                      >
                                        Edit task
                                      </button>
                                      <button
                                        className="button button-secondary"
                                        disabled={busy}
                                        onClick={() =>
                                          directoryTask(
                                            item.id,
                                            task.id,
                                            "delete",
                                          )
                                        }
                                      >
                                        Delete
                                      </button>
                                    </ActionMore>
                                  )
                                }
                                status={
                                  <Badge
                                    tone={
                                      task.status === "complete"
                                        ? "success"
                                        : task.status === "in_progress"
                                          ? "info"
                                          : "neutral"
                                    }
                                  >
                                    {taskStatuses[task.status]}
                                  </Badge>
                                }
                              />
                            </Fragment>
                          );
                        })}
                        {!agenda.length && (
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
                          .filter((name) =>
                            visible.some((item) => item.area === name),
                          )
                          .map((name) => {
                            const items = visible.filter(
                              (item) => item.area === name,
                            );
                            return (
                              <ExpandableGroup
                                key={name}
                                title={name}

                                description={`${countLabel(items.length, "requirement")} · ${countLabel(
                                  items.reduce(
                                    (sum, item) => sum + item.tasks.length,
                                    0,
                                  ),
                                  "task",
                                )} · ${items.filter((item) => item.status === "fulfilled").length} fulfilled`}
                                summaryContent={
                                  <Progress
                                    tasks={items.flatMap((item) => item.tasks)}
                                  />
                                }
                              >
                                <ul>
                                  {items.map((item) => (
                                    <li key={item.id}>
                                      <SelectableRow
                                        title={item.title}
                                        description={`${item.targetDate ? "Target " + readableDate(item.targetDate) + " · " : ""}${countLabel(item.tasks.length, "task")} · ${countLabel(item.relatedRecords.length, "linked record")} · ${priorities[item.priority]} priority`}
                                        selected={selected?.id === item.id}
                                        disabled={busy}
                                        onSelect={() => void open(item.id)}
                                      >
                                        <Progress tasks={item.tasks} />
                                        <Status
                                          value={item.status}
                                          archived={item.archived}
                                        />
                                      </SelectableRow>
                                    </li>
                                  ))}
                                </ul>
                              </ExpandableGroup>
                            );
                          })}
                      </>
                    )}
                  </section>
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
            </div>
          </div>
        </WorkspaceFrame>
      </div>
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
