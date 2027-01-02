import { AnswerResultSchema, BuildResultSchema, GuideResultSchema, isNamed, MAX_ATTEMPTS, PlanResultSchema, proofOf, ReadResultSchema, ReviewResultSchema, ShapeResultSchema } from "@maket/contracts";
import type { Command, Covered, Effect, EventData, Fact, GuideResult, Item, NewItem, OwnerDecision, OwnerQuestion, Phase, Problem, ProposedDecision, Result, ShapeResult, Snapshot, Source, StandIn, Stopped, StructuralChange, Task, TaskDecision, TaskStatus, Unclear, Wait } from "@maket/contracts";

export type Session = Extract<Effect, { kind: "run-session" }>;

/**
 * `reviews` holds the reviews of the current attempt that have ended.
 * `standIns` are in use, and the ones in `replaced` are gone, only after the merge.
 * `failedReviews` holds the number of a review, 1 or 2, once for each time that it gave no result.
 * `notes` holds why the last attempt failed, and `earlierNotes` why each one before it failed.
 * `denied` holds what the agent was not allowed to do in the current attempt, and `session` is its last session.
 * `decisions` holds what the agent decided itself in the last build.
 */
export type TaskState = Task & {
  status: TaskStatus;
  attempts: number;
  notes: string[];
  earlierNotes: string[][];
  reviews: { approved: boolean; notes: string[] }[];
  standIns: StandIn[];
  replaced: string[];
  risks: string[];
  failedReviews: number[];
  denied: string[];
  session: string | null;
  decisions: TaskDecision[];
};

const fresh = { reviews: [], standIns: [], replaced: [], risks: [], failedReviews: [], session: null, decisions: [] };

/** A session that waits for its next start. */
export type Held = {
  request: Session;
  /** What can be continued. A new request says that itself. */
  session: string | null;
  /** Whether its id was never used, so that the request can start as it is. */
  isNew: boolean;
};

export type State = {
  change: { id: string; text: string } | null;
  /** The source document of the change. */
  source: Source | null;
  /** What the latest valid proposal does with each entry of that document. */
  coverage: Covered[] | null;
  phase: Phase;
  /** The number of the proposal. A new round starts when the owner's decision needs another proposal. */
  round: number;
  /** Why each attempt of the proposal in this round failed, or why each attempt of the plan did. */
  failures: string[];
  /**
   * The latest checked proposal, until it is committed. It stays while the next one is written. `items` holds the ids of what the owner must answer for it.
   * `queue` holds the items that are queued when the reader is done, and `unclear` what it did not understand.
   * `isRewrite` is true when an earlier proposal of the same round was valid already.
   */
  proposal: { number: number; result: ShapeResult; changes: StructuralChange[]; items: string[]; queue: NewItem[]; unclear: Unclear[]; isRewrite: boolean; decisions: ProposedDecision[] } | null;
  /** The new and changed decisions of the proposal that was committed. */
  decided: ProposedDecision[];
  /** What the owner decided for this change, one entry for each proposal. */
  decisions: OwnerDecision[];
  /** What the owner asked about the proposals of this change, the oldest first. */
  questions: OwnerQuestion[];
  /** The extra answers of the owner about this change that were not taken back. */
  feedback: Snapshot["feedback"];
  /** Why the change has stopped. */
  stopped: Stopped | null;
  tasks: TaskState[];
  items: Item[];
  pending: Effect[];
  held: Held[];
  /** Why Maket waits for the harness. It counts only while a wait is pending. */
  wait: Wait | null;
  /** Whether the owner was told that the agent can't be started, in the wait that is pending. */
  isWaitTold: boolean;
  /** How many sessions in a row ended because the harness failed. */
  harnessFailures: number;
  /** How many waits for the service or a plan limit came one after the other, without a result in between. */
  serviceWaits: number;
  /** The id of a pending run-session -> the session that the harness started for it. */
  sessions: Record<string, string>;
  /** The highest number of a repeated step, which its id holds after ":r". */
  repeats: number;
  /** The most that the change may cost, or null. */
  limitUsd: number | null;
  /** Whether the owner said that nothing limits the cost. */
  isUnlimited: boolean;
  /** What the sessions of the change have cost. With a limit, it also holds an estimate for those that did not say it. */
  costUsd: number;
  /** The sessions that said what they cost, for this estimate. */
  priced: { usd: number; tokens: number };
  /**
   * The guide of the change. `attempts` is the number of the last attempt, and `failed` how many failed since the owner said "try again" last.
   * `reasons` holds one text for each failed attempt. `isEachByStep` is true as long as each of them failed because of a step.
   * `last` is what an agent returned last, `from` the attempt that did, and `saw` where it failed. `isDone` means that no agent writes a guide any more.
   */
  guide: { attempts: number; failed: number; reasons: string[]; isEachByStep: boolean; last: GuideResult | null; from: number | null; saw: { step: number | null; saw: string } | null; isDone: boolean };
  /** The names of the proofs, each for one behaviour in one part. */
  proven: string[];
  standIns: StandIn[];
  structure: Snapshot["structure"];
  notChecked: Snapshot["notChecked"];
  lookedAt: number;
  tokens: Snapshot["tokens"];
  /** What the latest event means, for `decide`: the effect that a fact answered, or why a command is refused. */
  latest: { answered: Effect | null; refused: string | null };
};

