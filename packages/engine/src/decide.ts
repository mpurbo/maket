import { BuildResultSchema, GuideResultSchema, MAX_ATTEMPTS, PlanResultSchema, ReviewResultSchema, ShapeResultSchema, WITHOUT_GUIDE } from "@maket/contracts";
import type { Command, Effect, EventData, Fact, Missing, NewItem, OwnerDecision, Phase, StandIn, Stopped, TaskStatus } from "@maket/contracts";
import { gate, holdBack, release, repeated } from "./hold.ts";
import { answerId, apply, attemptIn, GUIDE, HARNESS, hasProposal, isPaused, isWaiting, isWaitPending, nameOf, needsCleanFolder, needsWait, noticeOf, questionOf, repeatIn, resultOf, say, SPENDING, TRY_AGAIN, waitId } from "./state.ts";
import type { Session, State, TaskState } from "./state.ts";

export const MAX_PARALLEL = 2;

export type Decided = { events: EventData[]; effects: Effect[] };
export type Step = (s: State) => Decided;

const nothing: Decided = { events: [], effects: [] };
const emit = (...events: EventData[]): Decided => ({ events, effects: [] });
const ask = (...effects: Effect[]): Decided => ({ events: [], effects });
const both = (...all: Decided[]): Decided => ({ events: all.flatMap((d) => d.events), effects: all.flatMap((d) => d.effects) });

const applied = (s: State, d: Decided): State =>
  [...d.events, ...d.effects.map((request): EventData => ({ kind: "effect-requested", request }))].reduce((state, e) => apply(state, 0, e), s);

/** Each step sees the state that the steps before it lead to. No step starts a session while Maket waits. */
const inOrder = (...steps: Step[]): Step => (s) =>
  steps.reduce<{ state: State; decided: Decided }>(({ state, decided }, step) => {
    const d = holdBack(state, step(state));
    return { state: applied(state, d), decided: both(decided, d) };
  }, { state: s, decided: nothing }).decided;

const phase = (to: Phase): Decided => emit({ kind: "phase-changed", phase: to });
const notify = (about: string, text: string): Decided => ask({ id: `notify:${about}`, kind: "notify", text });
const taskTo = (t: TaskState, status: TaskStatus, notes = t.notes): Decided => emit({ kind: "task-changed", task: t.id, status, notes });
/** Asks the owner to say when Maket shall try again. `event` is an id that is used only once. */
const askAgain = (id: string, text: string, event: string, others: string[] = []): Decided => both(
  emit({ kind: "item-queued", item: { id, kind: "retry", text, options: [TRY_AGAIN, ...others], recommendation: TRY_AGAIN, blocks: true } }),
  notify(event, text),
);
const lines = (notes: string[]): string => notes.map((n) => `- ${n}`).join("\n");

// Shaping

const notesOf = (d: OwnerDecision): string[] => [
  ...d.answers.map((a) => `Proposal ${d.proposal}, question: ${a.text}\nAnswer: ${a.choice}`),
  ...(d.verdict === "changes-requested" ? [`Proposal ${d.proposal}, requested changes: ${d.text ?? "The owner did not write what should change."}`] : []),
];

/** What the owner wanted to know. The next agent must not take it for a wish. */
const askedBefore = (s: State): string[] => s.questions.filter((q) => q.state === "answered")
  .map((q) => `The owner asked about proposal ${q.proposal}: ${q.text}\nAnswer: ${q.answer}\nThis was only a question, and no request for a change.`);

/** What the reader did not understand in the proposal that is rewritten. Each attempt of the rewrite must know it. */
const unclearOf = (s: State): string[] => (hasProposal(s) ? s.proposal!.unclear.map((u) => `${u.page}: ${u.text}`) : []);

/** The agent begins again without the work of the attempts before, so it gets the reasons of all of them. */
const shape = (attempt: number): Step => (s) =>
  ask({ id: `shape:${s.round}:${attempt}`, kind: "run-session", role: "shape", task: null, attempt, notes: [...s.decisions.flatMap(notesOf), ...askedBefore(s), ...unclearOf(s), ...s.failures] });

