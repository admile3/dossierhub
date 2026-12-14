import { z } from "zod";
import { tagIdSchema, type TagLabel } from "./tag";
export const academicTrackSchema = z.enum(["graduate", "faculty"]);
export const recordTypeSchema = z.enum([
  "publication",
  "presentation",
  "teaching",
  "service",
  "award",
  "research",
  "other",
]);
export const recordDraftSchema = z.object({
  title: z.string().trim().min(1).max(300),
  type: recordTypeSchema,
  description: z.string().max(10000).optional(),
  tags: z.array(z.string().trim().min(1).max(64)).max(30).default([]),
});
export type RecordDraft = z.infer<typeof recordDraftSchema>;

export const recordCategories = {
  publication: "Publications",
  presentation: "Presentations",
  research: "Research",
  teaching: "Teaching",
  service: "Service",
  award: "Awards and Honors",
  professional_development: "Professional Development",
  other: "Other",
} as const;
export const recordCategorySchema = z.enum(
  Object.keys(recordCategories) as [
    keyof typeof recordCategories,
    ...(keyof typeof recordCategories)[],
  ],
);
export const recordIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9]{20}$/, "Invalid record ID.");
export const recordStatusSchema = z.enum(["active", "archived"]);
const calendarDate = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
    return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}, "Use a valid calendar date (YYYY-MM-DD).");
const optionalDate = z.union([z.literal(""), calendarDate]).default("");
export const academicRecordInputSchema = z
  .object({
    category: recordCategorySchema,
    title: z.string().trim().min(1, "Enter a title.").max(300),
    description: z.string().trim().max(10000).default(""),
    accomplishmentDate: calendarDate,
    startDate: optionalDate,
    endDate: optionalDate,
    organization: z.string().trim().max(300).default(""),
    collaborators: z
      .array(z.string().trim().min(1).max(200))
      .max(50)
      .default([]),
    externalUrl: z
      .string()
      .trim()
      .max(2048)
      .refine((value) => {
        if (!value) return true;
        try {
          const url = new URL(value);
          return (
            ["https:", "http:"].includes(url.protocol) &&
            !url.username &&
            !url.password
          );
        } catch {
          return false;
        }
      }, "Use an HTTP or HTTPS URL without embedded credentials.")
      .default(""),
    tags: z
      .array(tagIdSchema)
      .max(30)
      .refine(
        (ids) => new Set(ids).size === ids.length,
        "Choose each tag only once.",
      )
      .default([]),
  })
  .strict()
  .refine(
    (value) =>
      !value.startDate || !value.endDate || value.endDate >= value.startDate,
    { message: "End date must be on or after start date.", path: ["endDate"] },
  );
export type AcademicRecordInput = z.infer<typeof academicRecordInputSchema>;
export type AcademicRecord = AcademicRecordInput & {
  id: string;
  ownerUid: string;
  workspaceIds?: string[];
  workspaceAssociationRevision?: number;
  schemaVersion: 1;
  resolvedTags?: TagLabel[];
  legacyTags?: string[];
  status: z.infer<typeof recordStatusSchema>;
  createdAt: string;
  updatedAt: string;
};
export const recordStatusInputSchema = z
  .object({ status: recordStatusSchema })
  .strict();
export const recordListSchema = z
  .object({
    status: recordStatusSchema.default("active"),
    cursor: z.string().min(1).max(2048).optional(),
    category: recordCategorySchema.optional(),
    tag: tagIdSchema.optional(),
    sort: z.enum(["date-desc", "date-asc", "title"]).default("date-desc"),
    keyword: z.string().trim().max(300).default(""),
  })
  .strict();
export type RecordListQuery = z.infer<typeof recordListSchema>;
export type LibrarySort = RecordListQuery["sort"];
export const RECORD_PAGE_SIZE = 25;
export const RECORD_SEARCH_SCAN_SIZE = 200;
export type RecordPage = {
  records: AcademicRecord[];
  nextCursor: string | null;
  scanned?: number;
  /** Read-only current-page metadata, never persisted on academic records. */
  evidencePresence?: Record<string, boolean | null>;
};