const nothing: State["latest"] = { answered: null, refused: null };

export const initial: State = {
  change: null, source: null, coverage: null, phase: "closed", round: 0, failures: [], proposal: null, decided: [], decisions: [], questions: [], feedback: [], stopped: null, tasks: [], items: [], pending: [], held: [], wait: null, isWaitTold: false, harnessFailures: 0, serviceWaits: 0, sessions: {}, repeats: 0, limitUsd: null, isUnlimited: false, costUsd: 0, priced: { usd: 0, tokens: 0 },
  guide: { attempts: 0, failed: 0, reasons: [], isEachByStep: true, last: null, from: null, saw: null, isDone: false },
  proven: [], standIns: [], structure: [], notChecked: null, lookedAt: 0, tokens: [], latest: nothing,
};

export const TRY_AGAIN = "try again";

/** The item that asks the owner to try again after the harness failed. */
export const HARNESS = "harness";

/** The item that asks the owner what to do after the guide failed too often. */
export const GUIDE = "guide";

/** The item that asks the owner for a higher limit. */
export const SPENDING = "spending";

export const isPaused = (s: State): boolean => s.items.some((i) => i.id === HARNESS && i.answer === null);
export const isWaitPending = (s: State): boolean => s.pending.some((e) => e.kind === "wait-for-harness");
/** The id of the notification about a wait. */
export const noticeOf = (wait: string): string => `notify:${wait}`;
export const waitOf = (s: State): Wait | null => (isWaitPending(s) ? s.wait : null);

/** Whether the latest valid proposal belongs to the round that is written now. */
export const hasProposal = (s: State): boolean => s.proposal?.number === s.round;
/** Whether the agent writes this proposal again, because something in it was not clear. */
export const isRewriting = (s: State): boolean =>
  hasProposal(s) && [...s.pending, ...s.held.map((h) => h.request)].some((e) => e.kind === "check-proposal" || (e.kind === "run-session" && e.role === "shape"));

const isActive = (s: State): boolean => s.change !== null && s.phase !== "closed" && s.phase !== "stopped";

type Sent = Extract<Command, { kind: "decision-sent" }>;

const QUESTION = "question:";
const questionId = (i: Item): string => i.id.slice(QUESTION.length);

/** What the proposal asks the owner. An answer that was kept from an earlier proposal is not in it. */
const asked = (s: State): Item[] => s.items.filter((i) => s.proposal?.items.includes(i.id));

/** Whether the proposal waits for a decision. */
export const isWaiting = (s: State): boolean => asked(s).some((i) => i.answer === null);

/** The id of the session that answers a question. It holds the change, because an answer can arrive after the next change has begun. */
export const answerId = (change: string, question: number, attempt: number): string => `answer:${change}:${question}:${attempt}`;

/** Whether this session answers a question of an earlier change. What it says and costs does not belong to the active one. */
export const isOfEarlierChange = (s: State, e: Effect): boolean =>
  e.kind === "run-session" && e.role === "answer" && !(s.change !== null && e.id.startsWith(`answer:${s.change.id}:`));

/** The question of the active change that this session answers. */
export const questionOf = (s: State, e: Session): OwnerQuestion | null =>
  (e.role !== "answer" || isOfEarlierChange(s, e) ? null : s.questions.find((q) => q.number === Number(withoutRepeat(e.id).split(":").at(-2))) ?? null);

/** Whether an agent may still start for a question. After the decision about its proposal, nobody waits for the answer. */
const canAnswer = (s: State, { proposal }: OwnerQuestion): boolean => isWaiting(s) && s.proposal?.number === proposal;

const chosen = (c: Sent, i: Item): string | null => (Object.hasOwn(c.answers, questionId(i)) ? c.answers[questionId(i)]! : null);