const STOPPED: Record<Stopped["step"], string> = {
  proposal: "the agent could not write a valid proposal",
  description: "Maket could not save the description",
  plan: "the agent could not write a valid plan",
};

const stop = (step: Stopped["step"], problems: string[]): Decided => both(
  emit({ kind: "phase-changed", phase: "stopped", stopped: { step, problems } }),
  notify("stopped", `The request has stopped, because ${STOPPED[step]} in ${MAX_ATTEMPTS} attempts.\n${lines(problems)}`),
);

const commit = (attempt: number): Step => (s) =>
  s.proposal === null ? nothing : ask({ id: `commit-proposal:${s.round}:${attempt}`, kind: "commit-proposal", result: s.proposal.result });

const accept: Step = (s) => both(
  s.proposal === null || s.proposal.changes.length === 0 ? nothing : emit({ kind: "structure-changed", changes: s.proposal.changes }),
  commit(1)(s),
);

/** The reader is done, so the owner is asked. When nothing must be decided, the proposal is accepted at once. */
const present: Step = (s) => {
  const queue = s.proposal?.queue ?? [];
  const queued = emit(...queue.map((item): EventData => ({ kind: "item-queued", item })));
  return queue.some((i) => i.blocks)
    ? both(queued, phase("waiting-for-owner"), notify(`waiting:${s.round}`, `Maket waits for your decision on proposal ${s.round}.`))
    : both(queued, accept(s));
};

/** A rewrite that fails does not stop the request, because the proposal before it was valid. */
const shapeAgain = (failed: number, problems: string[]): Step => (s) => {
  if (failed < MAX_ATTEMPTS) return shape(failed + 1)(s);
  return hasProposal(s) ? present(s) : stop("proposal", problems);
};

const proposalChecked = (f: Extract<Fact, { kind: "proposal-checked" }>, attempt: number): Step => (s) => (f.problems.length > 0
  ? shapeAgain(attempt, f.problems.map(say))(s)
  : ask({ id: `read:${s.round}:${attempt}`, kind: "run-session", role: "read", task: null, attempt, notes: [] }));

/** What is unclear is rewritten once. A reader that failed found nothing unclear. */
const readingEnded = (attempt: number): Step => (s) =>
  (s.proposal !== null && s.proposal.unclear.length > 0 && !s.proposal.isRewrite && attempt < MAX_ATTEMPTS ? shape(attempt + 1) : present)(s);

/** Lets an agent answer a question of the owner. The proposal stays as it is, and still waits. */
const answer = (question: number, attempt: number): Step => (s) =>
  ask({ id: answerId(s.change!.id, question, attempt), kind: "run-session", role: "answer", task: null, attempt, notes: [] });

// Planning

const plan = (attempt: number): Step => (s) =>
  ask({ id: `plan:${attempt}`, kind: "run-session", role: "plan", task: null, attempt, notes: s.failures });

const planAgain = (failed: number, problems: string[]): Step => (s) =>
  (failed >= MAX_ATTEMPTS ? stop("plan", problems) : plan(failed + 1)(s));

// Building

const prepare = (t: TaskState, notes: string[]): Decided =>
  both(taskTo(t, "preparing", notes), ask({ id: `prepare:${t.id}:${t.attempts + 1}`, kind: "prepare-task", task: t.id }));

/** Gives the task a clean folder again, for the same attempt. */
const prepareAgain = (t: TaskState, s: State): Decided => both(
  emit({ kind: "task-changed", task: t.id, status: "preparing", notes: t.notes, isRepeat: true }),
  ask({ id: repeated(s, `prepare:${t.id}:${t.attempts}`), kind: "prepare-task", task: t.id }),
);

const setAside = (t: TaskState, notes: string[]): Decided => {
  const text = `The task "${t.title}" failed ${t.attempts} times. Maket does not try it again.\n${lines(notes)}`;
  const item: NewItem = { id: `set-aside:${t.id}`, kind: "set-aside", text, options: [], recommendation: null, blocks: false };
  return both(taskTo(t, "set-aside", notes), emit({ kind: "item-queued", item }), notify(`set-aside:${t.id}`, text));
};

