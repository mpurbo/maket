import { z } from "zod";

/** Path below maket/description -> text. */
export const FilesSchema = z.record(z.string(), z.string());
export type Files = z.infer<typeof FilesSchema>;

export const ProblemSchema = z.strictObject({ where: z.string(), what: z.string() });
export type Problem = z.infer<typeof ProblemSchema>;

export const RuleSchema = z.strictObject({ id: z.string(), text: z.string() });
export type Rule = z.infer<typeof RuleSchema>;

/** `part: null` marks an end-to-end behaviour. */
export const BehaviourSchema = z.strictObject({ id: z.string(), part: z.string().nullable(), text: z.string() });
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

export const DescriptionSchema = z.strictObject({
  system: SystemPageSchema,
  features: z.array(FeaturePageSchema),
  parts: z.array(PartPageSchema),
  contracts: z.array(ContractPageSchema),
  decisions: z.array(DecisionPageSchema),
  /** Both lists are empty when words.yaml is missing. */
  words: WordsSchema,
});
export type Description = z.infer<typeof DescriptionSchema>;

export const StructuralChangeSchema = z.strictObject({
  kind: z.enum(["part-added", "part-removed", "contract-added", "contract-removed", "contract-changed", "decision-changed"]),
  id: z.string(),
  breaks: z.boolean(),
});
export type StructuralChange = z.infer<typeof StructuralChangeSchema>;

export type Result<T> = { ok: true; value: T } | { ok: false; problems: Problem[] };
