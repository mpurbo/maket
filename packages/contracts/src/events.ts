import { z } from "zod";
import { GuideResultSchema, ProblemSchema, StructuralChangeSchema } from "./description.ts";
import { BuildResultSchema, CauseSchema, CoveredSchema, OriginSchema, OutcomeSchema, PlanResultSchema, RoleSchema, ShapeResultSchema, TaskDecisionSchema, UnclearSchema } from "./sessions.ts";
import { NewPackageSchema, StandInSchema, TaskSchema, VerifyReportSchema } from "./tasks.ts";

export const PhaseSchema = z.enum(["shaping", "waiting-for-owner", "planning", "building", "closing", "closed", "stopped"]);
export type Phase = z.infer<typeof PhaseSchema>;

/** `blocked`: the agent is missing something, and the task waits until the owner says "try again". */
export const TaskStatusSchema = z.enum(["waiting", "preparing", "building", "verifying", "reviewing", "to-merge", "merging", "merged", "set-aside", "blocked"]);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

export const ItemSchema = z.strictObject({
  /** For the kind `retry` it says what is tried again: `missing:<task>`, `review:<task>:<1 or 2>`, `guide` or `harness`. The kind `spending` waits for a new limit. */
  id: z.string(),
  kind: z.enum(["question", "approval", "stand-in", "set-aside", "retry", "spending"]),
  text: z.string(),
  options: z.array(z.string()),
  recommendation: z.string().nullable(),
  blocks: z.boolean(),
  answer: z.string().nullable(),
  answeredBy: z.string().nullable(),
  /** What each option means for the owner, in the order of the options. */
  effects: z.array(z.string()).exactOptional(),
  /** The answer to the same question for an earlier proposal. It still counts, so the question does not wait. */
  kept: z.string().exactOptional(),
  /** Why a question of an earlier proposal is asked again. */
  again: z.string().exactOptional(),
});
export type Item = z.infer<typeof ItemSchema>;

export const NewItemSchema = ItemSchema.omit({ answer: true, answeredBy: true });
export type NewItem = z.infer<typeof NewItemSchema>;

/** What a proposal does to one page. A decision counts as a page here. */
export const PageChangeSchema = z.strictObject({ kind: z.enum(["Overview", "Feature", "Contract", "Part", "Decision"]), title: z.string(), mark: z.enum(["New", "Changed", "Removed"]) });
export type PageChange = z.infer<typeof PageChangeSchema>;

export const VerdictSchema = z.enum(["approved", "changes-requested"]);

/** What the owner decided about one proposal. `open` holds the ids of the questions without an answer. */
export const OwnerDecisionSchema = z.strictObject({
  proposal: z.int(),
  answers: z.array(z.strictObject({ question: z.string(), text: z.string(), choice: z.string(), isRecommended: z.boolean() })),
  open: z.array(z.string()),
  verdict: VerdictSchema.nullable(),
  text: z.string().nullable(),
  /** Whether an approval waited for this proposal. */
  hadApproval: z.boolean(),
});
export type OwnerDecision = z.infer<typeof OwnerDecisionSchema>;

/**
 * What a client sends when the owner decides. `answers`: the id of a question, without "question:" -> the choice.
 * `request` is there because the numbers of the proposals begin again with each request.
 */
export const DecisionBodySchema = z.strictObject({ request: z.string(), proposal: z.int(), answers: z.record(z.string(), z.string()), verdict: VerdictSchema.nullable(), text: z.string().nullable() });
export type DecisionBody = z.infer<typeof DecisionBodySchema>;

/** What a client sends when the owner wants to know something about a proposal. The proposal stays the same. */
export const QuestionBodySchema = z.strictObject({ request: z.string(), proposal: z.int(), text: z.string() });
export type QuestionBody = z.infer<typeof QuestionBodySchema>;

