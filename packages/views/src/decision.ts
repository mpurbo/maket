import type { ContractPage, Dashboard, Item, Snapshot, StructuralChange } from "@maket/contracts";
import { changesOf } from "./changes.ts";
import type { DashboardInput } from "./dashboard.ts";
import { asked, causeOf, isWaiting } from "./request.ts";
import { topOf } from "./status.ts";
import { EXTERNAL } from "./structure.ts";

type Decision = NonNullable<Dashboard["decision"]>;
type Approval = NonNullable<Decision["approval"]>;
type Input = Pick<DashboardInput, "main" | "shown" | "snapshot" | "warnings" | "isSimulated">;

const SIMULATED = "This is the simulated agent. Your text is stored, but it does not change the next proposal.";

/** The words for each kind of change, in the order in which they are counted. */
const COUNTS: [StructuralChange["kind"], string][] = [
  ["part-added", "new part"], ["contract-added", "new contract"], ["contract-changed", "changed contract"],
  ["part-removed", "removed part"], ["contract-removed", "removed contract"], ["decision-changed", "changed decision"],
];

const countsOf = (changes: StructuralChange[]): string => {
  if (changes.length === 0) return "The structure does not change. An approval is needed, because you sent an earlier proposal back.";
  return COUNTS.flatMap(([kind, words]) => {
    const n = changes.filter((c) => c.kind === kind).length;
    return n === 0 ? [] : [`${n} ${words}${n === 1 ? "" : "s"}`];
  }).join(", ");
};

const approvalOf = ({ main, shown, snapshot }: Input): Approval => {
  const changes = snapshot.proposal!.changes;
  const usersOf = (c: ContractPage): string[] => {
    const users = [...new Set(c.consumers.map((id) => topOf(main!, id)))];
    return users.length === 0 ? [EXTERNAL] : users.map((id) => main!.parts.find((p) => p.id === id)?.title ?? id);
  };
  return {
    counts: countsOf(changes),
    decisions: changes.filter((c) => c.kind === "decision-changed").flatMap(({ id }) => {
      const now = shown.decisions.find((d) => d.id === id);
      if (now !== undefined) return [{ title: now.title, text: now.body.trim() }];
      const before = main?.decisions.find((d) => d.id === id);
      return before === undefined ? [] : [{ title: before.title, text: `The proposal removes this decision. It says now:\n\n${before.body.trim()}` }];
    }),
    breaks: changes.filter((c) => c.breaks).flatMap(({ kind, id }) => {
      const before = kind === "contract-changed" || kind === "contract-removed" ? main?.contracts.find((c) => c.id === id) : undefined;
      return before === undefined ? [] : [{ contract: before.title, users: usersOf(before) }];
    }),
  };
};

const reasonOf = (s: Snapshot): string | null => {
  const { number } = s.proposal!;
  const last = s.decisions.at(-1);
  if (number < 2 || last === undefined) return null;
  const cause = causeOf(last);
  return `Proposal ${number} replaces proposal ${last.proposal}. ${cause[0]!.toUpperCase()}${cause.slice(1)}${last.verdict === "changes-requested" ? "" : ", so the agent wrote a new proposal."}`;
};

const questionOf = (i: Item): Decision["questions"][number] => ({
  id: i.id.slice("question:".length), text: i.text, again: i.again ?? null, selected: i.answer,
  choices: i.options.map((name, n) => ({ name, effect: i.effects?.[n] ?? null, isRecommended: name === i.recommendation })),
});

const pagesOf = (i: Input): Pick<Decision, "pages" | "unclear"> => {
  const listed = changesOf(i);
  const elsewhere = i.snapshot.proposal!.unclear.filter((u) => !listed.some((c) => c.file === u.page));
  return { pages: listed.map((c) => c.page), unclear: elsewhere.map((u) => `Not clear in ${u.page}: ${u.text}`) };
};

/** What the owner must decide about the proposal that waits, or null when none waits. */
export const decisionView = (i: Input): Dashboard["decision"] => {
  const { snapshot } = i;
  if (!isWaiting(snapshot)) return null;
  const items = asked(snapshot);
  return {
    request: snapshot.change!.id,
    proposal: snapshot.proposal!.number,
    count: items.length,
    reason: reasonOf(snapshot),
    kept: snapshot.items.flatMap((item) => (item.kept === undefined ? [] : [{ question: item.text, choice: item.kept }])),
    questions: items.filter((item) => item.kind === "question").map(questionOf),
    approval: items.some((item) => item.kind === "approval") ? approvalOf(i) : null,
    ...pagesOf(i),
    note: i.isSimulated ? SIMULATED : null,
  };
};