/** Why a decision is refused. The order gives the reason that helps most. */
const refusalOfDecision = (s: State, c: Sent): string | null => {
  if (s.proposal === null || !isWaiting(s)) return "No proposal waits for a decision.";
  // An old command or browser tab can name a proposal of an earlier request with the same number.
  if (c.request !== s.change?.id) return "This decision is for another request. Read the proposal that waits now, and decide again.";
  const { number } = s.proposal;
  if (c.proposal !== number) return `Proposal ${c.proposal} does not wait for a decision. Proposal ${number} does.`;

  const items = asked(s);
  const questions = items.filter((i) => i.kind === "question");
  const unknown = Object.keys(c.answers).find((id) => !questions.some((q) => questionId(q) === id));
  if (unknown !== undefined) return `Proposal ${number} asks no question ${unknown}.`;
  const wrong = questions.find((q) => chosen(c, q) !== null && !q.options.includes(chosen(c, q)!));
  if (wrong !== undefined) return `"${chosen(c, wrong)}" is not a choice of the question ${questionId(wrong)}. The choices are: ${wrong.options.join(", ")}`;

  if (c.verdict === "changes-requested") return c.text === null || c.text.trim() === "" ? "Write what should change." : null;
  const open = questions.find((q) => chosen(c, q) === null);
  if (open !== undefined) return `The question ${questionId(open)} has no answer.`;
  const other = questions.find((q) => chosen(c, q) !== q.recommendation);
  if (c.verdict === "approved" && other !== undefined) {
    return `Proposal ${number} was written for the answer "${other.recommendation}" to the question ${questionId(other)}. Send your answers without an approval, and the agent writes a new proposal.`;
  }
  return c.verdict === null && other === undefined && items.some((i) => i.kind === "approval")
    ? "All answers are the recommended ones, so approve the proposal, or request changes."
    : null;
};

const refusalOfQuestion = (s: State, c: Extract<Command, { kind: "question-asked" }>): string | null => {
  if (s.proposal === null || !isWaiting(s)) return "No proposal waits for a decision.";
  if (c.request !== s.change?.id) return "This question is for another request.";
  const { number } = s.proposal;
  if (c.proposal !== number) return `Proposal ${c.proposal} does not wait for a decision. Proposal ${number} does.`;
  if (c.text.trim() === "") return "Write what you want to know.";
  return s.questions.some((q) => q.state === "open") ? "An agent still answers your last question." : null;
};

const refusalOfLimit = (s: State, usd: number | null): string | null => {
  if (!isActive(s)) return "No request is active. A new request gets the limit of the settings.";
  return usd !== null && usd <= s.costUsd ? `The request has already used ${s.costUsd.toFixed(2)} dollars. Choose a higher limit.` : null;
};

const refusal = (s: State, c: Command): string | null => {
  if (c.kind === "change-requested") return isActive(s) ? "Another request is active." : null;
  if (c.kind === "limit-set") return refusalOfLimit(s, c.usd);
  if (c.kind === "decision-sent") return refusalOfDecision(s, c);
  if (c.kind === "question-asked") return refusalOfQuestion(s, c);
  // The same thing, such as the approval of proposal 1, can be shown in two requests.
  if (c.kind === "feedback-sent") return c.request === s.change?.id ? null : "This request is not shown any more.";
  const item = s.items.find((i) => i.id === c.item);
  if (item === undefined) return `There is no item ${c.item}.`;
  if (item.answer !== null) return `The item ${c.item} already has an answer: ${item.answer}`;
  if (item.id === SPENDING) return "The request has reached its spending limit, so only a new limit helps.";
  // A blocking item outside a proposal often has one answer. Another one would leave the run waiting for ever.
  if (item.blocks && s.proposal === null && item.options.length < 2 && c.answer !== TRY_AGAIN) return `The only possible answer is "${TRY_AGAIN}".`;
  // A mistyped answer would otherwise count as "the owner wants something else", and start the shaping again.
  return item.options.length > 0 && !item.options.includes(c.answer) ? `The item ${c.item} can be answered only with one of these: ${item.options.join(", ")}` : null;
};

/** The decision that the answers of the items add up to. */
const decisionOf = (s: State, verdict: OwnerDecision["verdict"], text: string | null): OwnerDecision => {
  const items = asked(s);
  const questions = items.filter((i) => i.kind === "question");
  return {
    proposal: s.proposal!.number,
    answers: questions.flatMap((q) => (q.answer === null ? [] : [{ question: questionId(q), text: q.text, choice: q.answer, isRecommended: q.answer === q.recommendation }])),
    open: questions.filter((q) => q.answer === null).map(questionId),
    verdict, text,
    hadApproval: items.some((i) => i.kind === "approval"),
  };
};

const setQuestion = (s: State, number: number, to: Pick<OwnerQuestion, "state" | "answer">): State =>
  ({ ...s, questions: s.questions.map((q) => (q.number === number ? { ...q, ...to } : q)) });

