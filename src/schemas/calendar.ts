import { z } from "zod";
import { recordCategorySchema, type AcademicRecord } from "./record";
import type { ItemReference } from "./reference";

export const calendarMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .refine((value) => !value.startsWith("0000"));
export const calendarDateTypes = {
  accomplishmentDate: "Record accomplishment",
  startDate: "Record start",
  endDate: "Record end",
} as const;
export const calendarQuerySchema = z
  .object({
    month: calendarMonthSchema,
    category: recordCategorySchema.optional(),
    status: z.enum(["active", "archived", "all"]).default("all"),
    dateType: z
      .enum(["all", "accomplishmentDate", "startDate", "endDate"])
      .default("all"),
    cursor: z.string().min(1).max(4096).optional(),
  })
  .strict();
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;
/** Read-only source projection. Future sources add real variants, not stored event copies. */
export type CalendarEntry = {
  id: string;
  source: "recordLibrary";
  sourceId: string;
  dateField: keyof typeof calendarDateTypes;
  date: string;
  title: string;
  category: AcademicRecord["category"];
  status: AcademicRecord["status"];
  reference: Extract<ItemReference, { type: "academicRecord" }>;
  href: string;
};
export type CalendarPage = {
  entries: CalendarEntry[];
  nextCursor: string | null;
  scanned: number;
};
