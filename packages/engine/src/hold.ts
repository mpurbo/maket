import type { Effect, EventData, Role } from "@maket/contracts";
import type { Decided, Step } from "./decide.ts";
import { apply, isOfEarlierChange, isPaused, isWaitPending, withoutRepeat } from "./state.ts";
import type { Held, Session, State } from "./state.ts";

/** Below this part of the limit, no session starts. It could not do much. */
const SMALLEST_PART = 0.05;

/** What is neither used nor reserved for a session that runs. Null without a limit. */
const freeUsd = (s: State): number | null =>
  (s.limitUsd === null ? null : s.limitUsd - s.costUsd - s.pending.reduce((sum, e) => sum + (e.kind === "run-session" && !isOfEarlierChange(s, e) ? e.budgetUsd ?? 0 : 0), 0));

/** The agents beside which nothing else runs. */
const ALONE: readonly Role[] = ["shape", "read", "plan", "guide"];

/** The most that a session which starts now may cost. A task and an answer leave half, because something else can run beside them. */
export const share = (s: State, role: Role): number | null => {
  const free = freeUsd(s);
  return free === null || ALONE.includes(role) ? free : free / 2;
};

/** Why no session may start: Maket waits for the harness, the owner must say "try again", or the spending limit is reached. */
export type Gate = "wait" | "harness" | "budget" | null;
export const gate = (s: State): Gate => {
  if (isWaitPending(s)) return "wait";
  if (isPaused(s)) return "harness";
  const free = freeUsd(s);
  return free !== null && free < s.limitUsd! * SMALLEST_PART ? "budget" : null;
};

/** The next id for a step that is carried out again. Within a request, no id is used twice. */
export const repeated = (s: State, id: string): string => `${withoutRepeat(id)}:r${s.repeats + 1}`;

/** The start of a held session. It continues where it stopped, or begins again when it can't be continued. */
const continued = (s: State, h: Held): Session => {
  const { resume, ...request } = h.request;
  if (h.isNew) return h.request;
  // What was missing stays the reason, because the agent may not have read it yet.
  return { ...request, id: repeated(s, request.id), ...(h.session === null ? {} : { resume: { session: h.session, because: resume?.because ?? "interrupted" } }) };
};

/** The request with the share of this moment, and not with the one of an earlier start. */
const withShare = (s: State, { budgetUsd: _, ...request }: Session): Session => {
  const budgetUsd = share(s, request.role);
  return { ...request, ...(budgetUsd === null ? {} : { budgetUsd }) };
};

const applied = (s: State, ...events: EventData[]): State => events.reduce((state, e) => apply(state, 0, e), s);
const asked = (s: State, request: Effect): State => applied(s, { kind: "effect-requested", request });

/** Gives each session its share. While the gate is closed, sessions are held instead of requested. Everything else goes on. */
export const holdBack = (s: State, d: Decided): Decided => {
  type Seen = { state: State; decided: Decided };
  return d.effects.reduce<Seen>(({ state, decided: { events, effects } }, e) => {
    if (e.kind !== "run-session") return { state: asked(state, e), decided: { events, effects: [...effects, e] } };
    if (gate(state) !== null) return { state, decided: { events: [...events, { kind: "session-held", request: e }], effects } };
    const request = withShare(state, e);
    return { state: asked(state, request), decided: { events, effects: [...effects, request] } };
  }, { state: applied(s, ...d.events), decided: { events: d.events, effects: [] } }).decided;
};

/** Starts the held sessions, in the order in which they were held, as long as the gate is open. */
export const release: Step = (s) => ({
  events: [],
  effects: s.held.reduce<{ effects: Effect[]; state: State }>(({ effects, state }, h) => {
    if (gate(state) !== null) return { effects, state };
    const next = withShare(state, continued(state, h));
    return { effects: [...effects, next], state: asked(state, next) };
  }, { effects: [], state: s }).effects,
});
