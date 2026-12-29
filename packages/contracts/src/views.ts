import { z } from "zod";
import { RoleSchema } from "./sessions.ts";

export const PartStatusSchema = z.enum(["No features", "Planned", "Building", "No record", "Temporary solution", "Complete"]);
export type PartStatus = z.infer<typeof PartStatusSchema>;

/** What a proposal does to a part or a contract. */
export const MarkSchema = z.enum(["New", "Changed", "Removed", "No change"]);
export type Mark = z.infer<typeof MarkSchema>;

/** A piece of a text. `to` makes it a link: "#/..." is a page in the Build Dashboard, "https://..." is an address on the internet. */
export const InlineSchema = z.strictObject({ text: z.string(), look: z.enum(["plain", "code", "strong"]), to: z.string().nullable() });
export type Inline = z.infer<typeof InlineSchema>;

const LineSchema = z.array(InlineSchema);

/** The text of a page as plain data, so that no client has to read Markdown. */
export const TextBlockSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.enum(["paragraph", "heading"]), text: LineSchema }),
  z.strictObject({ kind: z.literal("list"), isNumbered: z.boolean(), items: z.array(LineSchema) }),
  z.strictObject({ kind: z.literal("code"), text: z.string() }),
  z.strictObject({ kind: z.literal("table"), head: z.array(LineSchema), rows: z.array(z.array(LineSchema)) }),
]);
export type TextBlock = z.infer<typeof TextBlockSchema>;

/** The steps of a page between those who act. Each is a column, and each step is a row. */
export const SequenceViewSchema = z.strictObject({
  kind: z.literal("sequence"),
  lanes: z.array(z.strictObject({ title: z.string(), isOutside: z.boolean() })),
  /** `from` and `to` are positions in `lanes`. `back` is the number of an earlier row, for a row without a number. */
  rows: z.array(z.strictObject({
    number: z.int().nullable(), text: LineSchema, from: z.int().nullable(), to: z.int().nullable(), back: z.int().nullable(), mark: MarkSchema.nullable(), before: LineSchema.nullable(),
  })),
  removed: z.array(LineSchema),
});
export type SequenceView = z.infer<typeof SequenceViewSchema>;

/** The steps of a page as boxes, with a line to each step that can follow. */
export const FlowViewSchema = z.strictObject({
  kind: z.literal("flow"),
  width: z.number(),
  height: z.number(),
  boxes: z.array(z.strictObject({
    id: z.string(), text: z.string(), look: z.enum(["step", "question", "complete", "failed"]), x: z.number(), y: z.number(), width: z.number(), height: z.number(), mark: MarkSchema.nullable(),
  })),
  /** `x` and `y` are the upper left corner of the label. */
  lines: z.array(z.strictObject({ from: z.string(), to: z.string(), label: z.enum(["Yes", "No"]).nullable(), path: z.string(), head: z.string(), x: z.number(), y: z.number() })),
  /** The old text of changed steps, and the removed steps, whose `before` is empty. They stand below the picture. */
  earlier: z.array(z.strictObject({ mark: MarkSchema, text: z.string(), before: z.string() })),
});
export type FlowView = z.infer<typeof FlowViewSchema>;

export const DiagramViewSchema = z.discriminatedUnion("kind", [SequenceViewSchema, FlowViewSchema]);
export type DiagramView = z.infer<typeof DiagramViewSchema>;

/** The modules of a part, and what they use of each other. `note` names those that nearly every module uses. They are not drawn. */
export const ModulesViewSchema = z.strictObject({
  width: z.number(),
  height: z.number(),
  boxes: z.array(z.strictObject({ title: z.string(), to: z.string(), x: z.number(), y: z.number(), width: z.number(), height: z.number() })),
  lines: z.array(z.strictObject({ path: z.string(), head: z.string() })),
  note: z.string().nullable(),
});
export type ModulesView = z.infer<typeof ModulesViewSchema>;

/** A part, or an external system, in the diagram. */
export const BoxSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  isExternal: z.boolean(),
  kind: z.union([PartStatusSchema, MarkSchema, z.literal("External system")]),
  /** What the box shows below its title. */
  words: z.string(),
  x: z.number(),
  y: z.number(),
  width: z.number(),
  height: z.number(),
  /** The contracts that the part provides. */
  rows: z.array(z.strictObject({ contract: z.string(), title: z.string(), mark: MarkSchema.nullable(), y: z.number() })),
  /** The rest is shown below the diagram when the box is selected. */
  text: z.string(),
  features: z.array(z.strictObject({ title: z.string(), words: z.string() })),
  uses: z.array(z.strictObject({ title: z.string(), from: z.string() })),
  provides: z.array(z.strictObject({ title: z.string(), to: z.array(z.string()) })),
});
export type Box = z.infer<typeof BoxSchema>;