const attemptFailed = (t: TaskState, problems: string[]): Decided => {
  const notes = [...problems, ...t.denied.map((action) => `Refused: ${action}`)];
  return t.attempts >= MAX_ATTEMPTS ? setAside(t, notes) : prepare(t, notes);
};

/** The agent can't finish its task. No attempt is counted, because the task is not at fault. */
const blocked = (t: TaskState, missing: Missing[], session: Session): Decided => both(
  taskTo(t, "blocked"),
  askAgain(`missing:${t.id}`, `The task "${t.title}" can't continue, because something is missing.\n${lines(missing.map((m) => `${m.what}: ${m.why}`))}`, `missing:${session.id}`),
);

const reviewId = (t: TaskState, n: number): string => `review:${t.id}:${t.attempts}:${n}`;
const review = (t: TaskState, n: number, id = reviewId(t, n)): Effect =>
  ({ id, kind: "run-session", role: "review", task: t.id, attempt: t.attempts, notes: [`This task touches a risk area: ${t.risks.join(", ")}`] });

/** A review without a result says nothing about the task, so another agent reviews it. */
const reviewFailed = (t: TaskState, session: Session, problems: string[]): Step => (s) => {
  const n = attemptIn(session.id);
  return t.failedReviews.filter((f) => f === n).length < MAX_ATTEMPTS
    ? ask(review(t, n, repeated(s, session.id)))
    : askAgain(`review:${t.id}:${n}`, `Review ${n} of the task "${t.title}" failed ${MAX_ATTEMPTS} times.\n${lines(problems)}`, session.id);
};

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

/** Why all earlier attempts failed. A new attempt starts without their work, so a problem that one of them solved can come back. */
const reasonsFor = (t: TaskState): string[] => [...new Set([...t.earlierNotes.flat(), ...t.notes])];

/** Continues the session of a task in the same folder, after something was missing. */
const continueTask = (t: TaskState): Step => (s) => both(taskTo(t, "building"), ask({
  id: repeated(s, `build:${t.id}:${t.attempts}`), kind: "run-session", role: "build", task: t.id, attempt: t.attempts, notes: reasonsFor(t),
  ...(t.session === null ? {} : { resume: { session: t.session, because: "missing" } }),
}));

const NOT_IN_WORK: readonly TaskStatus[] = ["waiting", "merged", "set-aside", "blocked"];

const prepareReady: Step = (s) => {
  const mergedIds = s.tasks.filter((t) => t.status === "merged").map((t) => t.id);
  const inWork = s.tasks.filter((t) => !NOT_IN_WORK.includes(t.status)).length;
  const waiting = s.tasks.filter((t) => t.status === "waiting");
  const hasStarted = (t: TaskState): boolean => t.attempts > 0;
  const ready = [...waiting.filter(hasStarted), ...waiting.filter((t) => !hasStarted(t) && t.needs.every((n) => mergedIds.includes(n)))];
  return inOrder(...ready.slice(0, Math.max(0, MAX_PARALLEL - inWork)).map((t): Step => (hasStarted(t) ? continueTask(t) : () => prepare(t, []))))(s);
};

// The guide, and the end

/** The id of the next try to finish the request. */
const closeId = (s: State): string => `close:${s.items.filter((i) => i.id.startsWith("close:")).length + 1}`;
const closing: Step = (s) => (s.phase === "closing" ? nothing : phase("closing"));

const close: Step = (s) => both(closing(s), ask({ id: closeId(s), kind: "close-change" }));

/** The agent begins again without the work of the attempts before, so it gets the reasons of all of them. */
const writeGuide: Step = (s) => {
  const attempt = s.guide.attempts + 1;
  return ask({ id: `guide:${attempt}`, kind: "run-session", role: "guide", task: null, attempt, notes: s.guide.reasons });
};

const guideFailed: Step = (s) => {
  const { attempts, failed, reasons, isEachByStep } = s.guide;
  if (failed < MAX_ATTEMPTS) return writeGuide(s);
  const text = isEachByStep
    ? `An agent wrote the guide ${attempts} times, and each time a step failed on a clean copy of the project.`
    : `An agent tried to write the guide ${attempts} times, and no guide works.`;
  return askAgain(GUIDE, `${text}\n${lines(reasons)}`, `${GUIDE}:${attempts}`, [WITHOUT_GUIDE]);
};

