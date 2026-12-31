import { setTimeout as sleep } from "node:timers/promises";
import { AnswerResultSchema, BuildResultSchema, GuideResultSchema, PlanResultSchema, ReadResultSchema, resultSchemas, ReviewResultSchema, ShapeResultSchema } from "@maket/contracts";
import type { Cause, Harness, Outcome, Role, SessionEvent, SessionRequest } from "@maket/contracts";
import type { Awake } from "./awake.ts";
import { repairMessage } from "./prompts.ts";

/** What a session used, and what it was not allowed to do. The fields that can be left out are there only when the harness said something about them. */
type Used = { tokens: number; costUsd?: number; denied?: string[] };
/** How a session ended. `result` is null, except when it finished with a result of the expected form. */
export type SessionEnd = Used & { outcome: Outcome; result: unknown; reason: string | null; cause?: Cause; until?: string };

/** A session that runs now. `session` is null until the harness says that it has started. */
export type RunningSession = { harness: Harness; session: string | null };
/** The sessions that run now, so that they can be stopped. */
export type Running = Set<RunningSession>;
/** What a session shares with the runner. No session starts after `signal` is aborted. `awake` counts its time, and `report` hears what the agent of an effect does. */
export type Sessions = { running: Running; signal: AbortSignal; awake: Awake; report(effect: string, text: string): void };
/** The session to continue, and what it is told. */
export type Resume = { session: string; message: string };
type Started = Extract<SessionEvent, { kind: "started" }>;

/** How long a harness may take to end a session that was stopped. */
const GRACE_MS = 10_000;
/** How long a session that has reached its budget may take to end by itself. */
const LAST_MS = 200;
/** How many different refused actions the log keeps for one session. */
const MAX_DENIED = 20;

const schemas = { shape: ShapeResultSchema, read: ReadResultSchema, plan: PlanResultSchema, build: BuildResultSchema, review: ReviewResultSchema, answer: AnswerResultSchema, guide: GuideResultSchema };

const duration = (ms: number): string => (ms < 60_000 ? `${ms / 1000} seconds` : `${Math.round(ms / 60_000)} minutes`);

/** Adds up what the parts of a session used. Without any cost, the cost is not known, which is not the same as 0. */
const sum = (parts: Used[]): Used => {
  const costs = parts.flatMap((p) => (p.costUsd === undefined ? [] : [p.costUsd]));
  const denied = [...new Set(parts.flatMap((p) => p.denied ?? []))].slice(0, MAX_DENIED);
  return {
    tokens: parts.reduce((n, p) => n + p.tokens, 0),
    ...(costs.length === 0 ? {} : { costUsd: costs.reduce((a, b) => a + b, 0) }),
    ...(denied.length === 0 ? {} : { denied }),
  };
};

const OVER_BUDGET = "The agent used all of its share of the spending limit.";
const overBudget = { outcome: "interrupted", cause: "budget", result: null, reason: OVER_BUDGET } as const;

type Bounds = { id: string; timeLimitMs: number; budgetUsd?: number };

