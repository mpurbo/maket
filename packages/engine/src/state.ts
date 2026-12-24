import { ReviewResultSchema } from "@maket/contracts";
import type { Command, Effect, EventData, Fact, Item, Phase, Problem, Result, ShapeResult, Snapshot, StandIn, StructuralChange, Task, TaskStatus } from "@maket/contracts";

export type Session = Extract<Effect, { kind: "run-session" }>;

/** `reviews` holds the reviews of the current attempt that have ended. `standIns` are in use only after the merge. */
export type TaskState = Task & {
  status: TaskStatus;
  attempts: number;
  notes: string[];
  reviews: { approved: boolean; notes: string[] }[];
  standIns: StandIn[];
};

export type State = {
  change: { id: string; text: string } | null;
  phase: Phase;
  /** How often shaping started for this change. A new round starts when the owner's answer differs. */
  round: number;
  /** The checked proposal, until it is committed. `items` holds the ids of what the owner must answer for it. */
  proposal: { result: ShapeResult; changes: StructuralChange[]; items: string[] } | null;
  tasks: TaskState[];
  items: Item[];
  pending: Effect[];
  /** Sessions that wait for the harness. */
  interrupted: Session[];
  proven: string[];
  standIns: StandIn[];
  structure: Snapshot["structure"];
  lookedAt: number;
  tokens: Snapshot["tokens"];
  /**
   * What the latest event means, for `decide`: the effect that a fact answered, or why a command is refused.
   * When the harness is ready again, or can't be waited for, `answered` is the interrupted session.
   */
  latest: { answered: Effect | null; refused: string | null };
};

const nothing: State["latest"] = { answered: null, refused: null };

export const initial: State = {
  change: null, phase: "closed", round: 0, proposal: null, tasks: [], items: [], pending: [], interrupted: [],
  proven: [], standIns: [], structure: [], lookedAt: 0, tokens: [], latest: nothing,
};

export const TRY_AGAIN = "try again";

const isActive = (s: State): boolean => s.change !== null && s.phase !== "closed" && s.phase !== "stopped";

const refusal = (s: State, c: Command): string | null => {
  if (c.kind === "change-requested") return isActive(s) ? "Another change is active." : null;
  const item = s.items.find((i) => i.id === c.item);
  if (item === undefined) return `There is no item ${c.item}.`;
  if (item.answer !== null) return `The item ${c.item} already has an answer: ${item.answer}`;
  // A blocking item outside a proposal is a refused close. Another answer would leave the run waiting for ever.
  if (item.blocks && s.proposal === null && c.answer !== TRY_AGAIN) return `The only possible answer is "${TRY_AGAIN}".`;
  // A mistyped answer would otherwise count as "the owner wants something else", and start the shaping again.
  return item.options.length > 0 && !item.options.includes(c.answer) ? `The item ${c.item} can be answered only with one of these: ${item.options.join(", ")}` : null;
};

const command = (s: State, c: Command): State => {
  const refused = refusal(s, c);
  if (refused !== null) return { ...s, latest: { answered: null, refused } };
  return c.kind === "change-requested"
    // What the system does and which stand-ins it uses outlive a change. The rest belongs to one change.
    ? { ...initial, change: { id: c.change, text: c.text }, items: s.items.filter((i) => i.kind === "stand-in"), pending: s.pending, proven: s.proven, standIns: s.standIns, structure: s.structure, lookedAt: s.lookedAt }
    : { ...s, latest: nothing, items: s.items.map((i) => (i.id === c.item ? { ...i, answer: c.answer, answeredBy: c.by } : i)) };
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
  "harness-ready": "wait-for-harness",
  "notified": "notify",
};

const updateTask = (s: State, id: string, change: (t: TaskState) => TaskState): State =>
  ({ ...s, tasks: s.tasks.map((t) => (t.id === id ? change(t) : t)) });

const addTokens = (s: State, { role, task }: Session, tokens: number): State => {
  const known = s.tokens.find((t) => t.role === role && t.task === task);
  return { ...s, tokens: known === undefined ? [...s.tokens, { role, task, tokens }] : s.tokens.map((t) => (t === known ? { ...t, tokens: t.tokens + tokens } : t)) };
};

export const waitId = (session: Session): string => `wait:${session.id}`;

export const say = (p: Problem): string => `${p.where}: ${p.what}`;

type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

/** The result of a session that has ended, or why it has none. */
export const resultOf = <T>(f: Fact, session: Session, schema: Schema<T>): Result<T> => {
  const none = (what: string): Result<T> => ({ ok: false, problems: [{ where: session.id, what }] });
  if (f.kind === "effect-failed") return none(f.reason);
  if (f.kind !== "session-ended") return none("The session did not end.");
  if (f.outcome !== "finished") return none(f.reason ?? `The session ${f.outcome === "stopped" ? "was stopped" : "failed"} and gave no reason.`);
  const parsed = schema.safeParse(f.result);
  return parsed.success ? { ok: true, value: parsed.data } : none("The result of the session does not have the expected form.");
};