/** After the decision, no agent starts for a question any more. One that runs may finish. */
const dropAnswers = (s: State): State => {
  const dropped = s.held.filter((h) => h.request.role === "answer");
  return dropped.reduce((state, h) => {
    const question = questionOf(state, h.request);
    return question === null ? state : setQuestion(state, question.number, { state: "failed", answer: null });
  }, { ...s, held: s.held.filter((h) => !dropped.includes(h)) });
};

const decisionSent = (s: State, c: Sent): State => {
  const answerTo = (i: Item): string | null => (i.kind === "approval" ? (c.verdict === "approved" ? "approve" : "change it") : chosen(c, i));
  // The decision is complete in itself, so it also replaces an answer that was given alone.
  const answered = { ...s, items: s.items.map((i) => (asked(s).includes(i) ? { ...i, answer: answerTo(i), answeredBy: c.by } : i)) };
  return dropAnswers({ ...answered, decisions: [...s.decisions, decisionOf(answered, c.verdict, c.text)] });
};

/** What the owner starts again gets three more starts. */
const countAgain = (s: State, item: string): State => {
  if (item === HARNESS) return { ...s, harnessFailures: 0 };
  if (item === GUIDE) return { ...s, guide: { ...s.guide, failed: 0 } };
  const [about, task, n] = item.split(":");
  return about === "review" ? updateTask(s, task!, (t) => ({ ...t, failedReviews: t.failedReviews.filter((f) => f !== Number(n)) })) : s;
};

/** One answer alone, as milestone 1 sent it. The last one completes the decision. */
const itemAnswered = (s: State, c: Extract<Command, { kind: "item-answered" }>): State => {
  const next = countAgain({ ...s, items: s.items.map((i) => (i.id === c.item ? { ...i, answer: c.answer, answeredBy: c.by } : i)) }, c.item);
  if (!isWaiting(s) || isWaiting(next)) return next;
  const approval = asked(next).find((i) => i.kind === "approval");
  const verdict = approval === undefined ? null : approval.answer === "approve" ? "approved" : "changes-requested";
  return dropAnswers({ ...next, decisions: [...s.decisions, decisionOf(next, verdict, null)] });
};

const command = (s: State, c: Command): State => {
  const refused = refusal(s, c);
  if (refused !== null) return { ...s, latest: { answered: null, refused } };
  switch (c.kind) {
    case "change-requested":
      // What the system does and which stand-ins it uses outlive a change. The rest belongs to one change.
      return { ...initial, change: { id: c.change, text: c.text }, source: c.source ?? null, limitUsd: c.limitUsd ?? null, items: s.items.filter((i) => i.kind === "stand-in"), pending: s.pending, proven: s.proven, standIns: s.standIns, structure: s.structure, notChecked: s.notChecked, lookedAt: s.lookedAt };
    case "item-answered":
      return itemAnswered({ ...s, latest: nothing }, c);
    case "decision-sent":
      return decisionSent({ ...s, latest: nothing }, c);
    case "question-asked":
      return { ...s, latest: nothing, questions: [...s.questions, { number: s.questions.length + 1, proposal: c.proposal, text: c.text, state: "open", answer: null }] };
    case "feedback-sent":
      return { ...s, latest: nothing, feedback: [...s.feedback.filter((f) => f.about !== c.about), ...(c.isOn ? [{ about: c.about, says: c.says, text: c.text }] : [])] };
    case "limit-set":
      return {
        ...s, latest: nothing, limitUsd: c.usd, isUnlimited: c.usd === null,
        items: s.items.map((i) => (i.id === SPENDING && i.answer === null ? { ...i, answer: c.usd === null ? "none" : String(c.usd), answeredBy: c.by } : i)),
      };
  }
};

/** Which effect each fact can answer. `effect-failed` can answer all of them. */
const answers: Record<Exclude<Fact["kind"], "effect-failed">, Effect["kind"]> = {
  "session-ended": "run-session",
  "proposal-checked": "check-proposal",
  "proposal-committed": "commit-proposal",
  "plan-checked": "check-plan",
  "task-prepared": "prepare-task",
  "task-verified": "verify-task",
  "task-merged": "merge-task",
  "merge-refused": "merge-task",
  "change-closed": "close-change",
  "close-refused": "close-change",
  "guide-checked": "check-guide",
  "guide-committed": "commit-guide",
  "harness-ready": "wait-for-harness",
  "notified": "notify",
};

const updateTask = (s: State, id: string, change: (t: TaskState) => TaskState): State =>
  ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? change(t) : t)) });

const addTokens = (s: State, { role, task }: Session, tokens: number): State => {
  const known = s.tokens.find((t) => t.role === role && t.task === task);
  return { ...s, tokens: known === undefined ? [...s.tokens, { role, task, tokens }] : s.tokens.map((t) => (t === known ? { ...t, tokens: t.tokens + tokens } : t)) };
};

