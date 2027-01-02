import { z } from "zod";
import { GuidePageSchema, GuideResultSchema } from "./description.ts";
import { OwnerQuestionSchema, SaysSchema } from "./events.ts";
import type { Effect } from "./events.ts";
import { RoleSchema } from "./sessions.ts";

export const PartStatusSchema = z.enum(["No features", "Planned", "Building", "No record", "Temporary solution", "Complete"]);
export type PartStatus = z.infer<typeof PartStatusSchema>;

/** The status of a feature, or of one behaviour. */
export const FeatureStatusSchema = PartStatusSchema.exclude(["No features"]);
export type FeatureStatus = z.infer<typeof FeatureStatusSchema>;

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
  text: z.array(TextBlockSchema),
  features: z.array(z.strictObject({ title: z.string(), words: z.string() })),
  uses: z.array(z.strictObject({ title: z.string(), from: z.string() })),
  provides: z.array(z.strictObject({ title: z.string(), to: z.array(z.string()) })),
});
export type Box = z.infer<typeof BoxSchema>;

const StructureSchema = z.strictObject({
  title: z.string(),
  shows: z.enum(["status", "changes"]),
  width: z.number(),
  height: z.number(),
  boxes: z.array(BoxSchema),
  lines: z.array(z.strictObject({ user: z.string(), provider: z.string(), contract: z.string(), mark: MarkSchema.nullable(), path: z.string(), head: z.string() })),
});
const TemporarySchema = z.strictObject({ id: z.string(), title: z.string(), effect: z.string().nullable(), parts: z.array(z.string()), todo: z.string() });

/** A link to a page. `to` is an address such as "#/feature/notes.add". */
export const RefSchema = z.strictObject({ title: z.string(), to: z.string() });
export type Ref = z.infer<typeof RefSchema>;

/**
 * One entry of the source document, and what became of it. An entry that is in the description has the status of its behaviours, or "Rule".
 * `why` is null for such an entry, and `where` is empty for every other one.
 */
export const CoverageRowSchema = z.strictObject({
  number: z.int(), text: z.string(), under: z.array(z.string()),
  status: z.enum([...FeatureStatusSchema.options, "Rule", "Later", "Dropped", "Not a requirement"]),
  where: z.array(RefSchema), why: z.string().nullable(),
});
export type CoverageRow = z.infer<typeof CoverageRowSchema>;

/** `parts` build the feature. `status` is null for a feature without behaviours. */
export const FeatureRowSchema = RefSchema.extend({ parts: z.array(RefSchema), status: FeatureStatusSchema.nullable() });
export type FeatureRow = z.infer<typeof FeatureRowSchema>;

/** `provider` is null for a contract with an external system. */
export const ContractRowSchema = RefSchema.extend({ provider: RefSchema.nullable(), users: z.array(RefSchema) });
export type ContractRow = z.infer<typeof ContractRowSchema>;

/** `number` is the one on its page. `parts` is empty for a behaviour of all parts together. The page of a part lists only what belongs to this part, also in `status`. */
export const BehaviourRowSchema = z.strictObject({
  number: z.string(), text: LineSchema, parts: z.array(z.strictObject({ part: RefSchema, status: FeatureStatusSchema })), feature: RefSchema, status: FeatureStatusSchema, mark: MarkSchema.nullable(), before: LineSchema.nullable(),
});
export type BehaviourRow = z.infer<typeof BehaviourRowSchema>;

/** What a proposal changes on one page. */
export const ChangedPageSchema = z.strictObject({
  kind: z.enum(["Overview", "Feature", "Contract", "Part"]),
  title: z.string(),
  /** Null for a page that is removed, because nobody can open it. */
  to: z.string().nullable(),
  mark: MarkSchema,
  /** How much changes, such as "1 changed step, 2 new behaviours", or what a new or removed page holds, such as "4 behaviours". */
  counts: z.string(),
  /** What is still not clear, and a page that is too long. */
  notes: z.array(z.string()),
  diagram: DiagramViewSchema.nullable(),
  groups: z.array(z.strictObject({ title: z.string(), items: z.array(z.strictObject({ mark: MarkSchema, text: LineSchema, before: LineSchema.nullable() })) })),
});
export type ChangedPage = z.infer<typeof ChangedPageSchema>;

