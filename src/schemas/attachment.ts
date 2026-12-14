import { z } from "zod";
export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
export const attachmentTypes = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
} as const;
export const attachmentIdSchema = z.string().regex(/^[a-f0-9]{32}$/);
export const attachmentNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(150)
  .refine(
    (value) => !/[\x00-\x1f\x7f/\\]/.test(value),
    "Use a name without control characters or path separators.",
  );
export const uploadAttachmentSchema = z
  .object({
    filename: attachmentNameSchema,
    size: z.number().int().min(1).max(MAX_ATTACHMENT_BYTES),
  })
  .strict()
  .refine(
    (value) =>
      extension(value.filename) !== null &&
      value.filename.slice(0, value.filename.lastIndexOf(".")).trim().length >
        0,
    { message: "Choose PDF, DOCX, PPTX, PNG, or JPEG.", path: ["filename"] },
  );
export const renameAttachmentSchema = z
  .object({ displayName: attachmentNameSchema })
  .strict();
export function extension(
  filename: string,
): keyof typeof attachmentTypes | null {
  const value = filename.split(".").at(-1)?.toLowerCase();
  return value && Object.hasOwn(attachmentTypes, value)
    ? (value as keyof typeof attachmentTypes)
    : null;
}
export type Attachment = {
  id: string;
  recordId: string;
  displayName: string;
  filename: string;
  size: number;
  mime: string;
  state: "pending" | "finalizing" | "ready" | "failed" | "deleting";
  createdAt: string;
  error: string | null;
};

/** Existing ready metadata contract, shared by reference resolution and directory presence. */
export const readyAttachmentReferenceSchema = z.object({
  displayName: attachmentNameSchema,
  filename: attachmentNameSchema,
  size: z.number().int().min(1).max(MAX_ATTACHMENT_BYTES),
  mime: z.enum(Object.values(attachmentTypes)),
  state: z.literal("ready"),
  version: z.literal(1),
});
