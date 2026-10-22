import { z } from "zod";
import { recordIdSchema, type AcademicRecord } from "./record";
import { attachmentIdSchema, type Attachment } from "./attachment";

export const itemReferenceSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("academicRecord"), id: recordIdSchema }).strict(),
  z
    .object({
      type: z.literal("supportingDocument"),
      recordId: recordIdSchema,
      id: attachmentIdSchema,
    })
    .strict(),
]);
export type ItemReference = z.infer<typeof itemReferenceSchema>;
export type AvailableReference = {
  availability: "available";
  ref: ItemReference;
  type: ItemReference["type"];
  title: string;
  status: "active" | "archived";
  /** Authorized record metadata, absent for documents or unavailable records. */
  category?: AcademicRecord["category"];
  href: string;
};
export type ReferenceResolution =
  | AvailableReference
  | {
      availability: "unavailable";
      ref: ItemReference;
      type: ItemReference["type"];
      title: string;
      status: "unavailable";
      href: null;
    };
/** Authorized page DTO; never persisted as a relationship or submission snapshot. */
export type LibraryReferenceTarget = {
  resolution: ReferenceResolution;
  record: AcademicRecord | null;
  attachment: Attachment | null;
};

export function referenceHref(input: ItemReference) {
  const ref = itemReferenceSchema.parse(input);
  const params = new URLSearchParams({
    record: ref.type === "academicRecord" ? ref.id : ref.recordId,
  });
  if (ref.type === "supportingDocument") params.set("attachment", ref.id);
  return `/library?${params}`;
}
