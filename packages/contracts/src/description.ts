import { z } from "zod";

/** Path below maket/description -> text. */
export const FilesSchema = z.record(z.string(), z.string());
export type Files = z.infer<typeof FilesSchema>;

export const ProblemSchema = z.strictObject({ where: z.string(), what: z.string() });
export type Problem = z.infer<typeof ProblemSchema>;

export const RuleSchema = z.strictObject({ id: z.string(), text: z.string() });
export type Rule = z.infer<typeof RuleSchema>;

/** Each part has its own test. No part means all parts together, end to end. */
export const BehaviourSchema = z.strictObject({ id: z.string(), parts: z.array(z.string()), text: z.string() });
export type Behaviour = z.infer<typeof BehaviourSchema>;

export const CommandsSchema = z.strictObject({ test: z.string(), check: z.string().nullable() });
export type Commands = z.infer<typeof CommandsSchema>;

export const EndToEndSchema = z.strictObject({ paths: z.array(z.string()), tests: z.array(z.string()), commands: CommandsSchema });
export type EndToEnd = z.infer<typeof EndToEndSchema>;

export const SystemPageSchema = z.strictObject({
  title: z.string(),
  purpose: z.string(),
  rules: z.array(RuleSchema),
  risks: z.array(z.strictObject({ area: z.string(), paths: z.array(z.string()) })),
  endToEnd: EndToEndSchema.nullable(),
  body: z.string(),
});
export type SystemPage = z.infer<typeof SystemPageSchema>;

/** `from` acts, and `to` receives. When both are the same, it acts alone. `back` leads to an earlier step instead. */
export const SequenceStepSchema = z.strictObject({
  id: z.string(), text: z.string(), from: z.string().exactOptional(), to: z.string().exactOptional(), back: z.string().exactOptional(),
});
export type SequenceStep = z.infer<typeof SequenceStepSchema>;

/** A step with `no` is a question. `yes` and `next` may be left out: they then lead to the following step of the list. */
export const FlowStepSchema = z.strictObject({
  id: z.string(), text: z.string(), next: z.string().exactOptional(), yes: z.string().exactOptional(), no: z.string().exactOptional(),
  end: z.enum(["complete", "failed"]).exactOptional(),
});
export type FlowStep = z.infer<typeof FlowStepSchema>;

/** What happens, step by step, from which a diagram is drawn. `outside` names who acts but is not a part of the project, such as "You". */
export const StepsSchema = z.discriminatedUnion("diagram", [
  z.strictObject({ diagram: z.literal("sequence"), outside: z.array(z.string()), list: z.array(SequenceStepSchema) }),
  z.strictObject({ diagram: z.literal("flow"), list: z.array(FlowStepSchema) }),
]);
export type Steps = z.infer<typeof StepsSchema>;

export const FeaturePageSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  parent: z.string().nullable(),
  contracts: z.array(z.string()),
  rules: z.array(RuleSchema),
  behaviours: z.array(BehaviourSchema),
  steps: StepsSchema.exactOptional(),
  body: z.string(),
});
export type FeaturePage = z.infer<typeof FeaturePageSchema>;

export const PartPageSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  parent: z.string().nullable(),
  stack: z.string(),
  /** The repository that holds the code. Maket works with one, and the field is there so that it can work with more later. */
  repo: z.string().exactOptional(),
  paths: z.array(z.string()),
  tests: z.array(z.string()),
  uses: z.array(z.string()),
  commands: CommandsSchema,
  rules: z.array(RuleSchema),
  body: z.string(),
});
export type PartPage = z.infer<typeof PartPageSchema>;

export const ContractPageSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  producer: z.string().nullable(),
  consumers: z.array(z.string()),
  stability: z.enum(["internal", "deployed", "external"]),
  steps: StepsSchema.exactOptional(),
  schema: z.unknown(),
  examples: z.array(z.strictObject({ name: z.string(), value: z.unknown() })),
  body: z.string(),
});
export type ContractPage = z.infer<typeof ContractPageSchema>;

