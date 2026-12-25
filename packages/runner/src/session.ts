import { setTimeout as sleep } from "node:timers/promises";
import { BuildResultSchema, PlanResultSchema, resultSchemas, ReviewResultSchema, ShapeResultSchema } from "@maket/contracts";
import type { Harness, Outcome, Role, SessionEvent, SessionRequest } from "@maket/contracts";
import { repairMessage } from "./prompts.ts";

/** How a session ended. `result` is null, except when it finished with a result of the expected form. */
export type SessionEnd = { outcome: Outcome; result: unknown; reason: string | null; tokens: number };

/** A session that runs now. `session` is null until the harness says that it has started. */
export type Live = { harness: Harness; session: string | null };
/** The sessions that run now, so that they can be stopped. */
export type Running = Set<Live>;
/** What a session shares with the runner. No session starts after `signal` is aborted. */
export type Sessions = { running: Running; signal: AbortSignal };

/** How long a harness may take to end a session that was stopped. */
const GRACE_MS = 10_000;

const schemas = { shape: ShapeResultSchema, plan: PlanResultSchema, build: BuildResultSchema, review: ReviewResultSchema };

const duration = (ms: number): string => (ms < 60_000 ? `${ms / 1000} seconds` : `${Math.round(ms / 60_000)} minutes`);

/** Reads the events of a session until it ends, and stops it at the time limit. */
const follow = async (harness: Harness, begin: () => AsyncIterable<SessionEvent>, timeLimitMs: number, { running, signal }: Sessions): Promise<SessionEnd & { session: string | null }> => {
  signal.throwIfAborted();
  const live: Live = { harness, session: null };
  const seen = { tokens: 0, isLate: false };
  const timers = new AbortController();
  const wait = (ms: number): Promise<void> => sleep(ms, undefined, { signal: timers.signal });
  const lateReason = `The session was stopped after ${duration(timeLimitMs)}.`;

  const untilEnd = async (): Promise<Omit<SessionEnd, "tokens">> => {
    for await (const e of begin()) {
      if (e.kind === "started") {
        live.session = e.session;
        // The runner stopped before it could know this session.
        if (signal.aborted) void harness.stop(e.session).catch(() => {});
      }
      if (e.kind === "usage") seen.tokens += e.tokens;
      if (e.kind === "ended") {
        return seen.isLate && e.outcome !== "finished"
          ? { outcome: "stopped", result: null, reason: lateReason }
          : { outcome: e.outcome, result: e.result ?? null, reason: e.reason ?? null };
      }
    }
    return { outcome: "failed", result: null, reason: "The harness did not say how the session ended." };
  };
  const untilLate = async (): Promise<Omit<SessionEnd, "tokens">> => {
    await wait(timeLimitMs);
    seen.isLate = true;
    if (live.session !== null) await harness.stop(live.session);
    await wait(GRACE_MS);
    return { outcome: "stopped", result: null, reason: `${lateReason} The harness did not end it.` };
  };

  running.add(live);
  const late = untilLate();
  // Ending the timers below makes this fail when the session ended in time.
  late.catch(() => {});
  try {
    const end = await Promise.race([untilEnd(), late]);
    return { ...end, session: live.session, tokens: seen.tokens };
  } finally {
    timers.abort();
    running.delete(live);
  }
};

const problemsOf = (role: Role, result: unknown): string[] => {
  const parsed = schemas[role].safeParse(result);
  return parsed.success ? [] : parsed.error.issues.map((i) => `${i.path.length === 0 ? "The result" : i.path.join(".")}: ${i.message}`);
};

/** Runs a session. When its result does not have the expected form, the harness is asked once to repair it. */
export const runSession = async (harness: Harness, request: Omit<SessionRequest, "resultSchema">, sessions: Sessions): Promise<SessionEnd> => {
  const { role, timeLimitMs } = request;
  const { session, ...first } = await follow(harness, () => harness.run({ ...request, resultSchema: resultSchemas[role] }), timeLimitMs, sessions);
  if (first.outcome !== "finished") return { ...first, result: null };
  const problems = problemsOf(role, first.result);
  if (problems.length === 0) return first;

  const unusable = (reasons: string[], tokens: number): SessionEnd =>
    ({ outcome: "failed", result: null, reason: `The result does not have the expected form. ${reasons.join("; ")}`, tokens });
  if (session === null || !harness.describe().resume) return unusable(problems, first.tokens);

  const second = await follow(harness, () => harness.resume(session, repairMessage(problems)), timeLimitMs, sessions);
  const tokens = first.tokens + second.tokens;
  if (second.outcome !== "finished") return { outcome: second.outcome, result: null, reason: second.reason, tokens };
  const left = problemsOf(role, second.result);
  return left.length === 0 ? { outcome: "finished", result: second.result, reason: second.reason, tokens } : unusable(left, tokens);
};