type Ended = Extract<Fact, { kind: "session-ended" }>;

export const waitId = (session: Session): string => `wait:${session.id}`;

/** Whether a session of a task must begin again in a clean folder, because it can't be continued. */
export const needsCleanFolder = (f: Fact, request: Session): boolean =>
  f.kind === "session-ended" && f.outcome === "interrupted" && f.cause === "lost" && request.resume !== undefined && request.role === "build";

/** Whether nothing can start before the harness is available again. After a restart, at the budget, or when only the old session is gone, it is. */
export const needsWait = (f: Ended, request: Session): boolean =>
  f.outcome === "interrupted" && f.cause !== "restart" && f.cause !== "budget" && !(f.cause === "lost" && request.resume !== undefined);

/** A new wait was not told yet. */
const isWaitTold = (s: State, asked: Effect): boolean =>
  asked.kind !== "wait-for-harness" && (s.isWaitTold || (asked.kind === "notify" && s.pending.some((e) => e.kind === "wait-for-harness" && noticeOf(e.id) === asked.id)));

/**
 * What a session has cost. One that reached its budget used all of it, also when the harness does not say so. Otherwise it could start for ever.
 * A session that was stopped does not say its cost. With a budget it is estimated, because the owner relies on the limit.
 */
const costOf = ({ priced }: State, f: Ended, { budgetUsd = 0 }: Session): number => {
  if (f.cause === "budget") return Math.max(f.costUsd ?? 0, budgetUsd);
  if (f.costUsd !== undefined || f.outcome === "finished") return f.costUsd ?? 0;
  // Without tokens, a session that was interrupted had not begun. One that ran until it was stopped had.
  if (f.tokens === 0) return f.outcome === "stopped" ? budgetUsd : 0;
  return priced.tokens === 0 ? budgetUsd : Math.min(budgetUsd, (f.tokens * priced.usd) / priced.tokens);
};

const addPrice = ({ usd, tokens }: State["priced"], f: Ended): State["priced"] =>
  (f.costUsd === undefined || f.tokens === 0 ? { usd, tokens } : { usd: usd + f.costUsd, tokens: tokens + f.tokens });

/** A session that is lost, or that a restart interrupted, does not show that the harness works. */
const failuresAfter = (s: State, { cause }: Ended): number =>
  (cause === "harness" ? s.harnessFailures + 1 : cause === "lost" || cause === "restart" ? s.harnessFailures : 0);

/** Sessions that end while Maket waits already belong to the same wait. */
const serviceWaitsAfter = (s: State, f: Ended): number => {
  if (f.outcome !== "interrupted" || f.cause === "budget") return 0;
  return (f.cause === "network" || f.cause === "limit") && !isWaitPending(s) ? s.serviceWaits + 1 : s.serviceWaits;
};

/** Of two reasons to wait, the one that lasts longer counts. A plan limit without a time lasts longer than anything else without one. */
const longer = (known: Wait | null, other: Wait): Wait => {
  if (known === null) return other;
  if (other.until !== null) return known.until === null || Date.parse(other.until) > Date.parse(known.until) ? other : known;
  return known.until === null && known.cause !== "limit" && other.cause === "limit" ? other : known;
};

export const withoutRepeat = (id: string): string => id.replace(/:r\d+$/, "");
/** The number after ":r", or 0. */
export const repeatIn = (id: string): number => Number(/:r(\d+)$/.exec(id)?.[1] ?? 0);

/** An id ends with the number of the attempt, before a possible `:r<n>`. Reviews end with 1 or 2 instead. */
export const attemptIn = (id: string): number => Number(withoutRepeat(id).split(":").at(-1));

/** What can be continued of a pending session, also when this start of it said nothing yet. */
export const sessionOf = (s: State, request: Session): string | null => s.sessions[request.id] ?? request.resume?.session ?? null;

/** What a person calls an effect. The owner never sees its id. */
export const nameOf = (e: Effect): string => {
  switch (e.kind) {
    case "run-session":
      if (e.role === "review") return `Review ${attemptIn(e.id)} of ${e.task}`;
      if (e.role === "answer") return `Answer to a question, attempt ${e.attempt}`;
      if (e.role === "guide") return `Guide, attempt ${e.attempt}`;
      if (e.role === "read") return `Reading of the proposal, attempt ${e.attempt}`;
      return e.role === "shape" ? `Proposal, attempt ${e.attempt}` : e.role === "plan" ? `Plan, attempt ${e.attempt}` : `Task ${e.task}, attempt ${e.attempt}`;
    case "check-proposal": return `Proposal, attempt ${attemptIn(e.id)}`;
    case "commit-proposal": return `Description, attempt ${attemptIn(e.id)}`;
    case "check-plan": return `Plan, attempt ${attemptIn(e.id)}`;
    case "prepare-task":
    case "verify-task":
    case "merge-task": return `Task ${e.task}, attempt ${attemptIn(e.id)}`;
    case "check-guide": return `Guide, attempt ${attemptIn(e.id)}`;
    case "commit-guide": return "Guide";
    case "close-change": return "End of the request";
    case "wait-for-harness": return "Agent";
    case "notify": return "Notification";
  }
};