/** `about` holds the ids of parts, contracts and features. Each task that works on one of them gets the decision. */
export const DecisionPageSchema = z.strictObject({ id: z.string(), title: z.string(), about: z.array(z.string()).exactOptional(), body: z.string() });
export type DecisionPage = z.infer<typeof DecisionPageSchema>;

/** The project's own words with their meaning, and the words that are written in place of others. */
export const WordsSchema = z.strictObject({
  own: z.array(z.strictObject({ word: z.string(), means: z.string() })),
  preferred: z.array(z.strictObject({ write: z.string(), insteadOf: z.array(z.string()) })),
});
export type Words = z.infer<typeof WordsSchema>;

/** `run` is a command in the folder of the project. `expect` is a text in its output. `stays`: it keeps running, and `expect` says that it is ready. `person`: Maket does not run it. */
export const GuideStepSchema = z.strictObject({
  text: z.string(), run: z.string().exactOptional(), expect: z.string().exactOptional(), stays: z.literal(true).exactOptional(), person: z.literal(true).exactOptional(),
});
export type GuideStep = z.infer<typeof GuideStepSchema>;

/** How to operate the product, as an agent writes it. The steps of the three chapters are carried out in this order. */
export const GuideResultSchema = z.strictObject({
  title: z.string(), intro: z.string(), start: z.array(GuideStepSchema), test: z.array(GuideStepSchema), stop: z.array(GuideStepSchema),
  /** `without` says what counts when the variable is not set. */
  configure: z.array(z.strictObject({ variable: z.string(), meaning: z.string(), without: z.string() })),
  problems: z.array(z.strictObject({ see: z.string(), do: z.string() })),
});
export type GuideResult = z.infer<typeof GuideResultSchema>;

/** What Maket saw when it ran the steps. `step` counts through all chapters, from 1. It is null when no agent could write a guide. */
export const GuideCheckSchema = z.discriminatedUnion("passed", [
  z.strictObject({ at: z.iso.datetime(), passed: z.literal(true) }),
  z.strictObject({ at: z.iso.datetime(), passed: z.literal(false), step: z.int().nullable(), saw: z.string() }),
]);
export type GuideCheck = z.infer<typeof GuideCheckSchema>;

/** The guide with what Maket adds to it. `warning` says that agents wrote the programs. */
export const GuidePageSchema = GuideResultSchema.extend({
  checked: GuideCheckSchema.nullable(), temporary: z.array(z.strictObject({ title: z.string(), effect: z.string().nullable(), todo: z.string() })), warning: z.boolean(),
});
export type GuidePage = z.infer<typeof GuidePageSchema>;

/** What stands above a guide with a warning, in its file and on the Build Dashboard. */
export const GUIDE_WARNING = "Agents wrote the programs of this product. In your own account, they can read, change and send your files. Decide in which account you follow this guide. README.md says what each account risks.";

/** The chapters with steps, in the order in which they are carried out. */
export const GUIDE_CHAPTERS = [{ key: "start", title: "Start" }, { key: "test", title: "Check that it works" }, { key: "stop", title: "Stop" }] as const;

export const DescriptionSchema = z.strictObject({
  system: SystemPageSchema,
  features: z.array(FeaturePageSchema),
  parts: z.array(PartPageSchema),
  contracts: z.array(ContractPageSchema),
  decisions: z.array(DecisionPageSchema),
  /** Both lists are empty when words.yaml is missing. */
  words: WordsSchema,
  /** Left out when there is none, and when it can't be read. */
  guide: GuidePageSchema.exactOptional(),
});
export type Description = z.infer<typeof DescriptionSchema>;

export const StructuralChangeSchema = z.strictObject({
  kind: z.enum(["part-added", "part-removed", "contract-added", "contract-removed", "contract-changed", "decision-changed"]),
  id: z.string(),
  breaks: z.boolean(),
});
export type StructuralChange = z.infer<typeof StructuralChangeSchema>;

export type Result<T> = { ok: true; value: T } | { ok: false; problems: Problem[] };