/** What a proposal does to the words of the project. `before` is the earlier meaning, or the earlier words to avoid. */
export const GlossarySchema = z.strictObject({
  words: z.array(z.strictObject({ word: z.string(), means: z.string(), mark: MarkSchema, before: z.string().nullable() })),
  preferred: z.array(z.strictObject({ write: z.string(), insteadOf: z.array(z.string()), mark: MarkSchema, before: z.array(z.string()).nullable() })),
});
export type Glossary = z.infer<typeof GlossarySchema>;

/** What a person can press an extra answer on. `text` says what it is, and `isOn` whether the answer was given. */
export const SubjectSchema = z.strictObject({ about: z.string(), says: SaysSchema, text: z.string(), isOn: z.boolean() });
export type Subject = z.infer<typeof SubjectSchema>;

const StepSchema = z.strictObject({
  name: z.enum(["Proposal", "Your decision", "Plan", "Build", "Complete"]),
  /** With "failed", a task has failed, and the request can't be completed. */
  state: z.enum(["done", "current", "next", "not needed", "stopped", "failed"]),
});
/** What the agents have used, estimated from list prices, and the limit. With `isPlan`, a plan covers it. */
const CostSchema = z.strictObject({ usd: z.number(), limitUsd: z.number().nullable(), isPlan: z.boolean() });
const KeptAnswerSchema = z.strictObject({ question: z.string(), choice: z.string() });

/** What an agent said that it does, in one line. */
export const ReportSchema = z.strictObject({ at: z.iso.datetime(), text: z.string() });
export type Report = z.infer<typeof ReportSchema>;
/** Something that the runner carries out now, and its last reports, the oldest first. It is kept in memory only. */
export type LiveWork = { effect: Effect; since: string; reports: Report[] };

/** An agent that works now, or work of Maket that takes long. */
export const AgentRowSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  /** Which attempt or review this is, or null. */
  detail: z.string().nullable(),
  isAgent: z.boolean(),
  since: z.iso.datetime(),
  /** The oldest first. The last one is what the agent does now. */
  reports: z.array(ReportSchema),
  /** Why the last attempt failed. */
  reasons: z.array(z.string()),
});
export type AgentRow = z.infer<typeof AgentRowSchema>;
/** What works now. Maket stops an agent after `limitMinutes`. */
export const AgentsViewSchema = z.strictObject({ rows: z.array(AgentRowSchema), limitMinutes: z.number() });
export type AgentsView = z.infer<typeof AgentsViewSchema>;

const GuideStateSchema = z.enum(["Checked", "Not checked"]);

