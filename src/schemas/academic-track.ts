import { z } from "zod";
import { recordIdSchema, academicRecordInputSchema } from "./record";
import { workspaceIdSchema } from "./academic-workspace";
import { itemReferenceSchema } from "./reference";

/** Initial product limits; raising them requires a document/read-budget review. */
export const TRACK_LIMITS = {
  milestones: 50,
  phases: 50,
  linksPerKind: 20,
  uniqueTargets: 100,
  documentBytes: 512 * 1024,
} as const;
const date = z
  .union([z.literal(""), academicRecordInputSchema.shape.accomplishmentDate])
  .default("");
export const institutionalStatuses = [
  "not_submitted",
  "pending_review",
  "accepted",
  "revisions_requested",
  "rejected",
  "not_applicable",
] as const;
export const trackTypes = [
  "phd_completion",
  "tenure",
  "promotion",
  "certification",
  "custom",
] as const;
export const templateIds = [
  "phd_completion",
  "tenure",
  "academic_promotion",
  "blank",
] as const;
export const trackTemplateSchema = z
  .object({
    id: z.enum(templateIds),
    version: z.union([z.literal(1), z.literal(2)]),
  })
  .strict();
const requirementReference = z
  .object({ workspaceId: workspaceIdSchema, requirementId: recordIdSchema })
  .strict();
const taskReference = requirementReference
  .extend({ taskId: recordIdSchema })
  .strict();
const unique = <T>(values: T[]) =>
  new Set(values.map((value) => JSON.stringify(value))).size === values.length;
export const milestoneFieldsSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(1000).default(""),
    criteria: z.string().trim().max(1000).default(""),
    phaseId: recordIdSchema.nullable().default(null),
    targetDate: date,
    completionStatus: z
      .enum(["not_completed", "completed"])
      .default("not_completed"),
    institutionalStatus: z.enum(institutionalStatuses).default("not_submitted"),
    decisionDate: date,
    reviewingBody: z.string().trim().max(300).default(""),
    decisionNotes: z.string().trim().max(1000).default(""),
    archived: z.boolean().default(false),
    requirements: z
      .array(requirementReference)
      .max(TRACK_LIMITS.linksPerKind)
      .refine(unique)
      .default([]),
    tasks: z
      .array(taskReference)
      .max(TRACK_LIMITS.linksPerKind)
      .refine(unique)
      .default([]),
    relatedRecords: z
      .array(itemReferenceSchema.options[0])
      .max(TRACK_LIMITS.linksPerKind)
      .refine(unique)
      .default([]),
  })
  .strict();
export const milestoneInputSchema = milestoneFieldsSchema.extend({
  id: recordIdSchema,
});
export const trackMetadataSchema = z
  .object({
    name: z.string().trim().min(1).max(150),
    type: z.enum(trackTypes),
    description: z.string().trim().max(5000).default(""),
    status: z.enum(["active", "paused"]).default("active"),
    startDate: date,
    targetDate: date,
  })
  .strict();
export const trackInputSchema = trackMetadataSchema
  .extend({
    phases: z
      .array(
        z
          .object({
            id: recordIdSchema,
            name: z.string().trim().min(1).max(100),
          })
          .strict(),
      )
      .max(TRACK_LIMITS.phases)
      .default([]),
    milestones: z
      .array(milestoneInputSchema)
      .max(TRACK_LIMITS.milestones)
      .default([]),
  })
  .superRefine((value, ctx) => {
    if (
      value.startDate &&
      value.targetDate &&
      value.startDate > value.targetDate
    )
      ctx.addIssue({
        code: "custom",
        message: "Target date must not precede start date.",
        path: ["targetDate"],
      });
    if (
      new Set(value.phases.map((p) => p.id)).size !== value.phases.length ||
      new Set(value.milestones.map((m) => m.id)).size !==
        value.milestones.length
    )
      ctx.addIssue({
        code: "custom",
        message: "Duplicate phase or milestone ID.",
      });
    const phases = new Set(value.phases.map((p) => p.id));
    if (
      value.milestones.some((m) => m.phaseId !== null && !phases.has(m.phaseId))
    )
      ctx.addIssue({
        code: "custom",
        message: "Milestone phase is unavailable.",
      });
    if (
      new Set(
        value.milestones.flatMap((m) => [
          ...m.requirements.map(
            (r) => `requirement:${r.workspaceId}:${r.requirementId}`,
          ),
          ...m.tasks.map(
            (r) => `task:${r.workspaceId}:${r.requirementId}:${r.taskId}`,
          ),
          ...m.relatedRecords.map((r) => `record:${r.id}`),
        ]),
      ).size > TRACK_LIMITS.uniqueTargets
    )
      ctx.addIssue({
        code: "custom",
        message: "Too many distinct linked resources.",
      });
  });
