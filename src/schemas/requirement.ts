import { z } from "zod";
import { recordIdSchema, academicRecordInputSchema } from "./record";
import { itemReferenceSchema, type ReferenceResolution } from "./reference";
import { tagIdSchema, type TagLabel } from "./tag";

export const requirementStatuses = {
  not_started: "Not started",
  in_progress: "In progress",
  fulfilled: "Fulfilled",
} as const;
export const taskStatuses = {
  not_started: "Not started",
  in_progress: "In progress",
  complete: "Complete",
} as const;
export const priorities = {
  low: "Low",
  normal: "Normal",
  high: "High",
} as const;
const title = z.string().trim().min(1, "Enter a title.").max(300);
const description = z.string().trim().max(10000).default("");
const date = z
  .union([z.literal(""), academicRecordInputSchema.shape.accomplishmentDate])
  .default("");
export const taskInputSchema = z
  .object({
    title,
    description: z.string().trim().max(1000).default(""),
    status: z
      .enum(["not_started", "in_progress", "complete"])
      .default("not_started"),
    priority: z.enum(["low", "normal", "high"]).default("normal"),
    dueDate: date,
  })
  .strict();
export const taskSchema = taskInputSchema.extend({ id: recordIdSchema });
export const requirementInputSchema = z
  .object({
    title,
    description,
    area: z.string().trim().min(1, "Enter an academic area.").max(100),
    status: z
      .enum(["not_started", "in_progress", "fulfilled"])
      .default("not_started"),
    priority: z.enum(["low", "normal", "high"]).default("normal"),
    targetDate: date,
    tags: z
      .array(tagIdSchema)
      .max(30)
      .refine((ids) => new Set(ids).size === ids.length)
      .default([]),
    relatedRecords: z
      .array(itemReferenceSchema.options[0])
      .max(20)
      .refine((refs) => new Set(refs.map((ref) => ref.id)).size === refs.length)
      .default([]),
  })
  .strict();
export const requirementChangeSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("edit"),
      revision: z.number().int().positive(),
      fields: requirementInputSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("archive"),
      revision: z.number().int().positive(),
      archived: z.boolean(),
    })
    .strict(),
  z
    .object({
      action: z.literal("task-save"),
      revision: z.number().int().positive(),
      taskId: recordIdSchema.optional(),
      fields: taskInputSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("task-delete"),
      revision: z.number().int().positive(),
      taskId: recordIdSchema,
    })
    .strict(),
]);
export type RequirementInput = z.infer<typeof requirementInputSchema>;
export type RequirementTask = z.infer<typeof taskSchema>;
export type TaskInput = z.infer<typeof taskInputSchema>;
export type Requirement = RequirementInput & {
  id: string;
  workspaceId: string;
  ownerUid: string;
  schemaVersion: 1;
  archived: boolean;
  revision: number;
  tasks: RequirementTask[];
  createdAt: string;
  updatedAt: string;
  resolvedTags?: TagLabel[];
  resolvedRecords?: ReferenceResolution[];
};
export type RequirementPage = {
  requirements: Requirement[];
  nextCursor: string | null;
};
/** Task execution measures effort; fulfillment is an independent, explicit decision. */
export function taskProgress(tasks: Pick<RequirementTask, "status">[]) {
  const complete = tasks.filter((task) => task.status === "complete").length;
  return {
    complete,
    total: tasks.length,
    percent: tasks.length ? Math.round((complete / tasks.length) * 100) : 0,
  };
}