/** How to operate the product. `note` says what Maket has checked, and `folder` is the command that leads to the project. The steps are numbered through all chapters. */
export const GuideViewSchema = z.strictObject({
  kind: z.literal("Guide"), title: z.string(), project: z.string(), intro: z.string(), warning: z.string().nullable(), state: GuideStateSchema, note: z.string(), folder: z.string(), file: z.string(),
  chapters: z.array(z.strictObject({
    title: z.string(),
    steps: z.array(z.strictObject({
      number: z.int(), text: z.string(), run: z.string().nullable(), expect: z.string().nullable(), stays: z.boolean(), look: z.enum(["Checked", "Only a person can do this", "Not checked"]),
    })),
  })),
  configure: GuideResultSchema.shape.configure, problems: GuideResultSchema.shape.problems, temporary: GuidePageSchema.shape.temporary,
});
export type GuideView = z.infer<typeof GuideViewSchema>;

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
    /** The name of its source document, or null. */
    source: z.string().nullable(),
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
  agents: AgentsViewSchema,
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
      subject: SubjectSchema,
    })),
    approval: z.strictObject({
      counts: z.string(),
      /** `origin` says where a decision comes from, or null for one that is removed. `subject` is null when the agent did not make it itself. */
      decisions: z.array(z.strictObject({ title: z.string(), mark: MarkSchema, text: z.array(TextBlockSchema), origin: z.string().nullable(), subject: SubjectSchema.nullable() })),
      subject: SubjectSchema,
      breaks: z.array(z.strictObject({ contract: z.string(), users: z.array(z.string()) })),
      /** What the proposal does with each entry of the source document, or null without one. */
      coverage: z.strictObject({
        included: z.array(CoverageRowSchema), later: z.array(CoverageRowSchema), dropped: z.array(CoverageRowSchema), notRequired: z.array(CoverageRowSchema),
      }).nullable(),
    }).nullable(),
    /** Every page that the proposal changes. A changed decision is under `approval`. */
    pages: z.array(ChangedPageSchema),
    /** Null when no word changes. */
    glossary: GlossarySchema.nullable(),
    /** What is not clear on a page that is not in this list. */
    unclear: z.array(z.string()),
    /** What the owner asked about this proposal, the oldest first. `answer` is null while an agent writes it, and when no agent could answer. */
    asked: z.array(z.strictObject({ number: z.int(), text: z.string(), state: OwnerQuestionSchema.shape.state, answer: z.array(TextBlockSchema).nullable() })),
    /** What to know before a text is sent. */
    note: z.string().nullable(),
  }).nullable(),
  /**
   * What waits until the owner says "try again". `effect` says what happens then. `other` is a second answer that the item accepts.
   * `guide` is there for a guide that does not work: the step that failed, what Maket saw there, and why each earlier attempt failed.
   */
  retries: z.array(z.strictObject({
    item: z.string(), title: z.string(), text: z.string(), reasons: z.array(z.string()), effect: z.string(), wayOut: z.string().nullable(), subject: SubjectSchema,
    other: z.strictObject({ answer: z.string(), label: z.string(), effect: z.string() }).nullable(),
    guide: z.strictObject({
      step: z.strictObject({ number: z.int(), text: z.string(), run: z.string().nullable(), expect: z.string().nullable() }).nullable(),
      saw: z.string().nullable(), earlier: z.array(z.strictObject({ attempt: z.int(), reason: z.string() })),
    }).nullable(),
  })),
  /** The spending limit is reached, and the agents wait for a higher one. */
  raise: z.strictObject({ usedUsd: z.number(), limitUsd: z.number(), proposedUsd: z.number() }).nullable(),
  /** The tasks that Maket does not try again, with why each attempt failed, and the tasks that wait for them. */
  failed: z.array(z.strictObject({
    id: z.string(), title: z.string(), attempts: z.array(z.strictObject({ attempt: z.int(), reasons: z.array(z.string()) })), waiting: z.array(z.string()),
  })),
  /** What agents decided themselves in the active request, or in the last one: first in the proposal, and then in the tasks. */
  decidedAlone: z.array(z.strictObject({ title: z.string(), why: z.array(TextBlockSchema), who: z.string(), subject: SubjectSchema })),
  structure: StructureSchema,
  temporary: z.array(TemporarySchema),
  /** The version of the features and contracts, as a sentence, when it is that of a proposal that is not ready or will be replaced. */
  version: z.string().nullable(),
  /** Every feature page that has no detail pages, or that has steps. */
  features: z.array(FeatureRowSchema),
  contracts: z.array(ContractRowSchema),
  /** Why the description can't be read. */
  problems: z.array(z.string()),
  /** The parts whose imports the last merge could not check. */
  notChecked: z.array(z.string()),
  /** The guide for operating the product, or null when there is none. */
  guide: z.strictObject({ title: z.string(), state: GuideStateSchema, file: z.string() }).nullable(),
  /** Complete commands that a shell can run. */
  commands: z.strictObject({ request: z.string(), deleteRunData: z.string() }),
});
export type Dashboard = z.infer<typeof DashboardSchema>;

/** What every page has. While a proposal is not saved, `mark` says what it does to the page, and `notice` which version is shown. `file` is its path in the project. */
const common = { title: z.string(), project: z.string(), mark: MarkSchema.nullable(), notice: z.string().nullable(), text: z.array(TextBlockSchema), file: z.string() };

