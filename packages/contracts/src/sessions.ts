import { z } from "zod";
import { GuideResultSchema, ProblemSchema } from "./description.ts";
import { StandInSchema, TaskSchema } from "./tasks.ts";

export const RoleSchema = z.enum(["shape", "read", "plan", "build", "review", "answer", "guide"]);
export type Role = z.infer<typeof RoleSchema>;

/** `interrupted` means that something stopped the agent that is not its fault. `Cause` says what. */
export const OutcomeSchema = z.enum(["finished", "failed", "stopped", "interrupted"]);
export type Outcome = z.infer<typeof OutcomeSchema>;

/**
 * Why a session was interrupted. None of these is a failed attempt.
 * `harness`: the program can't start, crashed, or nobody is signed in. `lost`: the session can't be continued.
 */
export const CauseSchema = z.enum(["network", "limit", "budget", "battery", "restart", "harness", "lost"]);
export type Cause = z.infer<typeof CauseSchema>;

/** Something that an agent needs and does not have, such as a program. */
export const MissingSchema = z.strictObject({ what: z.string(), why: z.string() });
export type Missing = z.infer<typeof MissingSchema>;

/** `effects` says for each option, in the same order, what the person gets or loses. Logs of milestone 1 have none. */
export const QuestionSchema = z.strictObject({
  id: z.string(), text: z.string(), options: z.array(z.string()), recommendation: z.string(), effects: z.array(z.string()).exactOptional(),
});
export type Question = z.infer<typeof QuestionSchema>;

/**
 * What a proposal does with one entry of the source document. `where` holds ids of behaviours, such as "notes.add/3", or rules, such as "system.md#no-direct-access".
 * `why` is needed for every status except "included".
 */
export const CoveredSchema = z.strictObject({
  entry: z.int(), status: z.enum(["included", "later", "dropped", "not-a-requirement"]), where: z.array(z.string()).exactOptional(), why: z.string().exactOptional(),
});
export type Covered = z.infer<typeof CoveredSchema>;

/** Who made a decision of a proposal: the request asks for it, it follows from the answer to a question, or the agent made it itself. */
export const OriginSchema = z.enum(["request", "answer", "agent"]);
export type Origin = z.infer<typeof OriginSchema>;

export const ShapeResultSchema = z.strictObject({
  files: z.array(z.strictObject({ path: z.string(), text: z.string() })),
  questions: z.array(QuestionSchema),
  /** One for each entry of the source document, when the request has one. */
  coverage: z.array(CoveredSchema).exactOptional(),
  /** One for each new or changed page in decisions/. `decision` is its id, and `question` the id of the question whose answer led to it. */
  origins: z.array(z.strictObject({ decision: z.string(), from: OriginSchema, question: z.string().exactOptional() })).exactOptional(),
});
export type ShapeResult = z.infer<typeof ShapeResultSchema>;

/** `answer` is null when the pages do not say it. `unclear` holds sentences that the reader did not understand. */
export const ReadResultSchema = z.strictObject({
  answers: z.array(z.strictObject({ page: z.string(), question: z.string(), answer: z.string().nullable() })),
  unclear: z.array(z.strictObject({ page: z.string(), sentence: z.string(), why: z.string() })),
});
export type ReadResult = z.infer<typeof ReadResultSchema>;

/** Something that a reader could not understand. `page` is a path below maket/description. */
export const UnclearSchema = z.strictObject({ page: z.string(), text: z.string() });
export type Unclear = z.infer<typeof UnclearSchema>;

export const PlanResultSchema = z.strictObject({ tasks: z.array(TaskSchema) });
export type PlanResult = z.infer<typeof PlanResultSchema>;

/** A decision that an agent made while it built a task. */
export const TaskDecisionSchema = z.strictObject({ what: z.string(), why: z.string() });
export type TaskDecision = z.infer<typeof TaskDecisionSchema>;

export const BuildResultSchema = z.strictObject({
  summary: z.string(),
  decisions: z.array(TaskDecisionSchema),
  standIns: z.array(StandInSchema),
  /** The ids of the temporary solutions that the task made unnecessary. */
  replaced: z.array(z.string()).exactOptional(),
  /** The agent can't continue without these. */
  missing: z.array(MissingSchema).exactOptional(),
});
export type BuildResult = z.infer<typeof BuildResultSchema>;

export const ReviewResultSchema = z.strictObject({ approved: z.boolean(), findings: z.array(ProblemSchema) });
export type ReviewResult = z.infer<typeof ReviewResultSchema>;

/** What an agent answers to a question of the owner about a proposal. */
export const AnswerResultSchema = z.strictObject({ answer: z.string().trim().min(1) });
export type AnswerResult = z.infer<typeof AnswerResultSchema>;

/** The JSON Schema that a harness gets for the result of each role. */
export const resultSchemas: Record<Role, unknown> = {
  shape: z.toJSONSchema(ShapeResultSchema),
  read: z.toJSONSchema(ReadResultSchema),
  plan: z.toJSONSchema(PlanResultSchema),
  build: z.toJSONSchema(BuildResultSchema),
  review: z.toJSONSchema(ReviewResultSchema),
  answer: z.toJSONSchema(AnswerResultSchema),
  guide: z.toJSONSchema(GuideResultSchema),
};
