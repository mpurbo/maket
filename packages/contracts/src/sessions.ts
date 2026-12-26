import { z } from "zod";
import { ProblemSchema } from "./description.ts";
import { StandInSchema, TaskSchema } from "./tasks.ts";

export const RoleSchema = z.enum(["shape", "plan", "build", "review"]);
export type Role = z.infer<typeof RoleSchema>;

/** `interrupted` means that the network was lost, the Mac slept or the engine restarted. */
export const OutcomeSchema = z.enum(["finished", "failed", "stopped", "interrupted"]);
export type Outcome = z.infer<typeof OutcomeSchema>;

/** `effects` says for each option, in the same order, what the person gets or loses. Logs of milestone 1 have none. */
export const QuestionSchema = z.strictObject({
  id: z.string(), text: z.string(), options: z.array(z.string()), recommendation: z.string(), effects: z.array(z.string()).exactOptional(),
});
export type Question = z.infer<typeof QuestionSchema>;

export const ShapeResultSchema = z.strictObject({
  files: z.array(z.strictObject({ path: z.string(), text: z.string() })),
  questions: z.array(QuestionSchema),
});
export type ShapeResult = z.infer<typeof ShapeResultSchema>;

export const PlanResultSchema = z.strictObject({ tasks: z.array(TaskSchema) });
export type PlanResult = z.infer<typeof PlanResultSchema>;

export const BuildResultSchema = z.strictObject({
  summary: z.string(),
  decisions: z.array(z.strictObject({ what: z.string(), why: z.string() })),
  standIns: z.array(StandInSchema),
  /** The ids of the temporary solutions that the task made unnecessary. */
  replaced: z.array(z.string()).exactOptional(),
});
export type BuildResult = z.infer<typeof BuildResultSchema>;

export const ReviewResultSchema = z.strictObject({ approved: z.boolean(), findings: z.array(ProblemSchema) });
export type ReviewResult = z.infer<typeof ReviewResultSchema>;

/** The JSON Schema that a harness gets for the result of each role. */
export const resultSchemas: Record<Role, unknown> = {
  shape: z.toJSONSchema(ShapeResultSchema),
  plan: z.toJSONSchema(PlanResultSchema),
  build: z.toJSONSchema(BuildResultSchema),
  review: z.toJSONSchema(ReviewResultSchema),
};
