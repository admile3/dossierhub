"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAcademicWorkspaces } from "@/features/workspaces/workspace-context";
import { PanelEmptyState } from "@/components/shared/panel-section";
import { Badge } from "@/components/shared/visual";
import { useLocalToday } from "./use-local-today";
import { taskTargetHref, taskUrgency } from "@/schemas/dashboard";

import { taskDueDate } from "@/schemas/dashboard";
import {
  priorities,
  taskStatuses,
  type RequirementPage,
} from "@/schemas/requirement";

export function loadedOpenTasks(page: RequirementPage) {
  return page.requirements
    .filter((item) => !item.archived)
    .flatMap((requirement) =>
      requirement.tasks
        .filter((task) => task.status !== "complete")
        .map((task) => ({
          ...task,
          requirementId: requirement.id,
          requirementTitle: requirement.title,
        })),
    )
    .sort(
      (a, b) =>
        (a.dueDate || "9999").localeCompare(b.dueDate || "9999") ||
        a.id.localeCompare(b.id),
    )
    .slice(0, 5);
}
export function DashboardTasks() {
  const context = useAcademicWorkspaces();
  return (
    <section
      className="surface-card ui-stack"
      aria-labelledby="dashboard-tasks-title"
    >
      <header className="dashboard-widget-header">
        <h2 id="dashboard-tasks-title">Open Tasks</h2>
        <Link
          href="/library?action=create"
          prefetch={false}
          className="button campus-add"
          aria-label="Add Academic Record"
        >
          + Add record
        </Link>
      </header>
      {context?.loading ? (
        <p role="status">Loading academic workspace…</p>
      ) : context?.error ? (
        <p role="alert">
          Workspace unavailable. Use the workspace switcher to retry.
        </p>
      ) : context?.selected ? (
        <WorkspaceTasks
          key={context.selected.id}
          workspaceId={context.selected.id}
        />
      ) : (
        <PanelEmptyState
          title="Choose an academic workspace"
          description="Select an active workspace to see its tasks."
        />
      )}
      <Link className="campus-all-tasks" href="/requirements">
        Manage Tasks
      </Link>
    </section>
  );
}
function WorkspaceTasks({ workspaceId }: { workspaceId: string }) {
  const today = useLocalToday();
  const [page, setPage] = useState<RequirementPage | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    void fetch(`/api/academic-workspaces/${workspaceId}/requirements`, {
      credentials: "same-origin",
      cache: "no-store",
      signal: abort.signal,
    })
      .then(async (response) => {
        const value = await response.json();
        if (!response.ok) throw Error(value.error ?? "Unable to load tasks.");
        if (!abort.signal.aborted) setPage(value);
      })
      .catch((error) => {
        if (!abort.signal.aborted)
          setError(
            error instanceof Error ? error.message : "Unable to load tasks.",
          );
      });
    return () => abort.abort();
  }, [workspaceId, attempt]);
  const tasks = page ? loadedOpenTasks(page) : [];
  return (
    <>
      {error ? (
        <div role="alert">
          <p>{error}</p>
          <button
            className="button button-secondary"
            onClick={() => {
              setPage(null);
              setError("");
              setAttempt((value) => value + 1);
            }}
          >
            Retry tasks
          </button>
        </div>
      ) : !page ? (
        <p role="status">Loading tasks…</p>
      ) : (
        <>
          {tasks.length ? (
            <ul className="dashboard-task-list">
              {tasks.map((task) => (
                <li key={`${task.requirementId}-${task.id}`}>
                  <Link
                    className="dashboard-task-link"
                    href={taskTargetHref(
                      workspaceId,
                      task.requirementId,
                      task.id,
                    )}
                  >
                    <div className="min-w-0">
                      <strong className="block">{task.title}</strong>
                      <p className="muted-text text-sm">
                        {task.requirementTitle}
                      </p>
                    </div>
                    <div
                      className={`dashboard-task-date ui-tone-${taskUrgency(task.dueDate, today).tone}`}
                    >
                      <span>
                        {task.dueDate
                          ? taskDueDate(task.dueDate)
                          : "No due date"}
                      </span>
                      {task.dueDate && (
                        <small>{taskUrgency(task.dueDate, today).label}</small>
                      )}
                    </div>
                    <div className="dashboard-task-badges">
                      <Badge
                        tone={
                          task.status === "in_progress" ? "info" : "neutral"
                        }
                      >
                        {taskStatuses[task.status]}
                      </Badge>
                      <Badge
                        tone={task.priority === "high" ? "danger" : "neutral"}
                      >
                        {priorities[task.priority]} priority
                      </Badge>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <PanelEmptyState
              title="No open tasks in these loaded requirements"
              description="Open Requirements & Tasks to review the workspace. This does not indicate track completion."
            />
          )}
          <div className="campus-task-foot">
            <p className="muted-text text-sm">
              Up to five tasks from loaded requirements, not a workspace-wide
              task list.
              {page.nextCursor && " More requirements remain unloaded."}
            </p>
          </div>
        </>
      )}
    </>
  );
}