export const say = (p: Problem): string => `${p.where}: ${p.what}`;

type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

/** The result of a session that has ended, or why it has none. */
export const resultOf = <T>(f: Fact, session: Session, schema: Schema<T>): Result<T> => {
  const none = (what: string): Result<T> => ({ ok: false, problems: [{ where: nameOf(session), what }] });
  if (f.kind === "effect-failed") return none(f.reason);
  if (f.kind !== "session-ended") return none("The agent did not finish.");
  if (f.outcome !== "finished") return none(f.reason ?? `The agent ${f.outcome === "stopped" ? "was stopped" : "failed"} and gave no reason.`);
  const parsed = schema.safeParse(f.result);
  return parsed.success ? { ok: true, value: parsed.data } : none("The result of the agent does not have the expected form.");
};

const READ_ONLY = "An agent read only the changed pages, and";

/** What a reader could not answer or understand. A reader without a result says nothing. */
const unclearIn = (f: Fact, session: Session): Unclear[] => {
  const r = resultOf(f, session, ReadResultSchema);
  return !r.ok ? [] : [
    ...r.value.answers.filter((a) => a.answer === null).map((a) => ({ page: a.page, text: `${READ_ONLY} could not answer: ${a.question}` })),
    ...r.value.unclear.map((u) => ({ page: u.page, text: `${READ_ONLY} did not understand this sentence: "${u.sentence}" ${u.why}` })),
  ];
};

/** Keeps what the reader of the proposal said. */
const addReading = (s: State, f: Ended, answered: Session): State =>
  (answered.role !== "read" || f.outcome === "interrupted" || s.proposal === null ? s : { ...s, proposal: { ...s.proposal, unclear: unclearIn(f, answered) } });

/** Keeps the result of a review until both reviews of the attempt have ended. A review without a result is only counted. */
const addReview = (s: State, f: Fact, answered: Effect): State => {
  if (answered.kind !== "run-session" || answered.role !== "review" || answered.task === null) return s;
  if (f.kind === "session-ended" && f.outcome === "interrupted") return s;
  const r = resultOf(f, answered, ReviewResultSchema);
  return updateTask(s, answered.task, (t) => (r.ok
    ? { ...t, reviews: [...t.reviews, { approved: r.value.approved, notes: r.value.findings.map(say) }] }
    : { ...t, failedReviews: [...t.failedReviews, attemptIn(answered.id)] }));
};

/** Keeps the answer to a question of the owner. A question fails when no agent starts for it any more. */
const addAnswer = (s: State, f: Fact, answered: Effect): State => {
  const question = answered.kind === "run-session" ? questionOf(s, answered) : null;
  if (question === null || answered.kind !== "run-session") return s;
  const isInterrupted = f.kind === "session-ended" && f.outcome === "interrupted";
  const r = isInterrupted ? null : resultOf(f, answered, AnswerResultSchema);
  if (r?.ok === true) return setQuestion(s, question.number, { state: "answered", answer: r.value.answer });
  const isLast = !isInterrupted && answered.attempt >= MAX_ATTEMPTS;
  return isLast || !canAnswer(s, question) ? setQuestion(s, question.number, { state: "failed", answer: null }) : s;
};

/** Keeps what the next attempt, the same session later, or the owner needs to know about a building session. */
const addBuild = (s: State, f: Ended, answered: Session, session: string | null): State => {
  if (answered.role !== "build" || answered.task === null) return s;
  const r = resultOf(f, answered, BuildResultSchema);
  return updateTask(s, answered.task, (t) => ({ ...t, session, denied: [...new Set([...t.denied, ...(f.denied ?? [])])], decisions: r.ok ? r.value.decisions : t.decisions }));
};