const NO_GUIDE = { step: null, saw: "No agent could write a guide for the last request." };

/** Saves the last guide, also when it failed. */
const commitGuide = (id: string): Step => (s) =>
  ask({ id, kind: "commit-guide", result: s.guide.last, failed: s.guide.last === null ? NO_GUIDE : s.guide.saw });

/** After a refused end, only what is left is done again. */
const finishAgain: Step = (s) => (s.guide.attempts === 0 || s.guide.isDone ? close(s) : both(closing(s), commitGuide(repeated(s, `commit-guide:${s.guide.attempts}`))(s)));

const closeWhenDone: Step = (s) => {
  if (!s.tasks.every((t) => t.status === "merged")) return nothing;
  return s.tasks.length === 0 ? close(s) : inOrder(closing, writeGuide)(s);
};

/** Starts everything that can start now. */
const continueBuilding: Step = (s) => (s.phase === "building" ? inOrder(mergeNext, prepareReady, closeWhenDone)(s) : nothing);

const closeRefused = (id: string, reasons: string[]): Decided => {
  const text = `Maket could not finish the request.\n${lines(reasons)}`;
  const item: NewItem = { id, kind: "question", text, options: [TRY_AGAIN], recommendation: TRY_AGAIN, blocks: true };
  return both(emit({ kind: "item-queued", item }), phase("waiting-for-owner"), notify(`refused:${id}`, text));
};

/** Nothing starts until the owner says "try again". Two agents that fail lead to one question. */
const pauseHarness = (reason: string, about: string): Step => (s) =>
  (isPaused(s) ? nothing : askAgain(HARNESS, `The agent can't be started. Reason: ${reason}`, `${HARNESS}:${about}`));

/** Tells the owner once in each wait that only a person can end. A crash after which the agent can start again never comes here. */
const tellOfWait = (e: Extract<EventData, { kind: "harness-waits" }>): Step => (s) => {
  const isNews = e.isConfirmed === true && e.cause === "harness" && !s.isWaitTold && !isPaused(s) && s.pending.some((p) => p.id === e.effect);
  return isNews
    ? ask({ id: noticeOf(e.effect), kind: "notify", text: `Maket waits, because the agent can't be started. It continues by itself when this is solved. Reason: ${e.reason}` })
    : nothing;
};

/** Only the owner can help when no agent runs whose unused share could be enough for the held sessions. */
const askForLimit: Step = (s) => {
  const isAsked = s.items.some((i) => i.id === SPENDING && i.answer === null);
  if (gate(s) !== "budget" || s.held.length === 0 || isAsked || s.pending.some((e) => e.kind === "run-session")) return nothing;
  const text = `The request has used about ${s.costUsd.toFixed(2)} of ${s.limitUsd!.toFixed(2)} dollars, its spending limit. The agents wait until you raise the limit.`;
  return both(
    emit({ kind: "item-queued", item: { id: SPENDING, kind: "spending", text, options: [], recommendation: null, blocks: true } }),
    notify(repeated(s, SPENDING), text),
  );
};

/** The owner says that something is tried again. For the harness, the held sessions start. */
const tryAgain = (item: string): Step => (s) => {
  const [about, id, n] = item.split(":");
  const task = s.tasks.find((t) => t.id === id);
  if (task === undefined) return nothing;
  return about === "missing" ? taskTo(task, "waiting") : ask(review(task, Number(n), repeated(s, reviewId(task, Number(n)))));
};

const copyText = (copy: Extract<Fact, { kind: "change-closed" }>["copy"]): string => {
  if (copy === undefined) return "";
  return "folder" in copy ? ` A copy is in ${copy.folder}.` : ` It was not copied to the shared folder. ${copy.problem}`;
};

// What each event leads to

