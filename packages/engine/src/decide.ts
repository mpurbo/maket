import { BuildResultSchema, PlanResultSchema, ShapeResultSchema } from "@maket/contracts";
import type { Command, Effect, EventData, Fact, NewItem, OwnerDecision, Phase, StandIn, Stopped, TaskStatus } from "@maket/contracts";
import { apply, attemptIn, isWaiting, nameOf, resultOf, say, TRY_AGAIN, waitId } from "./state.ts";
import type { Session, State, TaskState } from "./state.ts";

export const MAX_ATTEMPTS = 3;
export const MAX_PARALLEL = 2;
export const MAX_PLAN_ATTEMPTS = 3;

type Decided = { events: EventData[]; effects: Effect[] };
type Step = (s: State) => Decided;

const nothing: Decided = { events: [], effects: [] };
const emit = (...events: EventData[]): Decided => ({ events, effects: [] });
const ask = (...effects: Effect[]): Decided => ({ events: [], effects });
const both = (...all: Decided[]): Decided => ({ events: all.flatMap((d) => d.events), effects: all.flatMap((d) => d.effects) });

const applied = (s: State, d: Decided): State =>
  [...d.events, ...d.effects.map((request): EventData => ({ kind: "effect-requested", request }))].reduce((state, e) => apply(state, 0, e), s);

/** Each step sees the state that the steps before it lead to. */
const inOrder = (...steps: Step[]): Step => (s) =>
  steps.reduce<{ state: State; decided: Decided }>(({ state, decided }, step) => {
    const d = step(state);
    return { state: applied(state, d), decided: both(decided, d) };
  }, { state: s, decided: nothing }).decided;

const phase = (to: Phase): Decided => emit({ kind: "phase-changed", phase: to });
const notify = (about: string, text: string): Decided => ask({ id: `notify:${about}`, kind: "notify", text });
const taskTo = (t: TaskState, status: TaskStatus, notes = t.notes): Decided => emit({ kind: "task-changed", task: t.id, status, notes });
const lines = (notes: string[]): string => notes.map((n) => `- ${n}`).join("\n");

const again = (session: Session): Effect => {
  const [, base, times] = /^(.*?)(?::r(\d+))?$/.exec(session.id)!;
  return { ...session, id: `${base}:r${Number(times ?? 0) + 1}` };
};

// Shaping

const notesOf = (d: OwnerDecision): string[] => [
  ...d.answers.map((a) => `Proposal ${d.proposal}, question: ${a.text}\nAnswer: ${a.choice}`),
  ...(d.verdict === "changes-requested" ? [`Proposal ${d.proposal}, requested changes: ${d.text ?? "The owner did not write what should change."}`] : []),
];

const shape = (attempt: number, problems: string[]): Step => (s) =>
  ask({ id: `shape:${s.round}:${attempt}`, kind: "run-session", role: "shape", task: null, attempt, notes: [...s.decisions.flatMap(notesOf), ...problems] });

const STOPPED: Record<Stopped["step"], string> = {
  proposal: "the agent could not write a valid proposal",
  description: "Maket could not save the description",
  plan: "the agent could not write a valid plan",
};

const stop = (step: Stopped["step"], problems: string[]): Decided => both(
  emit({ kind: "phase-changed", phase: "stopped", stopped: { step, problems } }),
  notify("stopped", `The request has stopped, because ${STOPPED[step]} in ${MAX_PLAN_ATTEMPTS} attempts.\n${lines(problems)}`),
);

const shapeAgain = (failed: number, problems: string[]): Step =>
  failed >= MAX_PLAN_ATTEMPTS ? () => stop("proposal", problems) : shape(failed + 1, problems);

const commit = (attempt: number): Step => (s) =>
  s.proposal === null ? nothing : ask({ id: `commit-proposal:${s.round}:${attempt}`, kind: "commit-proposal", result: s.proposal.result });

const accept: Step = (s) => both(
  s.proposal === null || s.proposal.changes.length === 0 ? nothing : emit({ kind: "structure-changed", changes: s.proposal.changes }),
  commit(1)(s),
);

const proposalChecked = (f: Extract<Fact, { kind: "proposal-checked" }>, attempt: number): Step => (s) => {
  if (f.problems.length > 0) return shapeAgain(attempt, f.problems.map(say))(s);
  const queued = emit(...f.items.map((item): EventData => ({ kind: "item-queued", item })));
  return f.items.some((i) => i.blocks)
    ? both(queued, phase("waiting-for-owner"), notify(`waiting:${s.round}`, `Maket waits for your decision on proposal ${s.round}.`))
    : both(queued, accept(s));
};

// Planning

const plan = (attempt: number, notes: string[]): Decided =>
  ask({ id: `plan:${attempt}`, kind: "run-session", role: "plan", task: null, attempt, notes });