/** What the owner asked about a proposal. The first question of a request has the number 1. `failed` means that no agent could answer. */
export const OwnerQuestionSchema = z.strictObject({
  number: z.int(), proposal: z.int(), text: z.string(), state: z.enum(["open", "answered", "failed"]), answer: z.string().nullable(),
});
export type OwnerQuestion = z.infer<typeof OwnerQuestionSchema>;

/** An extra answer of the owner: Maket did not need to ask or show this, or it should have asked. */
export const SaysSchema = z.enum(["not-needed", "should-have-told"]);
export type Says = z.infer<typeof SaysSchema>;

/** What a client sends when the owner gives an extra answer, or takes it back. `about` names something that the dashboard shows, such as "proposal:1:approval". */
export const FeedbackBodySchema = z.strictObject({ request: z.string(), about: z.string(), says: SaysSchema, isOn: z.boolean() });
export type FeedbackBody = z.infer<typeof FeedbackBodySchema>;

/** A new or changed decision of a proposal. `text` is the text of its page, and `question` the id of the question whose answer led to it. */
export const ProposedDecisionSchema = z.strictObject({ id: z.string(), title: z.string(), text: z.string(), from: OriginSchema, question: z.string().nullable() });
export type ProposedDecision = z.infer<typeof ProposedDecisionSchema>;

/** What a client sends to change the most that the active request may cost, in dollars. Null means that nothing limits it. */
export const LimitBodySchema = z.strictObject({ usd: z.number().positive().nullable() });

/** One entry of a source document. `under` holds the headings above it, the outermost first. */
export const SourceEntrySchema = z.strictObject({ number: z.int(), text: z.string(), under: z.array(z.string()) });
export type SourceEntry = z.infer<typeof SourceEntrySchema>;

/** A document of the owner that belongs to a request. `name` is a file name. */
export const SourceSchema = z.strictObject({ name: z.string(), text: z.string(), entries: z.array(SourceEntrySchema) });
export type Source = z.infer<typeof SourceSchema>;

/** What the owner says about something that waits to be tried again. Without an answer it is "try again", and without an item the one that waits longest is meant. */
export const RetryBodySchema = z.strictObject({ item: z.string().exactOptional(), answer: z.string().exactOptional() });

/** A request, as the owner sends it. The document is not divided into entries yet. */
export const RequestBodySchema = z.strictObject({ text: z.string(), source: z.strictObject({ name: z.string(), text: z.string() }).exactOptional() });
export type RequestBody = z.infer<typeof RequestBodySchema>;

/** What a person asks for. */
export const CommandSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("change-requested"), change: z.string(), text: z.string(), by: z.string(), limitUsd: z.number().positive().nullable().exactOptional(), source: SourceSchema.exactOptional() }),
  LimitBodySchema.extend({ kind: z.literal("limit-set"), by: z.string() }),
  z.strictObject({ kind: z.literal("item-answered"), item: z.string(), answer: z.string(), by: z.string() }),
  DecisionBodySchema.extend({ kind: z.literal("decision-sent"), by: z.string() }),
  QuestionBodySchema.extend({ kind: z.literal("question-asked"), by: z.string() }),
  /** `text` says what the answer is about, for a person who reads it later. */
  FeedbackBodySchema.extend({ kind: z.literal("feedback-sent"), text: z.string(), by: z.string() }),
]);
export type Command = z.infer<typeof CommandSchema>;

const effect = z.string();

/** Where a guide failed, and what Maket saw there. `step` is null when no single step is at fault. */
const FailedStepSchema = z.strictObject({ step: z.int().nullable(), saw: z.string() });