const onCommand = (c: Command): Step => (s) => {
  if (s.latest.refused !== null) return emit({ kind: "command-refused", reason: s.latest.refused });
  if (c.kind === "change-requested") return inOrder(() => phase("shaping"), shape(1))(s);
  // The held sessions start after every event that opens the way for them.
  if (c.kind === "limit-set") return nothing;
  if (c.kind === "question-asked") return answer(s.questions.at(-1)!.number, 1)(s);

  if (c.kind === "item-answered") {
    const item = s.items.find((i) => i.id === c.item);
    if (item?.id === GUIDE) return (c.answer === WITHOUT_GUIDE ? commitGuide(`commit-guide:${s.guide.attempts}`) : writeGuide)(s);
    if (item?.kind === "retry") return inOrder(tryAgain(item.id), continueBuilding)(s);
    if (item?.blocks !== true) return nothing;
    if (s.proposal === null) return finishAgain(s);
    if (isWaiting(s)) return nothing;
  }
  const decision = s.decisions.at(-1)!;
  // The proposal was written for the recommended answers.
  return decision.verdict !== "changes-requested" && decision.answers.every((a) => a.isRecommended)
    ? accept(s)
    : inOrder(() => phase("shaping"), shape(1))(s);
};

const sessionInterrupted = (f: Extract<Fact, { kind: "session-ended" }>, session: Session, task: TaskState | null): Step => (s) => {
  // Nobody waits for this answer any more, so nothing has to be continued.
  if (session.role === "answer" && questionOf(s, session)?.state !== "open") return nothing;
  if (needsCleanFolder(f, session)) return task === null ? nothing : prepareAgain(task, s);
  if (!needsWait(f, session)) return nothing;
  const { cause, until } = f;
  if (s.harnessFailures >= MAX_ATTEMPTS) return pauseHarness(f.reason ?? "The agent gave no reason.", session.id)(s);
  // The session only joins the held ones when something is waited for already.
  if (isWaitPending(s) || isPaused(s)) return nothing;
  const tries = cause === "network" || cause === "limit" ? s.serviceWaits - 1 : 0;
  return ask({
    id: waitId(session), kind: "wait-for-harness", role: session.role,
    ...(cause === undefined ? {} : { cause }), ...(until === undefined ? {} : { until }), ...(tries > 0 ? { tries } : {}),
  });
};

const sessionEnded = (f: Fact, session: Session, task: TaskState | null): Step => (s) => {
  if (f.kind === "session-ended" && f.outcome === "interrupted") return sessionInterrupted(f, session, task)(s);
  switch (session.role) {
    case "shape": {
      const r = resultOf(f, session, ShapeResultSchema);
      return r.ok
        ? ask({ id: `check-proposal:${s.round}:${session.attempt}`, kind: "check-proposal", result: r.value })
        : shapeAgain(session.attempt, r.problems.map(say))(s);
    }
    case "read": return readingEnded(session.attempt)(s);
    case "answer": {
      const question = questionOf(s, session);
      return question?.state === "open" ? answer(question.number, session.attempt + 1)(s) : nothing;
    }
    case "guide": {
      const r = resultOf(f, session, GuideResultSchema);
      return r.ok ? ask({ id: `check-guide:${session.attempt}`, kind: "check-guide", result: r.value }) : guideFailed(s);
    }
    case "plan": {
      const r = resultOf(f, session, PlanResultSchema);
      return r.ok
        ? ask({ id: `check-plan:${session.attempt}`, kind: "check-plan", result: r.value })
        : planAgain(session.attempt, r.problems.map(say))(s);
    }
    case "build": {
      if (task === null) return nothing;
      const r = resultOf(f, session, BuildResultSchema);
      if (!r.ok) return attemptFailed(task, r.problems.map(say));
      const missing = r.value.missing ?? [];
      return missing.length > 0
        ? blocked(task, missing, session)
        : both(taskTo(task, "verifying"), ask({ id: `verify:${task.id}:${task.attempts}`, kind: "verify-task", task: task.id, result: r.value }));
    }
    case "review": {
      if (task === null) return nothing;
      const r = resultOf(f, session, ReviewResultSchema);
      if (!r.ok) return reviewFailed(task, session, r.problems.map((p) => p.what))(s);
      if (task.reviews.length < 2) return nothing;
      return task.reviews.every((r) => r.approved) ? taskTo(task, "to-merge") : attemptFailed(task, task.reviews.filter((r) => !r.approved).flatMap((r) => r.notes));
    }
  }
};