const planAgain = (failed: number, problems: string[]): Decided =>
  failed >= MAX_PLAN_ATTEMPTS ? stop("plan", problems) : plan(failed + 1, problems);

// Building

const prepare = (t: TaskState, notes: string[]): Decided =>
  both(taskTo(t, "preparing", notes), ask({ id: `prepare:${t.id}:${t.attempts + 1}`, kind: "prepare-task", task: t.id }));

const setAside = (t: TaskState, notes: string[]): Decided => {
  const text = `The task "${t.title}" failed ${t.attempts} times. Maket does not try it again.\n${lines(notes)}`;
  const item: NewItem = { id: `set-aside:${t.id}`, kind: "set-aside", text, options: [], recommendation: null, blocks: false };
  return both(taskTo(t, "set-aside", notes), emit({ kind: "item-queued", item }), notify(`set-aside:${t.id}`, text));
};

const attemptFailed = (t: TaskState, notes: string[]): Decided => (t.attempts >= MAX_ATTEMPTS ? setAside(t, notes) : prepare(t, notes));

const review = (t: TaskState, risks: string[]): Decided => both(
  taskTo(t, "reviewing"),
  ask(...[1, 2].map((n): Effect => ({
    id: `review:${t.id}:${t.attempts}:${n}`, kind: "run-session", role: "review", task: t.id, attempt: t.attempts, notes: [`This task touches a risk area: ${risks.join(", ")}`],
  }))),
);

// The rule for a stand-in item is also in @maket/attention. A module may not import another, and the event needs the item.
const standInItem = (s: StandIn): NewItem => ({
  id: `stand-in:${s.id}`, kind: "stand-in", text: `Temporary solution: ${s.title ?? `used instead of ${s.insteadOf}`}. To replace it: ${s.todo}`, options: [], recommendation: null, blocks: false,
});

const merged = (t: TaskState, s: State): Decided => both(
  emit(...t.standIns.filter((i) => !s.standIns.some((known) => known.id === i.id)).map((i): EventData => ({ kind: "item-queued", item: standInItem(i) }))),
  taskTo(t, "merged"),
);

const mergeNext: Step = (s) => {
  const next = s.tasks.find((t) => t.status === "to-merge");
  return next === undefined || s.tasks.some((t) => t.status === "merging")
    ? nothing
    : both(taskTo(next, "merging"), ask({ id: `merge:${next.id}:${next.attempts}`, kind: "merge-task", task: next.id }));
};

const prepareReady: Step = (s) => {
  const mergedIds = s.tasks.filter((t) => t.status === "merged").map((t) => t.id);
  const inWork = s.tasks.filter((t) => t.status !== "waiting" && t.status !== "merged" && t.status !== "set-aside").length;
  const ready = s.tasks.filter((t) => t.status === "waiting" && t.needs.every((n) => mergedIds.includes(n)));
  return both(...ready.slice(0, Math.max(0, MAX_PARALLEL - inWork)).map((t) => prepare(t, [])));
};

const close: Step = (s) => {
  const refusedBefore = s.items.filter((i) => i.id.startsWith("close:")).length;
  return both(phase("closing"), ask({ id: `close:${refusedBefore + 1}`, kind: "close-change" }));
};

const closeWhenDone: Step = (s) => (s.tasks.every((t) => t.status === "merged") ? close(s) : nothing);

/** Starts everything that can start now. */
const continueBuilding: Step = (s) => (s.phase === "building" ? inOrder(mergeNext, prepareReady, closeWhenDone)(s) : nothing);

const closeRefused = (closeId: string, reasons: string[]): Decided => {
  const text = `Maket could not finish the request.\n${lines(reasons)}`;
  const item: NewItem = { id: closeId, kind: "question", text, options: [TRY_AGAIN], recommendation: TRY_AGAIN, blocks: true };
  return both(emit({ kind: "item-queued", item }), phase("waiting-for-owner"), notify(`refused:${closeId}`, text));
};

// What each event leads to

const onCommand = (c: Command): Step => (s) => {
  if (s.latest.refused !== null) return emit({ kind: "command-refused", reason: s.latest.refused });
  if (c.kind === "change-requested") return inOrder(() => phase("shaping"), shape(1, []))(s);

  if (c.kind === "item-answered") {
    if (!s.items.some((i) => i.id === c.item && i.blocks)) return nothing;
    if (s.proposal === null) return close(s);
    if (isWaiting(s)) return nothing;
  }
  const decision = s.decisions.at(-1)!;
  // The proposal was written for the recommended answers.
  return decision.verdict !== "changes-requested" && decision.answers.every((a) => a.isRecommended)
    ? accept(s)
    : inOrder(() => phase("shaping"), shape(1, []))(s);
};