/** What happened when an effect was carried out. `effect` is the id of that effect. */
export const FactSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    effect, kind: z.literal("session-ended"), outcome: OutcomeSchema, result: z.unknown(), reason: z.string().nullable(), tokens: z.number(),
    cause: CauseSchema.exactOptional(), until: z.string().exactOptional(), costUsd: z.number().exactOptional(),
    /** What the agent wanted to do and was not allowed to. */
    denied: z.array(z.string()).exactOptional(),
  }),
  z.strictObject({
    effect, kind: z.literal("proposal-checked"), problems: z.array(ProblemSchema), changes: z.array(StructuralChangeSchema), items: z.array(NewItemSchema),
    /** The pages that differ from the main branch. A log of milestone 3a does not say it. */
    pages: z.array(PageChangeSchema).exactOptional(),
    /** The new and changed decisions, and where they come from. */
    decisions: z.array(ProposedDecisionSchema).exactOptional(),
  }),
  z.strictObject({ effect, kind: z.literal("proposal-committed"), commit: z.string(), behaviours: z.array(z.string()) }),
  z.strictObject({ effect, kind: z.literal("plan-checked"), problems: z.array(ProblemSchema), tasks: z.array(TaskSchema) }),
  z.strictObject({ effect, kind: z.literal("task-prepared") }),
  z.strictObject({ effect, kind: z.literal("task-verified"), report: VerifyReportSchema, risks: z.array(z.string()), standIns: z.array(StandInSchema), replaced: z.array(z.string()).exactOptional(), packages: z.array(NewPackageSchema).exactOptional() }),
  z.strictObject({
    effect, kind: z.literal("task-merged"), commit: z.string(),
    /** The parts whose imports could not be checked. A log of milestone 2 does not say it. */
    notChecked: z.array(z.string()).exactOptional(),
  }),
  z.strictObject({ effect, kind: z.literal("merge-refused"), problems: z.array(ProblemSchema) }),
  z.strictObject({
    effect, kind: z.literal("change-closed"), commit: z.string(),
    /** The copy of main in the shared folder, or why there is none. It is left out when the owner has set no such folder. */
    copy: z.union([z.strictObject({ folder: z.string() }), z.strictObject({ problem: z.string() })]).exactOptional(),
  }),
  z.strictObject({ effect, kind: z.literal("close-refused"), problems: z.array(ProblemSchema) }),
  /** Without a problem, the guide works. */
  z.strictObject({ effect, kind: z.literal("guide-checked"), problems: z.array(ProblemSchema), failed: FailedStepSchema.extend({ step: z.int() }).exactOptional() }),
  z.strictObject({ effect, kind: z.literal("guide-committed"), commit: z.string() }),
  z.strictObject({ effect, kind: z.literal("harness-ready") }),
  z.strictObject({ effect, kind: z.literal("notified") }),
  z.strictObject({ effect, kind: z.literal("effect-failed"), reason: z.string() }),
]);
export type Fact = z.infer<typeof FactSchema>;

/** What is known about an effect before it has ended. It does not answer the effect. */
export const ProgressSchema = z.discriminatedUnion("kind", [
  z.strictObject({ effect, kind: z.literal("session-started"), session: z.string(), command: z.string().exactOptional() }),
  z.strictObject({
    effect, kind: z.literal("harness-waits"), cause: CauseSchema, reason: z.string(), until: z.string().nullable(),
    /** The harness was asked, and gave this answer. Without it, the reason is only how a session ended, and that can solve itself. */
    isConfirmed: z.literal(true).exactOptional(),
  }),
]);
export type Progress = z.infer<typeof ProgressSchema>;

const id = z.string();

const SessionEffectSchema = z.strictObject({
  id, kind: z.literal("run-session"), role: RoleSchema, task: z.string().nullable(), attempt: z.int(), notes: z.array(z.string()),
  /** The session to continue, and why it stopped. Without it, a new session starts. */
  resume: z.strictObject({ session: z.string(), because: z.enum(["interrupted", "missing"]) }).exactOptional(),
  budgetUsd: z.number().exactOptional(),
});

/** The answer with which the owner ends the attempts to write a guide. */
export const WITHOUT_GUIDE = "complete without a checked guide";

