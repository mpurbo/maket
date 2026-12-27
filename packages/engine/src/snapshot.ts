import type { Snapshot } from "@maket/contracts";
import { waitOf } from "./state.ts";
import type { State } from "./state.ts";

/** What the rest of Maket may see of the state. */
export const snapshot = (s: State): Snapshot => ({
  change: s.change === null ? null : { ...s.change, phase: s.phase },
  round: s.round,
  decisions: s.decisions,
  proposal: s.proposal === null ? null : { number: s.proposal.number, changes: s.proposal.changes, items: s.proposal.items },
  stopped: s.stopped,
  tasks: s.tasks.map(({ id, title, part, behaviours, needs, status, attempts, notes }) => ({ id, title, part, behaviours, needs, status, attempts, notes })),
  items: s.items,
  proven: s.proven,
  standIns: s.standIns,
  structure: s.structure,
  lookedAt: s.lookedAt,
  tokens: s.tokens,
  wait: waitOf(s),
  isWorking: s.pending.some((e) => e.kind !== "wait-for-harness" && e.kind !== "notify"),
  cost: { usd: s.costUsd, limitUsd: s.limitUsd },
});