/** The content of one page of the description. */
export const PageViewSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("Overview"), ...common,
    rules: z.array(LineSchema), features: z.array(FeatureRowSchema), parts: z.array(RefSchema), contracts: z.array(ContractRowSchema),
    decisions: z.array(z.strictObject({ title: z.string(), text: z.array(TextBlockSchema) })),
  }),
  z.strictObject({
    kind: z.literal("Feature"), ...common,
    status: FeatureStatusSchema.nullable(), parent: RefSchema.nullable(), details: z.array(FeatureRowSchema), diagram: DiagramViewSchema.nullable(),
    rules: z.array(LineSchema), behaviours: z.array(BehaviourRowSchema), temporary: z.array(TemporarySchema), contracts: z.array(ContractRowSchema),
  }),
  z.strictObject({
    kind: z.literal("Contract"), ...common,
    provider: RefSchema.nullable(), users: z.array(RefSchema), structure: StructureSchema, diagram: DiagramViewSchema.nullable(),
    /** `sends` is null for an example that is not a request with its response. */
    examples: z.array(z.strictObject({ title: z.string(), sends: z.string().nullable(), answers: z.string() })),
    schema: z.string(), features: z.array(FeatureRowSchema),
  }),
  z.strictObject({
    kind: z.literal("Part"), ...common,
    status: PartStatusSchema, words: z.string(), parent: RefSchema.nullable(), rules: z.array(LineSchema), behaviours: z.array(BehaviourRowSchema),
    contracts: z.array(ContractRowSchema), modules: ModulesViewSchema.nullable(), stack: z.string(), paths: z.array(z.string()),
    /** Whether Maket checks the imports, as a sentence. */
    imports: z.string(),
  }),
]);
export type PageView = z.infer<typeof PageViewSchema>;

export const TraceLineSchema = z.strictObject({ seq: z.int(), at: z.iso.datetime(), depth: z.int(), text: z.string() });
export type TraceLine = z.infer<typeof TraceLineSchema>;

/** The numbers since the run data of the project began. */
export const HealthSchema = z.strictObject({
  requests: z.int(),
  mergedTasks: z.int(),
  /** The tasks that were merged at the first attempt. */
  firstTime: z.int(),
  /** Null before the first task was merged, as is the time. */
  tokensPerMergedTask: z.number().nullable(),
  workedMsPerMergedTask: z.number().nullable(),
  tokensByRole: z.record(RoleSchema, z.number()),
  workedMs: z.number(),
  stoodStillMs: z.number(),
  /** The part of the time that stood still in which only the owner could help. */
  waitingForOwnerMs: z.number(),
  /** The reviews that gave a result, and their latest findings, the newest first. */
  reviews: z.strictObject({ all: z.int(), refused: z.int(), findings: z.array(z.string()) }),
  /** The extra answers of the owner that were not taken back, of all requests, the newest first. */
  feedback: z.array(z.strictObject({ says: z.string(), about: z.string(), request: z.string() })),
});
export type Health = z.infer<typeof HealthSchema>;

/** What the owner and the agents wrote about the last request, the oldest first. */
export const ConversationViewSchema = z.strictObject({
  kind: z.literal("Conversation"),
  project: z.string(),
  request: z.strictObject({ id: z.string(), title: z.string() }),
  /** Whether a proposal waits, so that the owner can decide or ask a question. */
  canDecide: z.boolean(),
  entries: z.array(z.strictObject({
    at: z.iso.datetime(),
    who: z.enum(["You", "Agent", "Maket"]),
    title: z.string(),
    /** A text of the owner stands here as it was typed. */
    text: z.array(TextBlockSchema),
    items: z.array(z.string()),
    /** What Maket says about the entry. */
    notes: z.array(LineSchema),
    /** A long text that is shown on demand. */
    more: z.strictObject({ label: z.string(), text: z.string() }).nullable(),
  })),
});
export type ConversationView = z.infer<typeof ConversationViewSchema>;

/** What became of the source document of the last request. `title` is its name, and `folder` holds it in the project. Without a valid proposal there are no rows. */
export const CoverageViewSchema = z.strictObject({ kind: z.literal("Coverage"), project: z.string(), title: z.string(), folder: z.string(), rows: z.array(CoverageRowSchema) });
export type CoverageView = z.infer<typeof CoverageViewSchema>;

/** What the contract local-api describes: the answers for the Build Dashboard, for one page, about the health of the run, for the conversation, for the coverage, about the agents and for the guide. */
export const LocalApiSchema = z.union([DashboardSchema, PageViewSchema, HealthSchema, ConversationViewSchema, CoverageViewSchema, AgentsViewSchema, GuideViewSchema]);