/** Keeps the result of a review until both reviews of the attempt have ended. A review that failed does not approve. */
const addReview = (s: State, f: Fact, answered: Effect): State => {
  if (answered.kind !== "run-session" || answered.role !== "review" || answered.task === null) return s;
  if (f.kind === "harness-ready" || (f.kind === "session-ended" && f.outcome === "interrupted")) return s;
  const r = resultOf(f, answered, ReviewResultSchema);
  const review = r.ok ? { approved: r.value.approved, notes: r.value.findings.map(say) } : { approved: false, notes: r.problems.map(say) };
  return updateTask(s, answered.task, (t) => ({ ...t, reviews: [...t.reviews, review] }));
};

const fact = (s: State, f: Fact): State => {
  const effect = s.pending.find((e) => e.id === f.effect && (f.kind === "effect-failed" || answers[f.kind] === e.kind));
  if (effect === undefined) return { ...s, latest: nothing };

  const session = s.interrupted.find((i) => waitId(i) === effect.id);
  const answered = session ?? effect;
  const next = addReview({
    ...s,
    pending: s.pending.filter((e) => e !== effect),
    interrupted: s.interrupted.filter((i) => i !== session),
    latest: { answered, refused: null },
  }, f, answered);

  switch (f.kind) {
    case "session-ended": {
      if (answered.kind !== "run-session") return next;
      const counted = addTokens(next, answered, f.tokens);
      return f.outcome === "interrupted" ? { ...counted, interrupted: [...counted.interrupted, answered] } : counted;
    }
    case "proposal-checked":
      return answered.kind !== "check-proposal" || f.problems.length > 0
        ? next
        : { ...next, proposal: { result: answered.result, changes: f.changes, items: f.items.filter((i) => i.blocks).map((i) => i.id) } };
    case "proposal-committed":
      return { ...next, proposal: null, proven: next.proven.filter((b) => !f.behaviours.includes(b)) };
    case "task-verified":
      return answered.kind !== "verify-task" ? next : updateTask(next, answered.task, (t) => ({ ...t, standIns: f.standIns }));
    default:
      return next;
  }
};

const addStandIns = (known: StandIn[], added: StandIn[]): StandIn[] =>
  added.reduce((all, s) => {
    const old = all.find((o) => o.id === s.id);
    return old === undefined ? [...all, s] : all.map((o) => (o === old ? { ...s, behaviours: [...new Set([...old.behaviours, ...s.behaviours])] } : o));
  }, known);

const taskChanged = (s: State, id: string, status: TaskStatus, notes: string[]): State => {
  const changed = updateTask(s, id, (t) => ({
    ...t, status, notes,
    ...(status === "preparing" ? { attempts: t.attempts + 1, reviews: [], standIns: [] } : {}),
  }));
  const task = changed.tasks.find((t) => t.id === id);
  return status !== "merged" || task === undefined ? changed : {
    ...changed,
    proven: [...new Set([...changed.proven, ...task.behaviours])],
    standIns: addStandIns(changed.standIns, task.standIns),
  };
};

/** The state after one event. Applying all events of the log in order gives the state of the run. */
export const apply = (s: State, seq: number, e: EventData): State => {
  const idle = { ...s, latest: nothing };
  switch (e.kind) {
    case "change-requested":
    case "item-answered":
      return command(s, e);
    case "viewer-looked":
      return { ...idle, lookedAt: seq };
    case "effect-requested":
      return { ...idle, pending: [...s.pending, e.request] };
    case "command-refused":
      return idle;
    case "phase-changed":
      return { ...idle, phase: e.phase, round: e.phase === "shaping" ? s.round + 1 : s.round };
    case "item-queued":
      // An item that is asked again replaces the earlier one.
      return { ...idle, items: [...s.items.filter((i) => i.id !== e.item.id), { ...e.item, answer: null, answeredBy: null }] };
    case "tasks-accepted":
      return { ...idle, tasks: e.tasks.map((t) => ({ ...t, status: "waiting", attempts: 0, notes: [], reviews: [], standIns: [] })) };
    case "task-changed":
      return taskChanged(idle, e.task, e.status, e.notes);
    case "structure-changed":
      return { ...idle, structure: [...s.structure, { seq, changes: e.changes }] };
    default:
      return fact(s, e);
  }
};

/** The effects that were requested and have no fact yet. After a restart they are carried out again. */
export const pending = (s: State): Effect[] => s.pending;