/** Keeps the guide of this attempt, or why the attempt failed. */
const guideAfter = ({ guide }: State, f: Fact, answered: Effect): State["guide"] => {
  const failedFor = (reason: string, saw = guide.saw): State["guide"] =>
    ({ ...guide, failed: guide.failed + 1, reasons: [...guide.reasons, reason], isEachByStep: guide.isEachByStep && f.kind === "guide-checked" && f.failed !== undefined, saw });
  if (answered.kind === "run-session" && answered.role === "guide" && !(f.kind === "session-ended" && f.outcome === "interrupted")) {
    const r = resultOf(f, answered, GuideResultSchema);
    return r.ok ? { ...guide, last: r.value, from: guide.attempts, saw: null } : failedFor(r.problems.map(say).join("\n"));
  }
  if (answered.kind === "check-guide") {
    if (f.kind === "effect-failed") return failedFor(say({ where: nameOf(answered), what: f.reason }), { step: null, saw: f.reason });
    if (f.kind === "guide-checked" && f.problems.length > 0) return failedFor(f.problems.map(say).join("\n"), f.failed ?? { step: null, saw: f.problems.map((p) => p.what).join(". ") });
  }
  return f.kind === "guide-committed" ? { ...guide, isDone: true } : guide;
};

/** The guide after an effect was requested. A log of an earlier version asks for the end without a guide. */
const guideWith = ({ guide }: State, e: Effect): State["guide"] => {
  if (e.kind === "close-change") return { ...guide, isDone: true };
  return e.kind === "run-session" && e.role === "guide" ? { ...guide, attempts: e.attempt } : guide;
};

/** Why this attempt of a proposal or a plan failed. The saving of a proposal is another step, and no agent repeats it. */
const failuresIn = (f: Fact, answered: Effect): string[] => {
  if (f.kind === "proposal-checked" || f.kind === "plan-checked") return f.problems.map(say);
  if (answered.kind === "check-proposal" || answered.kind === "check-plan") return f.kind === "effect-failed" ? [say({ where: nameOf(answered), what: f.reason })] : [];
  if (answered.kind !== "run-session" || (answered.role !== "shape" && answered.role !== "plan") || (f.kind === "session-ended" && f.outcome === "interrupted")) return [];
  const r = answered.role === "shape" ? resultOf(f, answered, ShapeResultSchema) : resultOf(f, answered, PlanResultSchema);
  return r.ok ? [] : r.problems.map(say);
};

const fact = (s: State, f: Fact): State => {
  const answered = s.pending.find((e) => e.id === f.effect && (f.kind === "effect-failed" || answers[f.kind] === e.kind));
  if (answered === undefined) return { ...s, latest: nothing };

  const ended: State = {
    ...s,
    pending: s.pending.filter((e) => e !== answered),
    sessions: Object.fromEntries(Object.entries(s.sessions).filter(([id]) => id !== answered.id)),
    latest: { answered, refused: null },
  };
  if (isOfEarlierChange(s, answered)) return ended;
  const next = { ...addAnswer(addReview(ended, f, answered), f, answered), failures: [...new Set([...s.failures, ...failuresIn(f, answered)])], guide: guideAfter(s, f, answered) };

  switch (f.kind) {
    case "session-ended": {
      if (answered.kind !== "run-session") return next;
      const counted = {
        ...addReading(addBuild(addTokens(next, answered, f.tokens), f, answered, sessionOf(s, answered)), f, answered),
        costUsd: s.costUsd + costOf(s, f, answered),
        priced: addPrice(s.priced, f),
        harnessFailures: failuresAfter(s, f),
        serviceWaits: serviceWaitsAfter(s, f),
        wait: needsWait(f, answered) ? longer(waitOf(s), { cause: f.cause ?? "harness", reason: f.reason ?? "The agent gave no reason.", until: f.until ?? null }) : s.wait,
      };
      if (f.outcome !== "interrupted" || needsCleanFolder(f, answered)) return counted;
      if (answered.role === "answer" && questionOf(next, answered)?.state !== "open") return counted;
      const isLost = f.cause === "lost" && answered.resume !== undefined;
      return { ...counted, held: [...counted.held, { request: answered, session: isLost ? null : sessionOf(s, answered), isNew: false }] };
    }
    case "proposal-checked":
      return answered.kind !== "check-proposal" || f.problems.length > 0
        ? next
        : {
          ...next,
          coverage: s.source === null ? null : answered.result.coverage ?? null,
          proposal: {
            number: s.round, result: answered.result, changes: f.changes, items: f.items.filter((i) => i.blocks).map((i) => i.id),
            queue: f.items, unclear: [], isRewrite: hasProposal(s), decisions: f.decisions ?? [],
          },
        };
    case "proposal-committed":
      return { ...next, proposal: null, decided: s.proposal?.decisions ?? [], failures: [], proven: next.proven.filter((proof) => !isNamed(f.behaviours, proof)) };
    case "task-merged":
      return { ...next, notChecked: f.notChecked ?? s.notChecked };
    case "task-verified":
      return answered.kind !== "verify-task" ? next : updateTask(next, answered.task, (t) => ({ ...t, standIns: f.standIns, replaced: f.replaced ?? [], risks: f.risks }));
    default:
      return next;
  }
};