export const trackCreateSchema = z
  .object({
    creationId: recordIdSchema.optional(),
    template: trackTemplateSchema,
    fields: trackMetadataSchema,
  })
  .strict();
const revision = z.number().int().positive();
export const trackChangeSchema = z.discriminatedUnion("action", [
  z
    .object({ action: z.literal("edit"), revision, fields: trackInputSchema })
    .strict(),
  z
    .object({ action: z.literal("archive"), revision, archived: z.boolean() })
    .strict(),
  z
    .object({
      action: z.literal("milestone-save"),
      revision,
      milestoneId: recordIdSchema.optional(),
      fields: milestoneFieldsSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("milestone-remove"),
      revision,
      milestoneId: recordIdSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("milestone-reorder"),
      revision,
      milestoneIds: z
        .array(recordIdSchema)
        .max(TRACK_LIMITS.milestones)
        .refine(unique),
    })
    .strict(),
]);
export const primaryTrackSchema = z.union([
  z
    .object({ workspaceId: workspaceIdSchema, trackId: recordIdSchema })
    .strict(),
  z.object({ workspaceId: z.null(), trackId: z.null() }).strict(),
]);
export const trackListSchema = z
  .object({
    archived: z.enum(["all", "active", "archived"]).default("active"),
    cursor: recordIdSchema.optional(),
  })
  .strict();
export type TrackInput = z.infer<typeof trackInputSchema>;
export type MilestoneInput = z.infer<typeof milestoneInputSchema>;
export type TrackTemplateIdentity = z.infer<typeof trackTemplateSchema>;
export type TrackMilestone = MilestoneInput & {
  completionProvenance: "user_reported";
  institutionalProvenance: "user_reported";
  completionReportedAt: string | null;
  institutionalReportedAt: string | null;
  createdAt: string;
  updatedAt: string;
};
export type AcademicTrack = Omit<TrackInput, "milestones"> & {
  id: string;
  ownerUid: string;
  workspaceId: string;
  schemaVersion: 1;
  template: TrackTemplateIdentity;
  archived: boolean;
  revision: number;
  milestones: TrackMilestone[];
  createdAt: string;
  updatedAt: string;
};
/** Self-reported work only. Neither linked resources nor institutional decisions earn credit. */
export function trackProgress(
  milestones: readonly Pick<
    MilestoneInput,
    "completionStatus" | "institutionalStatus" | "archived"
  >[],
  archived = false,
) {
  const active = milestones.filter((m) => !m.archived);
  const complete = active.filter(
    (m) => m.completionStatus === "completed",
  ).length;
  const institutional = Object.fromEntries(
    institutionalStatuses.map((status) => [
      status,
      active.filter((m) => m.institutionalStatus === status).length,
    ]),
  ) as Record<(typeof institutionalStatuses)[number], number>;
  return {
    provenance: "user_reported" as const,
    complete,
    total: active.length,
    percent: active.length
      ? Math.round((100 * complete) / active.length)
      : null,
    archived,
    eligible: !archived,
    institutional,
  };
}
