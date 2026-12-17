import { z } from "zod";
export const steps = ["record", "track", "requirement", "date"] as const;
export const progressSchema = z.union([
  z.literal("welcome"),
  z.literal("done"),
  z.array(z.enum(steps)).max(steps.length),
]);
export type Progress = z.infer<typeof progressSchema>;
