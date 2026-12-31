import type { Snapshot } from "@maket/contracts";
import { isRewriting, waitOf } from "./state.ts";
import type { State } from "./state.ts";

const stepOf = (s: State): NonNullable<Snapshot["proposal"]>["step"] => {
  // A reader that waits for its start still counts.
  const isRead = [...s.pending, ...s.held.map((h) => h.request)].some((e) => e.kind === "run-session" && e.role === "read");
  return isRead ? "reading" : isRewriting(s) ? "rewriting" : "ready";
};

/** What the rest of Maket may see of the state. */
export const snapshot = (s: State): Snapshot => ({
  change: s.change === null ? null : { ...s.change, phase: s.phase },
  source: s.source,
  coverage: s.coverage,
  round: s.round,
  decisions: s.decisions,
  ownerQuestions: s.questions,
  proposal: s.proposal === null ? null : { number: s.proposal.number, changes: s.proposal.changes, items: s.proposal.items, unclear: s.proposal.unclear, step: stepOf(s), decisions: s.proposal.decisions },
  decided: s.decided,
  feedback: s.feedback,
  stopped: s.stopped,
  failures: s.failures,
  tasks: s.tasks.map(({ id, title, part, behaviours, needs, status, attempts, notes, earlierNotes, decisions }) => ({ id, title, part, behaviours, needs, status, attempts, notes, earlierNotes, decisions })),
  items: s.items,
  proven: s.proven,
  standIns: s.standIns,
  guide: s.guide.attempts === 0 ? null : { isDone: s.guide.isDone, last: s.guide.last, attempt: s.guide.from, saw: s.guide.saw, reasons: s.guide.reasons },
  structure: s.structure,
  notChecked: s.notChecked,
  lookedAt: s.lookedAt,
  tokens: s.tokens,
  wait: waitOf(s),
  isWorking: s.pending.some((e) => e.kind !== "wait-for-harness" && e.kind !== "notify"),
  cost: { usd: s.costUsd, limitUsd: s.limitUsd },
});