const addStandIns = (known: StandIn[], added: StandIn[]): StandIn[] =>
  added.reduce((all, s) => {
    const old = all.find((o) => o.id === s.id);
    return old === undefined ? [...all, s] : all.map((o) => (o === old ? { ...s, behaviours: [...new Set([...old.behaviours, ...s.behaviours])] } : o));
  }, known);

/** A temporary solution is used in the part of its task. When the task does not build the behaviour, nobody knows where, and it counts in all parts. */
const usedIn = (task: TaskState, i: StandIn): StandIn => ({ ...i, behaviours: i.behaviours.map((b) => (task.behaviours.includes(b) ? proofOf(b, task.part) : b)) });

const taskChanged = (s: State, { task: id, status, notes, isRepeat }: Extract<EventData, { kind: "task-changed" }>): State => {
  const changed = updateTask(s, id, (t) => ({
    ...t, status, notes,
    // Before the second failure, `notes` holds no reason yet.
    ...((status === "preparing" && isRepeat !== true) || status === "set-aside" ? { earlierNotes: t.attempts < 2 ? [] : [...t.earlierNotes, t.notes] } : {}),
    ...(status !== "preparing" ? {} : isRepeat === true ? fresh : { ...fresh, attempts: t.attempts + 1, denied: [] }),
  }));
  const task = changed.tasks.find((t) => t.id === id);
  return status !== "merged" || task === undefined ? changed : {
    ...changed,
    proven: [...new Set([...changed.proven, ...task.behaviours.map((b) => proofOf(b, task.part))])],
    standIns: addStandIns(changed.standIns.filter((i) => !task.replaced.includes(i.id)), task.standIns.map((i) => usedIn(task, i))),
    items: changed.items.filter((i) => !task.replaced.some((r) => i.id === `stand-in:${r}`)),
  };
};

/** The state after one event. Applying all events of the log in order gives the state of the run. */
export const apply = (s: State, seq: number, e: EventData): State => {
  const idle = { ...s, latest: nothing };
  switch (e.kind) {
    case "change-requested":
    case "item-answered":
    case "decision-sent":
    case "question-asked":
    case "feedback-sent":
    case "limit-set":
      return command(s, e);
    case "viewer-looked":
      return { ...idle, lookedAt: seq };
    case "effect-requested":
      return {
        ...idle, pending: [...s.pending, e.request], guide: guideWith(s, e.request), isWaitTold: isWaitTold(s, e.request), repeats: Math.max(s.repeats, repeatIn(e.request.id)),
        // A held session that starts keeps its id, apart from the number of the repetition.
        held: e.request.kind === "run-session" ? s.held.filter((h) => withoutRepeat(h.request.id) !== withoutRepeat(e.request.id)) : s.held,
      };
    case "session-started":
      return s.pending.some((p) => p.id === e.effect) ? { ...idle, sessions: { ...s.sessions, [e.effect]: e.session } } : idle;
    case "harness-waits":
      return s.pending.some((p) => p.id === e.effect) ? { ...idle, wait: { cause: e.cause, reason: e.reason, until: e.until } } : idle;
    case "session-held":
      return { ...idle, repeats: Math.max(s.repeats, repeatIn(e.request.id)), held: [...s.held, { request: e.request, session: null, isNew: true }] };
    case "command-refused":
    case "slept":
    case "maket-started":
      return idle;
    case "phase-changed":
      return e.phase !== "shaping" ? { ...idle, phase: e.phase, stopped: e.stopped ?? null } : {
        // The decisions hold the answers from here on. The next proposal asks its own questions.
        ...idle, phase: e.phase, stopped: null, round: s.round + 1, failures: [], items: s.items.filter((i) => i.kind !== "question" && i.kind !== "approval"),
      };
    case "item-queued":
      // An item that is asked again replaces the earlier one.
      return { ...idle, items: [...s.items.filter((i) => i.id !== e.item.id), { ...e.item, answer: e.item.kept ?? null, answeredBy: null }] };
    case "tasks-accepted":
      return { ...idle, tasks: e.tasks.map((t) => ({ ...t, status: "waiting", attempts: 0, notes: [], earlierNotes: [], denied: [], ...fresh })) };
    case "task-changed":
      return taskChanged(idle, e);
    case "structure-changed":
      return { ...idle, structure: [...s.structure, { seq, changes: e.changes }] };
    default:
      return fact(s, e);
  }
};

/** The effects that were requested and have no fact yet. After a restart they are carried out again. */
export const pending = (s: State): Effect[] => s.pending;
