import type { ContractPage, Dashboard, Item, Mark, Snapshot, StructuralChange } from "@maket/contracts";
import { changesOf, glossaryOf } from "./changes.ts";
import { coverageGroups } from "./coverage.ts";
import type { DashboardInput } from "./dashboard.ts";
import { originOf, subject } from "./origins.ts";
import { asked, causeOf, isWaiting } from "./request.ts";
import { topOf } from "./status.ts";
import { EXTERNAL } from "./structure.ts";
import { readText } from "./text.ts";

type Decision = NonNullable<Dashboard["decision"]>;
type Approval = NonNullable<Decision["approval"]>;
type Input = Pick<DashboardInput, "main" | "shown" | "snapshot" | "required" | "warnings" | "isSimulated">;

const SIMULATED = "This is the simulated agent. Your text is stored, but it does not change the next proposal.";

/** The words for each kind of change, in the order in which they are counted. */
const COUNTS: [StructuralChange["kind"], string][] = [
  ["part-added", "new part"], ["contract-added", "new contract"], ["contract-changed", "changed contract"],
  ["part-removed", "removed part"], ["contract-removed", "removed contract"],
];

/** The structure only says that a decision is another one. Whether it is new or removed follows from both versions. */
const markOfDecision = ({ main, shown }: Pick<Input, "main" | "shown">, id: string): Mark => {
  const [now, before] = [shown, main].map((d) => d?.decisions.some((x) => x.id === id) === true);
  return now === before ? "Changed" : now === true ? "New" : "Removed";
};

const countsOf = (i: Input, changes: StructuralChange[]): string => {
  if (changes.length === 0) {
    const { source, coverage } = i.snapshot;
    return source === null
      ? "The structure does not change. An approval is needed, because you sent an earlier proposal back."
      : `The proposal includes ${coverage?.filter((c) => c.status === "included").length ?? 0} of ${source.entries.length} entries of your source document.`;
  }
  const marks = changes.filter((c) => c.kind === "decision-changed").map((c) => markOfDecision(i, c.id));
  return [
    ...COUNTS.map(([kind, words]) => ({ n: changes.filter((c) => c.kind === kind).length, words })),
    ...(["New", "Changed", "Removed"] as const).map((mark) => ({ n: marks.filter((m) => m === mark).length, words: `${mark.toLowerCase()} decision` })),
  ].flatMap(({ n, words }) => (n === 0 ? [] : [`${n} ${words}${n === 1 ? "" : "s"}`])).join(", ");
};

const approvalOf = (i: Input): Approval => {
  const { main, shown, snapshot } = i;
  const changes = snapshot.proposal!.changes;
  const usersOf = (c: ContractPage): string[] => {
    const users = [...new Set(c.consumers.map((id) => topOf(main!, id)))];
    return users.length === 0 ? [EXTERNAL] : users.map((id) => main!.parts.find((p) => p.id === id)?.title ?? id);
  };
  return {
    counts: countsOf(i, changes),
    decisions: changes.filter((c) => c.kind === "decision-changed").flatMap(({ id }) => {
      const mark = markOfDecision(i, id);
      const page = (mark === "Removed" ? main! : shown).decisions.find((d) => d.id === id);
      if (page === undefined) return [];
      const text = readText(mark === "Removed" ? `The proposal removes this decision. It says now:\n\n${page.body}` : page.body, `decisions/${id}.md`);
      return [{ title: page.title, mark, text, ...(mark === "Removed" ? { origin: null, subject: null } : originOf(snapshot, page)) }];
    }),
    breaks: changes.filter((c) => c.breaks).flatMap(({ kind, id }) => {
      const before = kind === "contract-changed" || kind === "contract-removed" ? main?.contracts.find((c) => c.id === id) : undefined;
      return before === undefined ? [] : [{ contract: before.title, users: usersOf(before) }];
    }),
    coverage: coverageGroups(i),
    subject: subject(snapshot, `proposal:${snapshot.proposal!.number}:approval`, "not-needed", `Approval of proposal ${snapshot.proposal!.number}`),
  };
};

const reasonOf = (s: Snapshot): string | null => {
  const { number } = s.proposal!;
  const last = s.decisions.at(-1);
  if (number < 2 || last === undefined) return null;
  const cause = causeOf(last);
  return `Proposal ${number} replaces proposal ${last.proposal}. ${cause[0]!.toUpperCase()}${cause.slice(1)}${last.verdict === "changes-requested" ? "" : ", so the agent wrote a new proposal."}`;
};

const questionOf = (s: Snapshot, i: Item): Decision["questions"][number] => ({
  id: i.id.slice("question:".length), text: i.text, again: i.again ?? null, selected: i.answer,
  choices: i.options.map((name, n) => ({ name, effect: i.effects?.[n] ?? null, isRecommended: name === i.recommendation })),
  subject: subject(s, `proposal:${s.proposal!.number}:${i.id}`, "not-needed", `Question: ${i.text}`),
});

const pagesOf = (i: Input): Pick<Decision, "pages" | "glossary" | "unclear"> => {
  const listed = changesOf(i);
  const elsewhere = i.snapshot.proposal!.unclear.filter((u) => !listed.some((c) => c.file === u.page));
  return { pages: listed.map((c) => c.page), glossary: glossaryOf(i), unclear: elsewhere.map((u) => `Not clear in ${u.page}: ${u.text}`) };
};

/** What the owner asked about the proposal that waits. A link in an answer is read as one on the overview. */
const askedAbout = ({ proposal, ownerQuestions }: Snapshot): Decision["asked"] => ownerQuestions.filter((q) => q.proposal === proposal!.number)
  .map(({ number, text, state, answer }) => ({ number, text, state, answer: answer === null ? null : readText(answer, "system.md") }));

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
    questions: items.filter((item) => item.kind === "question").map((item) => questionOf(snapshot, item)),
    approval: items.some((item) => item.kind === "approval") ? approvalOf(i) : null,
    ...pagesOf(i),
    asked: askedAbout(snapshot),
    note: i.isSimulated ? SIMULATED : null,
  };
};
