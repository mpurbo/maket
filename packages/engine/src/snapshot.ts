import type { Snapshot } from "@maket/contracts";
import type { State } from "./state.ts";

/** What the rest of Maket may see of the state. */
export const snapshot = (s: State): Snapshot => ({
  change: s.change === null ? null : { ...s.change, phase: s.phase },
  tasks: s.tasks.map(({ id, title, part, behaviours, status, attempts, notes }) => ({ id, title, part, behaviours, status, attempts, notes })),
  items: s.items,
  proven: s.proven,
  standIns: s.standIns,
  structure: s.structure,
  lookedAt: s.lookedAt,
  tokens: s.tokens,
});
