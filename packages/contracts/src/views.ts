import { z } from "zod";
import { StructuralChangeSchema } from "./description.ts";
import { ItemSchema, PhaseSchema } from "./events.ts";
import { RoleSchema } from "./sessions.ts";

export const CellStatusSchema = z.enum(["planned", "building", "works with a stand-in", "done"]);
export type CellStatus = z.infer<typeof CellStatusSchema>;

export const OverviewSchema = z.strictObject({
  title: z.string(),
  purpose: z.string(),
  phase: PhaseSchema.nullable(),
  needsYou: z.array(ItemSchema),
  parts: z.array(z.strictObject({
    id: z.string(),
    title: z.string(),
    features: z.array(z.strictObject({ id: z.string(), title: z.string(), status: CellStatusSchema, note: z.string().nullable() })),
  })),
  links: z.array(z.strictObject({ contract: z.string(), title: z.string(), from: z.string(), to: z.string() })),
  changed: z.array(StructuralChangeSchema),
});
export type Overview = z.infer<typeof OverviewSchema>;

export const TraceLineSchema = z.strictObject({ seq: z.int(), at: z.iso.datetime(), depth: z.int(), text: z.string() });
export type TraceLine = z.infer<typeof TraceLineSchema>;

export const HealthSchema = z.strictObject({
  mergedTasks: z.int(),
  firstTime: z.int(),
  tokensPerMergedTask: z.number().nullable(),
  tokensByRole: z.record(RoleSchema, z.number()),
  waitingForOwnerMs: z.number(),
});
export type Health = z.infer<typeof HealthSchema>;
