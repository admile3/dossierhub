import { expect, it } from "vitest";
import { overviewData } from "@/features/requirements/requirements-overview";
import {
  requirementInputSchema,
  type Requirement,
} from "@/schemas/requirement";
function requirement(
  id: string,
  patch: Partial<Requirement> = {},
): Requirement {
  return {
    ...requirementInputSchema.parse({ title: id, area: "Research" }),
    id,
    ownerUid: "owner",
    workspaceId: "workspace",
    schemaVersion: 1,
    revision: 1,
    archived: false,
    tasks: [],
    createdAt: "",
    updatedAt: "",
    ...patch,
  } as Requirement;
}
it("calculates upcoming targets and attention independently of task completion", () => {
  const data = overviewData(
    [
      requirement("late", { targetDate: "2026-10-20" }),
      requirement("today", { targetDate: "2026-10-22" }),
      requirement("later", { targetDate: "2026-11-01", priority: "high" }),
      requirement("fulfilled", {
        status: "fulfilled",
        targetDate: "2026-10-21",
      }),
      requirement("archived", { archived: true, priority: "high" }),
      requirement("overdue task", {
        tasks: [
          {
            id: "task",
            title: "Draft",
            description: "",
            status: "in_progress",
            priority: "normal",
            dueDate: "2026-10-21",
          },
        ],
      }),
      requirement("completed task", {
        tasks: [
          {
            id: "task",
            title: "Draft",
            description: "",
            status: "complete",
            priority: "normal",
            dueDate: "2026-10-21",
          },
        ],
      }),
    ],
    "2026-10-22",
  );
  expect(data.deadlines.map((item) => item.id)).toEqual(["today", "later"]);
  expect(data.attention.map((item) => item.id)).toEqual([
    "late",
    "later",
    "overdue task",
  ]);
  expect(data.areas).toEqual([
    {
      area: "Research",
      total: 6,
      fulfilled: 1,
      tasks: { complete: 1, total: 2, percent: 50 },
    },
  ]);
});
it("handles empty workspaces and sorts equal target dates deterministically", () => {
  expect(overviewData([], "2026-10-22")).toEqual({
    deadlines: [],
    attention: [],
    areas: [],
  });
  expect(
    overviewData(
      [
        requirement("b", { title: "Same", targetDate: "2026-10-22" }),
        requirement("a", { title: "Same", targetDate: "2026-10-22" }),
      ],
      "2026-10-22",
    ).deadlines.map((item) => item.id),
  ).toEqual(["a", "b"]);
});
