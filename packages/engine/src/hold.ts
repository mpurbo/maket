import type { Effect } from "@maket/contracts";
import type { Decided, Step } from "./decide.ts";
import { isPaused, isWaitPending, repeatIn, withoutRepeat } from "./state.ts";
import type { Held, State } from "./state.ts";

/** Why no session may start: Maket waits for the harness, or the owner must say "try again". */
export type Gate = "wait" | "harness" | null;
export const gate = (s: State): Gate => (isWaitPending(s) ? "wait" : isPaused(s) ? "harness" : null);

/** The next id for a step that is carried out again. Within a request, no id is used twice. */
export const repeated = (s: State, id: string): string => `${withoutRepeat(id)}:r${s.repeats + 1}`;

/** The start of a held session. It continues where it stopped, or begins again when it can't be continued. */
const continued = (s: State, h: Held): Effect => {
  const { resume, ...request } = h.request;
  if (h.isNew) return h.request;
  // What was missing stays the reason, because the agent may not have read it yet.
  return { ...request, id: repeated(s, request.id), ...(h.session === null ? {} : { resume: { session: h.session, because: resume?.because ?? "interrupted" } }) };
};

/** While the gate is closed, sessions are held instead of requested. Everything else goes on. */
export const holdBack = (s: State, d: Decided): Decided => (gate(s) === null ? d : {
  events: [...d.events, ...d.effects.flatMap((e) => (e.kind === "run-session" ? [{ kind: "session-held", request: e } as const] : []))],
  effects: d.effects.filter((e) => e.kind !== "run-session"),
});

/** Starts every held session, in the order in which they were held, when the gate is open. */
export const release: Step = (s) => ({
  events: [],
  effects: gate(s) !== null ? [] : s.held.reduce<{ effects: Effect[]; repeats: number }>(({ effects, repeats }, h) => {
    const next = continued({ ...s, repeats }, h);
    return { effects: [...effects, next], repeats: Math.max(repeats, repeatIn(next.id)) };
  }, { effects: [], repeats: s.repeats }).effects,
});