/** Reads the events of a session until it ends, and stops it at the time limit and at its budget. A harness may ignore the budget. */
const follow = async (harness: Harness, begin: () => AsyncIterable<SessionEvent>, { id, timeLimitMs, budgetUsd = Infinity }: Bounds, { running, signal, awake, report }: Sessions, onStart: (e: Started) => Promise<void> = async () => {}): Promise<SessionEnd & { session: string | null }> => {
  signal.throwIfAborted();
  const live: RunningSession = { harness, session: null };
  let used: Used = { tokens: 0 };
  let isLate = false;
  let isOver = false;
  let reachBudget = (): void => {};
  const budgetIsReached = new Promise<void>((done) => (reachBudget = done));
  const timers = new AbortController();
  const wait = (ms: number): Promise<void> => sleep(ms, undefined, { signal: timers.signal });
  const lateReason = `The agent was stopped after ${duration(timeLimitMs)}.`;

  const untilEnd = async (): Promise<Omit<SessionEnd, keyof Used>> => {
    for await (const e of begin()) {
      if (e.kind === "started") {
        live.session = e.session;
        // The runner stopped before it could know this session.
        if (signal.aborted) void harness.stop(e.session).catch(() => {});
        await onStart(e);
      }
      if (e.kind === "activity") report(id, e.summary);
      if (e.kind === "usage") {
        used = sum([used, { tokens: e.tokens, ...(e.costUsd === undefined ? {} : { costUsd: e.costUsd }) }]);
        if ((used.costUsd ?? 0) >= budgetUsd) reachBudget();
      }
      if (e.kind === "denied") used = sum([used, { tokens: 0, denied: [e.action] }]);
      if (e.kind === "ended") {
        if (isOver && e.outcome !== "finished") return overBudget;
        return isLate && e.outcome !== "finished"
          ? { outcome: "stopped", result: null, reason: lateReason }
          : {
            outcome: e.outcome, result: e.result ?? null, reason: e.reason ?? null,
            ...(e.cause === undefined ? {} : { cause: e.cause }), ...(e.until === undefined ? {} : { until: e.until }),
          };
      }
    }
    return { outcome: "failed", result: null, reason: "The agent ended and did not say how." };
  };
  const untilLate = async (): Promise<Omit<SessionEnd, keyof Used>> => {
    await awake.wait(timeLimitMs, timers.signal);
    isLate = true;
    if (live.session !== null) await harness.stop(live.session);
    await wait(GRACE_MS);
    return { outcome: "stopped", result: null, reason: `${lateReason} It did not end by itself.` };
  };

  const untilOver = async (): Promise<Omit<SessionEnd, keyof Used>> => {
    await budgetIsReached;
    // The usage often comes just before the end. Then nothing has to be stopped.
    await wait(LAST_MS);
    isOver = true;
    if (live.session !== null) await harness.stop(live.session);
    await wait(GRACE_MS);
    return overBudget;
  };

  running.add(live);
  const [late, over] = [untilLate(), untilOver()];
  // Ending the timers below makes these fail when the session ended in time.
  for (const timer of [late, over]) timer.catch(() => {});
  try {
    const end = await Promise.race([untilEnd(), late, over]);
    return { ...end, ...used, session: live.session };
  } finally {
    timers.abort();
    running.delete(live);
  }
};

const problemsOf = (role: Role, result: unknown): string[] => {
  const parsed = schemas[role].safeParse(result);
  return parsed.success ? [] : parsed.error.issues.map((i) => `${i.path.length === 0 ? "The result" : i.path.join(".")}: ${i.message}`);
};

/**
 * Runs a session, or continues one. When its result does not have the expected form, the harness is asked once to repair it.
 * `onStart` hears of the session as soon as the harness names it.
 */
export const runSession = async (
  harness: Harness, o: Omit<SessionRequest, "resultSchema">, resume: Resume | null, sessions: Sessions, onStart: (e: Started) => Promise<void>,
): Promise<SessionEnd> => {
  if (resume !== null && !harness.describe().resume) {
    return { outcome: "interrupted", cause: "lost", result: null, reason: "This agent can't continue an earlier session.", tokens: 0 };
  }
  const { role, budgetUsd } = o;
  const request: SessionRequest = { ...o, resultSchema: resultSchemas[role] };
  const { session, ...first } = await follow(harness, () => (resume === null ? harness.run(request) : harness.resume(request, resume.session, resume.message)), o, sessions, onStart);
  if (first.outcome !== "finished") return { ...first, result: null };
  const problems = problemsOf(role, first.result);
  if (problems.length === 0) return first;

  const unusable = (reasons: string[], used: Used): SessionEnd =>
    ({ ...sum([used]), outcome: "failed", result: null, reason: `The result does not have the expected form. ${reasons.join("; ")}` });
  if (session === null || !harness.describe().resume) return unusable(problems, first);

  const left = budgetUsd === undefined ? undefined : budgetUsd - (first.costUsd ?? 0);
  // The session continues later, with a new share, and then gives its result again.
  if (left !== undefined && left <= 0) return { ...sum([first]), ...overBudget };
  const repair: SessionRequest = { ...request, ...(left === undefined ? {} : { budgetUsd: left }) };
  const { session: _, ...second } = await follow(harness, () => harness.resume(repair, session, repairMessage(problems)), repair, sessions);
  const used = sum([first, second]);
  if (second.outcome !== "finished") return { ...second, ...used, result: null };
  const remaining = problemsOf(role, second.result);
  return remaining.length === 0 ? { ...second, ...used } : unusable(remaining, used);
};
