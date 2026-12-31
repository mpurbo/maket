import type { BuildResult, Command, Effect, EventData, GuideResult, NewItem, Outcome, Problem, ProposedDecision, Says, ShapeResult, Snapshot, StandIn, StructuralChange, Task } from "@maket/contracts";
import { apply, decide, initial, pending, snapshot } from "@maket/engine";
import type { State } from "@maket/engine";

// Test helper: plays a run without a runner. Every effect is answered at once with a prepared fact.

export type Played = { events: EventData[]; state: State };
export type Facts = (s: Snapshot, e: Effect) => EventData | null;

export const start: Played = { events: [], state: initial };

/** Does what the runner does with one incoming event. */
export const step = (p: Played, e: EventData): Played => {
  const state = apply(p.state, p.events.length + 1, e);
  const decided = decide(state, e);
  const next: EventData[] = [...decided.events, ...decided.effects.map((request): EventData => ({ kind: "effect-requested", request }))];
  return {
    events: [...p.events, e, ...next],
    state: next.reduce((s, event, i) => apply(s, p.events.length + 2 + i, event), state),
  };
};

export const request: EventData = { kind: "change-requested", change: "c1", text: "Save notes", by: "owner" };
export const answer = (item: string, text: string): EventData => ({ kind: "item-answered", item, answer: text, by: "owner" });

/** The owner's decision about a proposal. What is left out is empty. */
export const decision = (proposal: number, o: { request?: string; answers?: Record<string, string>; verdict?: "approved" | "changes-requested" | null; text?: string | null } = {}): Command =>
  ({ kind: "decision-sent", request: o.request ?? "c1", proposal, answers: o.answers ?? {}, verdict: o.verdict ?? null, text: o.text ?? null, by: "owner" });

/** An extra answer of the owner about something that is shown. */
export const extra = (about: string, isOn = true, o: { request?: string; says?: Says; text?: string } = {}): Command =>
  ({ kind: "feedback-sent", request: o.request ?? "c1", about, says: o.says ?? "not-needed", isOn, text: o.text ?? "Approval of proposal 1", by: "owner" });

/** What the owner wants to know about a proposal. */
export const questionTo = (proposal: number, text: string, request = "c1"): Command => ({ kind: "question-asked", request, proposal, text, by: "owner" });

/** Answers pending effects, the oldest first, until none is left or `facts` answers none of them. */
export const playOn = (from: Played, facts: Facts): Played => {
  let p = from;
  for (;;) {
    const fact = pending(p.state).map((e) => facts(snapshot(p.state), e)).find((f) => f !== null);
    if (fact === undefined) return p;
    if (p.events.length > 2000) throw new Error("The run does not end.");
    p = step(p, fact);
  }
};
export const play = (facts: Facts): Played => playOn(step(start, request), facts);

export const statesOf = (events: EventData[]): State[] =>
  events.reduce<State[]>((states, e, i) => [...states, apply(states.at(-1) ?? initial, i + 1, e)], []);

export const requested = (events: EventData[]): string[] => events.flatMap((e) => (e.kind === "effect-requested" ? [e.request.id] : []));
export const effect = (events: EventData[], id: string): Effect => {
  const found = events.flatMap((e) => (e.kind === "effect-requested" && e.request.id === id ? [e.request] : []))[0];
  if (found === undefined) throw new Error(`${id} was not requested. Requested: ${requested(events).join(", ")}`);
  return found;
};

const task = (id: string, part: string | null, behaviours: string[], needs: string[] = []): Task =>
  ({ id, title: id, part, behaviours, paths: [`${part ?? "e2e"}/**`], needs, steps: 3 });
export const tasks = [
  task("service-notes", "service", ["notes.add/1"]),
  task("cli-notes", "cli", ["notes.add/3"]),
  task("e2e-notes", null, ["notes.add/4"], ["service-notes", "cli-notes"]),
];

export const proposal: ShapeResult = { files: [{ path: "system.md", text: "Notes" }], questions: [] };
export const built: BuildResult = { summary: "Done", decisions: [], standIns: [] };
export const guide: GuideResult = {
  title: "Operate Notes", intro: "How to use it.", start: [{ text: "Start it.", run: "node a.ts", expect: "ready", stays: true }],
  test: [{ text: "Save a note.", run: "node b.ts" }, { text: "List all notes.", run: "node c.ts", expect: "1: Buy milk" }], stop: [{ text: "Press Ctrl+C.", person: true }], configure: [], problems: [],
};
const results = { shape: proposal, read: { answers: [], unclear: [] }, plan: { tasks }, build: built, review: { approved: true, findings: [] }, answer: { answer: "Because of the request." }, guide };

export const ended = (e: string, outcome: Outcome, result: unknown = null, reason: string | null = null): EventData =>
  ({ kind: "session-ended", effect: e, outcome, result, reason, tokens: 100 });
export const checked = (e: string, o: { problems?: Problem[]; changes?: StructuralChange[]; items?: NewItem[]; decisions?: ProposedDecision[] }): EventData =>
  ({ kind: "proposal-checked", effect: e, problems: [], changes: [], items: [], ...o });
export const verified = (e: string, o: { problems?: Problem[]; risks?: string[]; standIns?: StandIn[] }): EventData =>
  ({ kind: "task-verified", effect: e, report: { ok: (o.problems ?? []).length === 0, problems: o.problems ?? [], proven: [] }, risks: o.risks ?? [], standIns: o.standIns ?? [] });
export const failed = (e: string, reason: string): EventData => ({ kind: "effect-failed", effect: e, reason });

/** Everything works the first time, and nobody is asked. */
export const happy: Facts = (_, e): EventData => {
  switch (e.kind) {
    case "run-session": return ended(e.id, "finished", results[e.role]);
    case "check-proposal": return checked(e.id, {});
    case "commit-proposal": return { kind: "proposal-committed", effect: e.id, commit: "c0", behaviours: tasks.flatMap((t) => t.behaviours) };
    case "check-plan": return { kind: "plan-checked", effect: e.id, problems: [], tasks: e.result.tasks };
    case "prepare-task": return { kind: "task-prepared", effect: e.id };
    case "verify-task": return verified(e.id, {});
    case "merge-task": return { kind: "task-merged", effect: e.id, commit: `merge-${e.task}` };
    case "check-guide": return { kind: "guide-checked", effect: e.id, problems: [] };
    case "commit-guide": return { kind: "guide-committed", effect: e.id, commit: "guide1" };
    case "close-change": return { kind: "change-closed", effect: e.id, commit: "main1" };
    case "wait-for-harness": return { kind: "harness-ready", effect: e.id };
    case "notify": return { kind: "notified", effect: e.id };
  }
};

/** As `happy`, but with other facts for some effects. `null` leaves the effect without an answer. */
export const but = (other: Record<string, ((e: string) => EventData) | null>): Facts => (s, e) => {
  const fact = other[e.id];
  return fact === undefined ? happy(s, e) : fact === null ? null : fact(e.id);
};

export const interruptOnce = (id: string): Facts => but({ [id]: (e) => ended(e, "interrupted", null, "The network was lost.") });
export const badly = [{ where: "cli-notes", what: "The test failed" }];
export const alwaysFail = (id: string): Facts => (s, e) =>
  e.kind === "verify-task" && e.task === id ? verified(e.id, { problems: badly }) : happy(s, e);
