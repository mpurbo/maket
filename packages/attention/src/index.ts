import { matchesGlob } from "node:path/posix";
import type { NewItem, Question, StandIn, StructuralChange, SystemPage } from "@maket/contracts";

const words: Record<StructuralChange["kind"], string> = {
  "part-added": "New part",
  "part-removed": "Removed part",
  "contract-added": "New contract",
  "contract-removed": "Removed contract",
  "contract-changed": "Changed contract",
  "decision-changed": "Changed decision",
};

const line = (c: StructuralChange): string => `- ${words[c.kind]}: ${c.id}${c.breaks ? " (this breaks what uses it now)" : ""}`;

const question = (q: Question): NewItem =>
  ({ id: `question:${q.id}`, kind: "question", text: q.text, options: q.options, recommendation: q.recommendation, blocks: true });

const approval = (changes: StructuralChange[]): NewItem => ({
  id: "approval:structure",
  kind: "approval",
  text: ["This change alters the structure of the system:", ...changes.map(line)].join("\n"),
  options: ["approve", "change it"],
  recommendation: null,
  blocks: true,
});

/** What the owner must answer before the run starts. The run waits only for these items. */
export const itemsBeforeRun = (questions: Question[], changes: StructuralChange[]): NewItem[] =>
  [...questions.map(question), ...(changes.length === 0 ? [] : [approval(changes)])];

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
  text: `A stand-in is used instead of ${s.insteadOf}. To replace it: ${s.todo}`,
  options: [],
  recommendation: null,
  blocks: false,
});