/** What the engine asks the runner to do. */
export const EffectSchema = z.discriminatedUnion("kind", [
  SessionEffectSchema,
  z.strictObject({ id, kind: z.literal("check-proposal"), result: ShapeResultSchema }),
  z.strictObject({ id, kind: z.literal("commit-proposal"), result: ShapeResultSchema }),
  z.strictObject({ id, kind: z.literal("check-plan"), result: PlanResultSchema }),
  z.strictObject({ id, kind: z.enum(["prepare-task", "merge-task"]), task: z.string() }),
  z.strictObject({ id, kind: z.literal("verify-task"), task: z.string(), result: BuildResultSchema }),
  z.strictObject({ id, kind: z.literal("check-guide"), result: GuideResultSchema }),
  /** `failed` is null when the guide works. Without a result, the guide that the project has already is marked. */
  z.strictObject({ id, kind: z.literal("commit-guide"), result: GuideResultSchema.nullable(), failed: FailedStepSchema.nullable() }),
  z.strictObject({ id, kind: z.literal("close-change") }),
  z.strictObject({
    id, kind: z.literal("wait-for-harness"), role: RoleSchema, cause: CauseSchema.exactOptional(), until: z.string().exactOptional(),
    /** How many waits for the service came just before this one, without a result in between. */
    tries: z.number().exactOptional(),
  }),
  z.strictObject({ id, kind: z.literal("notify"), text: z.string() }),
]);
export type Effect = z.infer<typeof EffectSchema>;

/** Where a request stopped, and the problems of the last attempt. */
export const StoppedSchema = z.strictObject({ step: z.enum(["proposal", "description", "plan"]), problems: z.array(z.string()) });
export type Stopped = z.infer<typeof StoppedSchema>;

/** What the engine decided. */
export const DecisionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("effect-requested"), request: EffectSchema }),
  z.strictObject({ kind: z.literal("command-refused"), reason: z.string() }),
  z.strictObject({ kind: z.literal("phase-changed"), phase: PhaseSchema, stopped: StoppedSchema.exactOptional() }),
  z.strictObject({ kind: z.literal("item-queued"), item: NewItemSchema }),
  z.strictObject({ kind: z.literal("tasks-accepted"), tasks: z.array(TaskSchema) }),
  z.strictObject({
    kind: z.literal("task-changed"), task: z.string(), status: TaskStatusSchema, notes: z.array(z.string()),
    /** The task is prepared once more for the same attempt. */
    isRepeat: z.literal(true).exactOptional(),
  }),
  z.strictObject({ kind: z.literal("structure-changed"), changes: z.array(StructuralChangeSchema) }),
  /** A session that may not start now. It starts when the harness is available again. */
  z.strictObject({ kind: z.literal("session-held"), request: SessionEffectSchema }),
]);
export type Decision = z.infer<typeof DecisionSchema>;

export const ViewerLookedSchema = z.strictObject({ kind: z.literal("viewer-looked"), by: z.string() });

/** What happened to the computer or to Maket itself while a request was open. It leads to no decision. */
export const RunNoteSchema = z.discriminatedUnion("kind", [
  /** The computer was asleep between these times. */
  z.strictObject({ kind: z.literal("slept"), from: z.iso.datetime(), until: z.iso.datetime() }),
  z.strictObject({ kind: z.literal("maket-started") }),
]);
export type RunNote = z.infer<typeof RunNoteSchema>;

export const EventDataSchema = z.discriminatedUnion("kind", [CommandSchema, FactSchema, ProgressSchema, DecisionSchema, ViewerLookedSchema, RunNoteSchema]);
export type EventData = z.infer<typeof EventDataSchema>;

/** `cause` is the `seq` of the event that led to this one. A command has none. */
export const EventSchema = z.strictObject({ seq: z.int(), at: z.iso.datetime(), cause: z.int().nullable(), data: EventDataSchema });
export type Event = z.infer<typeof EventSchema>;

