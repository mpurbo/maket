import { matchesGlob } from "node:path/posix";
import type { NewItem, OwnerDecision, Question, StandIn, StructuralChange, SystemPage } from "@maket/contracts";

const words: Record<StructuralChange["kind"], string> = {
  "part-added": "New part",
  "part-removed": "Removed part",
  "contract-added": "New contract",
  "contract-removed": "Removed contract",
  "contract-changed": "Changed contract",
  "decision-changed": "Changed decision",
};

const line = (c: StructuralChange): string => `- ${words[c.kind]}: ${c.id}${c.breaks ? " (this breaks what uses it now)" : ""}`;

/** What an earlier decision means for a question: its answer still counts, or it is asked again for a reason. */
const earlier = (q: Question, decisions: OwnerDecision[]): Pick<NewItem, "kept"> | Pick<NewItem, "again"> => {
  const d = decisions.findLast((one) => one.open.includes(q.id) || one.answers.some((a) => a.question === q.id));
  if (d === undefined) return {};
  const answer = d.answers.find((a) => a.question === q.id);
  if (answer === undefined) return { again: `You did not answer it for proposal ${d.proposal}.` };
  if (answer.text !== q.text) return { again: `The question has changed since you answered it for proposal ${d.proposal}.` };
  return q.options.includes(answer.choice) ? { kept: answer.choice } : { again: `Your answer "${answer.choice}" is no longer one of the choices.` };
};

const question = (q: Question, decisions: OwnerDecision[]): NewItem => {
  const before = earlier(q, decisions);
  return { id: `question:${q.id}`, kind: "question", text: q.text, options: q.options, recommendation: q.recommendation, blocks: !("kept" in before), ...(q.effects === undefined ? {} : { effects: q.effects }), ...before };
};

/** How many entries of a source document a proposal includes. */
export type InSource = { included: number; all: number };

const withoutChanges = (source: InSource | null): string => (source === null
  ? "The structure does not change. An approval is needed, because you sent an earlier proposal back."
  : `The proposal includes ${source.included} of ${source.all} entries of your source document.`);

const approval = (changes: StructuralChange[], source: InSource | null): NewItem => ({
  id: "approval:structure",
  kind: "approval",
  text: changes.length === 0
    ? withoutChanges(source)
    : ["The proposal changes the structure of the system:", ...changes.map(line)].join("\n"),
  options: ["approve", "change it"],
  recommendation: null,
  blocks: true,
});

/**
 * What the owner must answer before the run starts. The run waits only for the items that block.
 * `decisions` holds what the owner decided about the earlier proposals of the same request.
 * A proposal that was sent back, or that has a source document, is never built without an approval, also when the structure stays as it is.
 */
export const itemsBeforeRun = (questions: Question[], changes: StructuralChange[], decisions: OwnerDecision[] = [], source: InSource | null = null): NewItem[] => {
  const wasSentBack = decisions.some((d) => d.verdict === "changes-requested" || d.hadApproval);
  return [...questions.map((q) => question(q, decisions)), ...(changes.length === 0 && !wasSentBack && source === null ? [] : [approval(changes, source)])];
};

// matchesGlob never lets ** match a name that starts with a dot, but .env is a file that risks are about.
const showDots = (path: string): string => path.replace(/(^|[/{,])\./g, "$1\u0001");

const matches = (path: string, pattern: string): boolean => path === pattern || matchesGlob(showDots(path), showDots(pattern));

/** The risk areas that these changed files touch. */
export const riskAreas = (risks: SystemPage["risks"], changedPaths: string[]): string[] =>
  [...new Set(risks.filter((r) => changedPaths.some((path) => r.paths.some((pattern) => matches(path, pattern)))).map((r) => r.area))];

/** A stand-in needs a person at some point, but the run continues. */
export const standInItem = (s: StandIn): NewItem => ({
  id: `stand-in:${s.id}`,
  kind: "stand-in",
  text: `Temporary solution: ${s.title ?? `used instead of ${s.insteadOf}`}. To replace it: ${s.todo}`,
  options: [],
  recommendation: null,
  blocks: false,
});
