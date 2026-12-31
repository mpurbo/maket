import type { Dashboard, ProposedDecision, Says, Snapshot, Subject } from "@maket/contracts";
import { readText } from "./text.ts";

// Where a decision comes from, and what the owner can give an extra answer to.

/** The words of the two extra answers. The Build Dashboard has the same words on its buttons. */
export const SAYS: Record<Says, string> = { "not-needed": "You didn't need to tell me", "should-have-told": "You should have told me" };

export const subject = (s: Snapshot, about: string, says: Says, text: string): Subject => ({ about, says, text, isOn: s.feedback.some((f) => f.about === about) });

type Asked = { text: string; choice: string | null };

/** A question of this request, and what the owner chose. `choice` is null while it waits. */
const askedWith = (s: Snapshot, id: string): Asked | null => {
  const item = s.items.find((i) => i.id === `question:${id}`);
  if (item !== undefined) return { text: item.text, choice: item.answer };
  // A later proposal does not ask it again, and the last answer counts.
  const last = s.decisions.flatMap((d) => d.answers).filter((a) => a.question === id).at(-1);
  return last === undefined ? null : { text: last.text, choice: last.choice };
};

/** Who made a decision. A question that nobody asked can't have led to it, so the agent made it. */
const sourceOf = (s: Snapshot, { from, question }: ProposedDecision): "request" | "agent" | Asked => {
  if (from !== "answer") return from;
  return (question === null ? null : askedWith(s, question)) ?? "agent";
};

const aboutDecision = (s: Snapshot, proposal: number, { id, title }: Pick<ProposedDecision, "id" | "title">): Subject =>
  subject(s, `proposal:${proposal}:decision:${id}`, "should-have-told", `Decision: ${title}`);

/** Where a new or changed decision of the proposal that waits comes from. A proposal of an earlier version of Maket does not say it, so the agent made it. */
export const originOf = (s: Snapshot, { id, title }: Pick<ProposedDecision, "id" | "title">): { origin: string; subject: Subject | null } => {
  const { number, decisions } = s.proposal!;
  const source = sourceOf(s, decisions.find((d) => d.id === id) ?? { id, title, text: "", from: "agent", question: null });
  const from = (words: string): string => `Where it comes from: ${words}.`;
  if (source === "agent") return { origin: from("the agent decided this itself"), subject: aboutDecision(s, number, { id, title }) };
  if (source === "request") return { origin: from("your request"), subject: null };
  const { text, choice } = source;
  return { origin: from(choice === null ? `the recommended answer to “${text}”` : `your answer “${choice}” to “${text}”`), subject: null };
};

/** What agents decided themselves: first in the proposal that is saved, and then in the tasks. The work of a failed task is not in the product. */
export const decidedAlone = (s: Snapshot): Dashboard["decidedAlone"] => [
  ...s.decided.filter((d) => sourceOf(s, d) === "agent").map((d) => ({
    title: d.title, why: readText(d.text, `decisions/${d.id}.md`), who: `Decided in proposal ${s.round}`, subject: aboutDecision(s, s.round, d),
  })),
  ...s.tasks.filter((t) => t.status !== "set-aside").flatMap((t) => t.decisions.map(({ what, why }, i) => ({
    title: what, why: readText(why, "system.md"), who: `Decided by the agent of “${t.title}”`, subject: subject(s, `task:${t.id}:${t.attempts}:${i}`, "should-have-told", `Decision: ${what}`),
  }))),
];

/** Everything that the dashboard shows and that the owner can give an extra answer to. */
export const subjects = ({ decision, retries, decidedAlone: alone }: Dashboard): Subject[] => [
  ...(decision?.questions ?? []).map((q) => q.subject),
  ...(decision === null || decision.approval === null ? [] : [decision.approval.subject, ...decision.approval.decisions.flatMap((d) => d.subject ?? [])]),
  ...retries.map((r) => r.subject),
  ...alone.map((d) => d.subject),
];
