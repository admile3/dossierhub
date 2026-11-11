import { z } from "zod";

export const workspaceTypes = {
  phd_defense: "PhD Defense",
  tenure: "Tenure",
} as const;
export const workspaceIdSchema = z.string().regex(/^[A-Za-z0-9]{20}$/);
export const workspaceStatusSchema = z.enum(["active", "archived"]);
export const workspaceNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a workspace name.")
  .max(150);
export const workspaceInputSchema = z
  .object({
    name: workspaceNameSchema,
    type: z.enum(["phd_defense", "tenure"]),
  })
  .strict();
export const workspaceChangeSchema = z.union([
  z.object({ name: workspaceNameSchema }).strict(),
  z.object({ status: workspaceStatusSchema }).strict(),
]);
export const workspaceSelectionSchema = z
  .object({ workspaceId: workspaceIdSchema.nullable() })
  .strict();
export const workspaceListSchema = z
  .object({
    status: z.enum(["all", "active", "archived"]).default("active"),
    cursor: workspaceIdSchema.optional(),
  })
  .strict();
export type AcademicWorkspace = z.infer<typeof workspaceInputSchema> & {
  id: string;
  ownerUid: string;
  schemaVersion: 1;
  status: z.infer<typeof workspaceStatusSchema>;
  createdAt: string;
  updatedAt: string;
};
export type WorkspacePage = {
  workspaces: AcademicWorkspace[];
  nextCursor: string | null;
  selectedWorkspace: AcademicWorkspace | null;
};
