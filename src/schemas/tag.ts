import { z } from "zod";
export const tagIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9]{20}$/, "Invalid tag ID.");
export const tagNameSchema = z
  .string()
  .max(256)
  .refine(
    (value) => !/\p{C}/u.test(value),
    "Use a name without control or invisible characters.",
  )
  .transform((value) => value.normalize("NFKC").trim().replace(/\s+/gu, " "))
  .pipe(z.string().min(1, "Enter a tag name.").max(64));
export function normalizeTagName(name: string) {
  return name.toLocaleLowerCase("en");
}
export const tagInputSchema = z.object({ name: tagNameSchema }).strict();
export const tagStatusSchema = z.enum(["active", "archived"]);
export const tagChangeSchema = z.union([
  tagInputSchema,
  z.object({ status: tagStatusSchema }).strict(),
]);
export const tagListSchema = z
  .object({
    q: tagNameSchema.or(z.literal("")).default(""),
    status: z.enum(["active", "archived", "all"]).default("active"),
    cursor: z.string().min(1).max(2048).optional(),
  })
  .strict();
export type TagLabel = {
  id: string;
  name: string;
  status: "active" | "archived" | "unavailable";
};
export type GlobalTag = TagLabel & {
  status: "active" | "archived";
  normalizedName: string;
  createdAt: string;
  updatedAt: string;
};
export type TagPage = { tags: GlobalTag[]; nextCursor: string | null };
