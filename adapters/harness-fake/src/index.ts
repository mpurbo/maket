import { mkdir, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Cause, Harness, Outcome, Role, SessionEvent, SessionRequest } from "@maket/contracts";

/**
 * What one session does: it waits, writes its files and ends. It gives its `reports` during the wait, with the same time after each. `outcome` is "finished" when it is left out.
 * A step with `when` fits only when the prompt contains this text, or all of these texts. A step with `once` no longer fits after it was played.
 * The first step that fits is played. `cause` and `until` say why the session was interrupted, and until when.
 */
export type FakeStep = {
  role: Role;
  task: string | null;
  attempt: number;
  when?: string | string[];
  files?: Record<string, string>;
  result?: unknown;
  outcome?: Outcome;
  reason?: string;
  cause?: Cause;
  until?: string;
  once?: boolean;
  tokens?: number;
  /** What the session cost, in dollars. */
  costUsd?: number;
  delayMs?: number;
  /** What the agent says that it does, for example "Reads cli/src/notes.ts". */
  reports?: string[];
};

const isOutside = (path: string): boolean => isAbsolute(path) || normalize(path).split(sep)[0] === "..";

const writeFiles = async (cwd: string, files: Record<string, string>): Promise<void> => {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(cwd, path)), { recursive: true });
    await writeFile(join(cwd, path), text);
  }
};

/** The words of the owner for each role. */
const ROLES: Record<Role, string> = { shape: "proposal", read: "reading", plan: "plan", build: "build", review: "review", answer: "answer", guide: "guide" };

const end = (outcome: Outcome, reason: string): SessionEvent => ({ kind: "ended", outcome, reason });

/** A harness that plays prepared steps in place of a real agent. */
export const createFakeHarness = (steps: FakeStep[]): Harness => {
  const played = new Set<FakeStep>();
  const running = new Map<string, AbortController>();

  const lastEvent = (step: FakeStep): SessionEvent => {
    const outcome = step.outcome ?? "finished";
    return outcome === "finished"
      ? { kind: "ended", outcome, ...("result" in step ? { result: step.result } : {}) }
      : {
        kind: "ended", outcome, reason: step.reason ?? "The script gives no reason.",
        ...(step.cause === undefined ? {} : { cause: step.cause }), ...(step.until === undefined ? {} : { until: step.until }),
      };
  };

  const work = async function* (request: SessionRequest, signal: AbortSignal): AsyncIterable<SessionEvent> {
    const { role, task, attempt } = request;
    const step = steps.find((s) => s.role === role && s.task === task && s.attempt === attempt && [s.when ?? []].flat().every((text) => request.prompt.includes(text)) && !(s.once === true && played.has(s)));
    if (step === undefined) {
      return yield end("failed", `The script has no step for: ${ROLES[role]}${task === null ? "" : ` of the task ${task}`}, attempt ${attempt}.`);
    }
    played.add(step);
    // Stopping the session ends the wait early.
    const [reports, delayMs] = [step.reports ?? [], step.delayMs ?? 0];
    const wait = (ms: number): Promise<void> => sleep(ms, undefined, { signal }).catch(() => {});
    if (reports.length === 0) await wait(delayMs);
    for (const summary of reports) {
      if (signal.aborted) break;
      yield { kind: "activity", summary };
      await wait(delayMs / reports.length);
    }
    if (signal.aborted) return yield end("stopped", "The session was stopped.");

    const files = step.files ?? {};
    const outside = Object.keys(files).filter(isOutside);
    if (outside.length > 0) return yield end("failed", `The script writes outside the folder of the session: ${outside.join(", ")}`);
    if (Object.keys(files).length > 0) {
      if (request.canWrite) {
        await writeFiles(request.cwd, files);
        for (const path of Object.keys(files)) yield { kind: "activity", summary: `Changes ${path}` };
      } else {
        yield { kind: "denied", action: `Write ${Object.keys(files).join(", ")}` };
      }
    }
    yield { kind: "usage", tokens: step.tokens ?? 0, ...(step.costUsd === undefined ? {} : { costUsd: step.costUsd }) };
    yield signal.aborted ? end("stopped", "The session was stopped.") : lastEvent(step);
  };

  const play = async function* (session: string, request: SessionRequest): AsyncIterable<SessionEvent> {
    const controller = new AbortController();
    running.set(session, controller);
    try {
      yield { kind: "started", session };
      yield* work(request, controller.signal);
    } finally {
      running.delete(session);
    }
  };

  return {
    describe: () => ({ schema: false, sandbox: false, limits: false, cost: false, resume: true }),
    check: async () => ({ ready: true }),
    run: (request) => play(`fake:${request.id}`, request),
    // The script has no memory, so a continued session plays the step that fits its request now.
    resume: (request, session) => play(session, request),
    stop: async (session) => running.get(session)?.abort(),
  };
};