/** The first build session of an attempt has a plain id. After a repeated preparation that id is used already. */
const buildId = (s: State, t: TaskState, prepared: Effect): string => {
  const id = `build:${t.id}:${t.attempts}`;
  return repeatIn(prepared.id) === 0 ? id : repeated(s, id);
};

/** An effect could not be carried out. This is a failed attempt of the step it belongs to. */
const effectFailed = (f: Extract<Fact, { kind: "effect-failed" }>, effect: Effect, task: TaskState | null): Step => (s) => {
  const notes = [say({ where: nameOf(effect), what: f.reason })];
  switch (effect.kind) {
    case "run-session": return sessionEnded(f, effect, task)(s);
    case "check-proposal": return shapeAgain(attemptIn(effect.id), notes)(s);
    case "commit-proposal": return attemptIn(effect.id) >= MAX_ATTEMPTS ? stop("description", notes) : commit(attemptIn(effect.id) + 1)(s);
    case "check-plan": return planAgain(attemptIn(effect.id), notes)(s);
    case "prepare-task":
    case "verify-task":
    case "merge-task": return task === null ? nothing : attemptFailed(task, notes);
    case "check-guide": return guideFailed(s);
    case "commit-guide": return closeRefused(closeId(s), notes);
    case "close-change": return closeRefused(effect.id, notes);
    case "wait-for-harness": return pauseHarness(f.reason, effect.id)(s);
    case "notify": return nothing;
  }
};

const onFact = (f: Fact): Step => (s) => {
  const effect = s.latest.answered;
  if (effect === null) return nothing;
  const task = "task" in effect ? s.tasks.find((t) => t.id === effect.task) ?? null : null;

  switch (f.kind) {
    case "session-ended": return effect.kind === "run-session" ? sessionEnded(f, effect, task)(s) : nothing;
    // The held sessions start after every event that opens the way for them.
    case "harness-ready": return nothing;
    case "effect-failed": return effectFailed(f, effect, task)(s);
    case "proposal-checked": return proposalChecked(f, attemptIn(effect.id))(s);
    case "proposal-committed": return f.behaviours.length === 0 ? close(s) : inOrder(() => phase("planning"), plan(1))(s);
    case "plan-checked":
      return f.problems.length > 0
        ? planAgain(attemptIn(effect.id), f.problems.map(say))(s)
        : both(emit({ kind: "tasks-accepted", tasks: f.tasks }), phase("building"));
    case "task-prepared":
      return task === null ? nothing : both(taskTo(task, "building"), ask({
        id: buildId(s, task, effect), kind: "run-session", role: "build", task: task.id, attempt: task.attempts, notes: reasonsFor(task),
      }));
    case "task-verified":
      if (task === null) return nothing;
      if (!f.report.ok) return attemptFailed(task, f.report.problems.map(say));
      return f.risks.length > 0 ? both(taskTo(task, "reviewing"), ask(review(task, 1), review(task, 2))) : taskTo(task, "to-merge");
    case "task-merged": return task === null ? nothing : merged(task, s);
    case "merge-refused": return task === null ? nothing : attemptFailed(task, f.problems.map(say));
    case "change-closed": return both(phase("closed"), notify("closed", `The request is complete. The result is in the main branch.${copyText(f.copy)}`));
    case "guide-checked": return (f.problems.length === 0 ? commitGuide(`commit-guide:${s.guide.attempts}`) : guideFailed)(s);
    case "guide-committed": return close(s);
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
    case "question-asked":
    case "limit-set":
      return inOrder(onCommand(e), release, askForLimit)(s);
    case "feedback-sent":
      // An extra answer is only recorded.
      return s.latest.refused === null ? nothing : onCommand(e)(s);
    case "harness-waits":
      return tellOfWait(e)(s);
    case "viewer-looked":
    case "slept":
    case "maket-started":
    case "session-started":
    case "effect-requested":
    case "command-refused":
    case "phase-changed":
    case "item-queued":
    case "tasks-accepted":
    case "task-changed":
    case "structure-changed":
    case "session-held":
      return nothing;
    default:
      return inOrder(onFact(e), continueBuilding, release, askForLimit)(s);
  }
};