const sessionEnded = (f: Fact, session: Session, task: TaskState | null): Step => (s) => {
  if (f.kind === "session-ended" && f.outcome === "interrupted") {
    return ask({ id: waitId(session), kind: "wait-for-harness", role: session.role });
  }
  switch (session.role) {
    case "shape": {
      const r = resultOf(f, session, ShapeResultSchema);
      return r.ok
        ? ask({ id: `check-proposal:${s.round}:${session.attempt}`, kind: "check-proposal", result: r.value })
        : shapeAgain(session.attempt, r.problems.map(say))(s);
    }
    case "plan": {
      const r = resultOf(f, session, PlanResultSchema);
      return r.ok
        ? ask({ id: `check-plan:${session.attempt}`, kind: "check-plan", result: r.value })
        : planAgain(session.attempt, r.problems.map(say));
    }
    case "build": {
      if (task === null) return nothing;
      const r = resultOf(f, session, BuildResultSchema);
      return r.ok
        ? both(taskTo(task, "verifying"), ask({ id: `verify:${task.id}:${task.attempts}`, kind: "verify-task", task: task.id, result: r.value }))
        : attemptFailed(task, r.problems.map(say));
    }
    case "review": {
      if (task === null || task.reviews.length < 2) return nothing;
      return task.reviews.every((r) => r.approved) ? taskTo(task, "to-merge") : attemptFailed(task, task.reviews.filter((r) => !r.approved).flatMap((r) => r.notes));
    }
  }
};

/** An effect could not be carried out. This is a failed attempt of the step it belongs to. */
const effectFailed = (f: Extract<Fact, { kind: "effect-failed" }>, effect: Effect, task: TaskState | null): Step => (s) => {
  const notes = [say({ where: nameOf(effect), what: f.reason })];
  switch (effect.kind) {
    case "run-session": return sessionEnded(f, effect, task)(s);
    case "check-proposal": return shapeAgain(attemptIn(effect.id), notes)(s);
    case "commit-proposal": return attemptIn(effect.id) >= MAX_PLAN_ATTEMPTS ? stop("description", notes) : commit(attemptIn(effect.id) + 1)(s);
    case "check-plan": return planAgain(attemptIn(effect.id), notes);
    case "prepare-task":
    case "verify-task":
    case "merge-task": return task === null ? nothing : attemptFailed(task, notes);
    case "close-change": return closeRefused(effect.id, notes);
    case "wait-for-harness":
    case "notify": return nothing;
  }
};

const onFact = (f: Fact): Step => (s) => {
  const effect = s.latest.answered;
  if (effect === null) return nothing;
  const task = "task" in effect ? s.tasks.find((t) => t.id === effect.task) ?? null : null;

  switch (f.kind) {
    case "session-ended": return effect.kind === "run-session" ? sessionEnded(f, effect, task)(s) : nothing;
    case "harness-ready": return effect.kind === "run-session" ? ask(again(effect)) : nothing;
    case "effect-failed": return effectFailed(f, effect, task)(s);
    case "proposal-checked": return proposalChecked(f, attemptIn(effect.id))(s);
    case "proposal-committed": return f.behaviours.length === 0 ? close(s) : both(phase("planning"), plan(1, []));
    case "plan-checked":
      return f.problems.length > 0
        ? planAgain(attemptIn(effect.id), f.problems.map(say))
        : both(emit({ kind: "tasks-accepted", tasks: f.tasks }), phase("building"));
    case "task-prepared":
      return task === null ? nothing : both(taskTo(task, "building"), ask({
        id: `build:${task.id}:${task.attempts}`, kind: "run-session", role: "build", task: task.id, attempt: task.attempts, notes: task.notes,
      }));
    case "task-verified":
      if (task === null) return nothing;
      if (!f.report.ok) return attemptFailed(task, f.report.problems.map(say));
      return f.risks.length > 0 ? review(task, f.risks) : taskTo(task, "to-merge");
    case "task-merged": return task === null ? nothing : merged(task, s);
    case "merge-refused": return task === null ? nothing : attemptFailed(task, f.problems.map(say));
    case "change-closed": return both(phase("closed"), notify("closed", "The request is complete. The result is in the main branch."));
    case "close-refused": return closeRefused(effect.id, f.problems.map(say));
    case "notified": return nothing;
  }
};

/** What happens next, after `e` was applied and led to the state `s`. */
export const decide = (s: State, e: EventData): Decided => {
  switch (e.kind) {
    case "change-requested":
    case "item-answered":
    case "decision-sent":
      return onCommand(e)(s);
    case "viewer-looked":
    case "effect-requested":
    case "command-refused":
    case "phase-changed":
    case "item-queued":
    case "tasks-accepted":
    case "task-changed":
    case "structure-changed":
      return nothing;
    default:
      return inOrder(onFact(e), continueBuilding)(s);
  }
};