/** Why no agent can start now. `until` is the moment from which it can be tried again, when that is known. */
export const WaitSchema = z.strictObject({ cause: CauseSchema, reason: z.string(), until: z.string().nullable() });
export type Wait = z.infer<typeof WaitSchema>;

export const SnapshotSchema = z.strictObject({
  change: z.strictObject({ id: z.string(), text: z.string(), phase: PhaseSchema }).nullable(),
  /** The number of the proposal that is written now, or that was written last. */
  round: z.int(),
  /** Every decision of the active request. */
  decisions: z.array(OwnerDecisionSchema),
  /** The source document of the active request, or null. */
  source: SourceSchema.nullable(),
  /** What the latest valid proposal does with each entry of the source document, also after it is saved. Null without a document, and before such a proposal. */
  coverage: z.array(CoveredSchema).nullable(),
  /** Every question of the owner about a proposal of the active request, the oldest first. */
  ownerQuestions: z.array(OwnerQuestionSchema),
  /** Null while the request has not stopped. A log of milestone 1 does not say why it stopped, so it is null there too. */
  stopped: StoppedSchema.nullable(),
  /** The problems of the earlier attempts of the step that runs now, for a proposal or a plan. */
  failures: z.array(z.string()),
  /**
   * The latest valid proposal, until it is in the description. `items` holds what the owner must answer for it.
   * `unclear` is what the reader did not understand. `step` is "ready" when the reader and the rewrite are done.
   */
  proposal: z.strictObject({
    number: z.int(), changes: z.array(StructuralChangeSchema), items: z.array(z.string()),
    unclear: z.array(UnclearSchema), step: z.enum(["reading", "rewriting", "ready"]),
    decisions: z.array(ProposedDecisionSchema),
  }).nullable(),
  /** The new and changed decisions of the proposal that is in the description now. */
  decided: z.array(ProposedDecisionSchema),
  /** The extra answers of the owner about the active request that were not taken back. */
  feedback: z.array(z.strictObject({ about: z.string(), says: SaysSchema, text: z.string() })),
  tasks: z.array(z.strictObject({
    id: z.string(),
    title: z.string(),
    part: z.string().nullable(),
    behaviours: z.array(z.string()),
    needs: z.array(z.string()),
    status: TaskStatusSchema,
    attempts: z.int(),
    /** Why the last attempt failed, and why each one before it failed. */
    notes: z.array(z.string()),
    earlierNotes: z.array(z.array(z.string())),
    /** What the agent decided itself in the last build. */
    decisions: z.array(TaskDecisionSchema),
  })),
  items: z.array(ItemSchema),
  proven: z.array(z.string()),
  standIns: z.array(StandInSchema),
  structure: z.array(z.strictObject({ seq: z.int(), changes: z.array(StructuralChangeSchema) })),
  /**
   * The guide of the active request, or null before the first attempt. `last` is what an agent returned last, `attempt` the attempt that did, and `saw` where it failed.
   * `reasons` says for each failed attempt why it failed, and `isDone` that the request goes on without another attempt.
   */
  guide: z.strictObject({ isDone: z.boolean(), last: GuideResultSchema.nullable(), attempt: z.int().nullable(), saw: FailedStepSchema.nullable(), reasons: z.array(z.string()) }).nullable(),
  /** The ids of the parts whose imports the last merge could not check, also when the request is complete. Null when no merge has said it. */
  notChecked: z.array(z.string()).nullable(),
  lookedAt: z.int(),
  tokens: z.array(z.strictObject({ role: RoleSchema, task: z.string().nullable(), tokens: z.number() })),
  /** Null when Maket does not wait for the harness. */
  wait: WaitSchema.nullable(),
  /** Whether something is carried out now, apart from a wait for the harness and a notification. */
  isWorking: z.boolean(),
  /** What the sessions of the active request reported, an estimate. It is 0 when none reported a cost. */
  cost: z.strictObject({ usd: z.number(), limitUsd: z.number().nullable() }),
});
export type Snapshot = z.infer<typeof SnapshotSchema>;
