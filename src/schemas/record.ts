import { z } from "zod";
export const academicTrackSchema = z.enum(["graduate", "faculty"]);
export const recordTypeSchema = z.enum(["publication", "presentation", "teaching", "service", "award", "research", "other"]);
export const recordDraftSchema = z.object({ title: z.string().trim().min(1).max(300), type: recordTypeSchema, description: z.string().max(10000).optional(), tags: z.array(z.string().trim().min(1).max(64)).max(30).default([]) });
export type RecordDraft = z.infer<typeof recordDraftSchema>;