const StepSchema = z.strictObject({
  name: z.enum(["Proposal", "Your decision", "Plan", "Build", "Complete"]),
  state: z.enum(["done", "current", "next", "not needed", "stopped"]),
});
/** What the agents have used, estimated from list prices, and the limit. With `isPlan`, a plan covers it. */
const CostSchema = z.strictObject({ usd: z.number(), limitUsd: z.number().nullable(), isPlan: z.boolean() });
const KeptAnswerSchema = z.strictObject({ question: z.string(), choice: z.string() });

/** Everything that the Build Dashboard shows, and that `status` prints. */
export const DashboardSchema = z.strictObject({
  title: z.string(),
  purpose: z.string(),
  simulated: z.string().nullable(),
  notice: z.string().nullable(),
  /** The end of the sign-in of the agent, when it is known. */
  signIn: z.strictObject({ endsAt: z.string(), isSoon: z.boolean() }).nullable(),
  request: z.strictObject({
    id: z.string(),
    /** The first line of the request. */
    title: z.string(),
    text: z.string(),
    steps: z.array(StepSchema),
    /** Who acts now, and whether the owner must act. */
    now: z.string(),
    action: z.string(),
    tasks: z.strictObject({
      complete: z.int(),
      all: z.int(),
      current: z.array(z.strictObject({ title: z.string(), attempt: z.int(), attempts: z.int(), reasons: z.array(z.string()) })),
    }).nullable(),
    decided: z.array(z.strictObject({ proposal: z.int(), answers: z.array(KeptAnswerSchema), verdict: z.string().nullable(), text: z.string().nullable() })),
    /** Null when no agent has reported a cost. */
    cost: CostSchema.nullable(),
    /** Why no new agent can start now, and when this is expected to end, if that is known. */
    wait: z.strictObject({ text: z.string(), until: z.string().nullable() }).nullable(),
    /** Full minutes. The time stands still while Maket waits for the owner or for the agent, sleeps, or does not run. */
    time: z.strictObject({ workedMs: z.number(), stoodStillMs: z.number() }).nullable(),
    /** The problems of the last attempt, when the request has stopped. */
    problems: z.array(z.string()),
  }).nullable(),
  decision: z.strictObject({
    /** The id of the request that the proposal belongs to. */
    request: z.string(),
    proposal: z.int(),
    count: z.int(),
    /** Why this proposal replaces an earlier one. */
    reason: z.string().nullable(),
    kept: z.array(KeptAnswerSchema),
    questions: z.array(z.strictObject({
      id: z.string(),
      text: z.string(),
      again: z.string().nullable(),
      selected: z.string().nullable(),
      choices: z.array(z.strictObject({ name: z.string(), effect: z.string().nullable(), isRecommended: z.boolean() })),
    })),
    approval: z.strictObject({
      counts: z.string(),
      decisions: z.array(z.strictObject({ title: z.string(), text: z.string() })),
      breaks: z.array(z.strictObject({ contract: z.string(), users: z.array(z.string()) })),
    }).nullable(),
    /** What to know before a text is sent. */
    note: z.string().nullable(),
  }).nullable(),
  /** What waits until the owner says "try again". `effect` says what happens then. */
  retries: z.array(z.strictObject({
    item: z.string(), title: z.string(), text: z.string(), reasons: z.array(z.string()), effect: z.string(), wayOut: z.string().nullable(),
  })),
  /** The spending limit is reached, and the agents wait for a higher one. */
  raise: z.strictObject({ usedUsd: z.number(), limitUsd: z.number(), proposedUsd: z.number() }).nullable(),
  failed: z.array(z.strictObject({ id: z.string(), title: z.string(), reasons: z.array(z.string()), waiting: z.array(z.string()) })),
  structure: z.strictObject({
    title: z.string(),
    shows: z.enum(["status", "changes"]),
    width: z.number(),
    height: z.number(),
    boxes: z.array(BoxSchema),
    lines: z.array(z.strictObject({ user: z.string(), provider: z.string(), contract: z.string(), mark: MarkSchema.nullable(), path: z.string(), head: z.string() })),
  }),
  temporary: z.array(z.strictObject({ id: z.string(), title: z.string(), effect: z.string().nullable(), parts: z.array(z.string()), todo: z.string() })),
  /** Complete commands that a shell can run. */
  commands: z.strictObject({ request: z.string(), deleteRunData: z.string() }),
});
export type Dashboard = z.infer<typeof DashboardSchema>;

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
