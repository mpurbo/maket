import { mkdir, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, normalize, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Harness, Outcome, Role, SessionEvent, SessionRequest } from "@maket/contracts";

/**
 * What one session does: it waits, writes its files and ends. `outcome` is "finished" when it is left out.
 * A step with `when` fits only when the prompt contains this text. The first step that fits is played.
 */
export type FakeStep = {
  role: Role;
  task: string | null;
  attempt: number;
  when?: string;
  files?: Record<string, string>;
  result?: unknown;
  outcome?: Outcome;
  reason?: string;
  tokens?: number;
  delayMs?: number;
};

const isOutside = (path: string): boolean => isAbsolute(path) || normalize(path).split(sep)[0] === "..";

const writeFiles = async (cwd: string, files: Record<string, string>): Promise<void> => {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(cwd, path)), { recursive: true });
    await writeFile(join(cwd, path), text);
  }
};

/** The words of the owner for each role. */
const ROLES: Record<Role, string> = { shape: "proposal", plan: "plan", build: "build", review: "review" };

const end = (outcome: Outcome, reason: string): SessionEvent => ({ kind: "ended", outcome, reason });

/** A harness that plays prepared steps in place of a real agent. */
export const createFakeHarness = (steps: FakeStep[]): Harness => {
  const requests = new Map<string, SessionRequest>();
  const running = new Map<string, AbortController>();

  const lastEvent = (step: FakeStep): SessionEvent => {
    const outcome = step.outcome ?? "finished";
    return outcome === "finished"
      ? { kind: "ended", outcome, ...("result" in step ? { result: step.result } : {}) }
      : end(outcome, step.reason ?? "The script gives no reason.");
  };

  const work = async function* (request: SessionRequest, signal: AbortSignal): AsyncIterable<SessionEvent> {
    const { role, task, attempt } = request;
    const step = steps.find((s) => s.role === role && s.task === task && s.attempt === attempt && request.prompt.includes(s.when ?? ""));
    if (step === undefined) {
      return yield end("failed", `The script has no step for: ${ROLES[role]}${task === null ? "" : ` of the task ${task}`}, attempt ${attempt}.`);
    }
    // Stopping the session ends the wait early.
    await sleep(step.delayMs ?? 0, undefined, { signal }).catch(() => {});
    if (signal.aborted) return yield end("stopped", "The session was stopped.");

    const files = step.files ?? {};
    const outside = Object.keys(files).filter(isOutside);
    if (outside.length > 0) return yield end("failed", `The script writes outside the folder of the session: ${outside.join(", ")}`);
    if (Object.keys(files).length > 0) {
      if (request.canWrite) {
        await writeFiles(request.cwd, files);
        yield { kind: "activity", summary: `Wrote ${Object.keys(files).join(", ")}` };
      } else {
        yield { kind: "denied", action: `Write ${Object.keys(files).join(", ")}` };
      }
    }
    yield { kind: "usage", tokens: step.tokens ?? 0 };
    yield signal.aborted ? end("stopped", "The session was stopped.") : lastEvent(step);
  };

  const play = async function* (session: string, request: SessionRequest | undefined): AsyncIterable<SessionEvent> {
    const controller = new AbortController();
    running.set(session, controller);
    try {
      yield { kind: "started", session };
      if (request === undefined) yield end("failed", `There is no session ${session}.`);
      else yield* work(request, controller.signal);
    } finally {
      running.delete(session);
    }
  };

  return {
    describe: () => ({ schema: false, sandbox: false, limits: false, cost: false, resume: true }),
    check: async () => ({ ready: true }),
    run: (request) => {
      const session = `fake:${request.id}`;
      requests.set(session, request);
      return play(session, request);
    },
    resume: (session) => play(session, requests.get(session)),
    stop: async (session) => running.get(session)?.abort(),
  };
};
