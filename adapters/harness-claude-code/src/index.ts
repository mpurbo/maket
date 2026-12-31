import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { commandLine } from "@maket/contracts";
import type { Harness, SessionEvent, SessionRequest } from "@maket/contracts";
import { argumentsFor, environmentFor, PACKAGES } from "./arguments.ts";
import type { ClaudeCodeSettings } from "./arguments.ts";
import { startProgram, stopLeftOver } from "./process.ts";
import type { Started } from "./process.ts";
import { readiness } from "./ready.ts";
import { begin, readEnd, readLine } from "./stream.ts";

export type { ClaudeCodeSettings } from "./arguments.ts";

/** How long a program may take to end by itself after it gave its result. */
const LAST_MS = 5_000;

/** The events of a session. The program has ended before the last one, so that nothing changes a file afterwards. */
export const play = async function* (program: Started, started: SessionEvent, wasStopped: () => boolean, cwd: string): AsyncIterable<SessionEvent> {
  try {
    yield started;
    let reading = begin(cwd);
    for await (const line of program.lines) {
      const read = readLine(reading, line);
      reading = read.reading;
      if (read.isOver) {
        // At a limit the program would wait and try again.
        if (!reading.isLimited) await Promise.race([program.ended, sleep(LAST_MS, undefined, { ref: false })]);
        await program.stop();
      }
      yield* read.events;
      if (read.isOver) return;
    }
    yield* readEnd(reading, { ...(await program.ended), wasStopped: wasStopped() });
  } finally {
    await program.stop();
  }
};

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** The command that opens a session for a person. Without the folder of the settings, Claude Code would not find the conversation. */
const openCommand = (cwd: string, program: string, session: string, configDir: string | undefined): string =>
  `${commandLine("cd", cwd)} && ${commandLine(...(configDir === undefined ? [] : ["env", `CLAUDE_CONFIG_DIR=${configDir}`]), program, "--resume", session)}`;

/**
 * Claude Code as a harness. `settings` is read before each session, so a change counts from the next one on.
 * `reach` says whether the service answers. `programArgs` come before all other arguments, for tests.
 */
export const createClaudeCodeHarness = (o: {
  settings(): Promise<ClaudeCodeSettings>;
  env: Record<string, string | undefined>;
  reach?: () => Promise<boolean>;
  programArgs?: string[];
}): Harness => {
  const { env, reach, programArgs = [] } = o;
  const running = new Map<string, { program: Started; wasStopped: boolean }>();

  const session = async function* (r: SessionRequest, id: string, isNew: boolean, input: string): AsyncIterable<SessionEvent> {
    let settings: ClaudeCodeSettings;
    try {
      settings = await o.settings();
      if (r.canWrite) await mkdir(PACKAGES, { recursive: true, mode: 0o700 });
    } catch (e) {
      yield { kind: "started", session: id };
      yield { kind: "ended", outcome: "interrupted", cause: "harness", reason: messageOf(e) };
      return;
    }
    const file = settings.program ?? "claude";
    const program = startProgram({
      file, args: [...programArgs, ...argumentsFor(r, settings, { id, isNew })], cwd: r.cwd, env: environmentFor(env, settings, r), input,
    });
    const live = { program, wasStopped: false };
    running.set(id, live);
    try {
      yield* play(program, { kind: "started", session: id, command: openCommand(r.cwd, file, id, env["CLAUDE_CONFIG_DIR"]) }, () => live.wasStopped, r.cwd);
    } finally {
      running.delete(id);
    }
  };

  return {
    describe: () => ({ schema: true, sandbox: true, limits: true, cost: true, resume: true }),
    check: async () => {
      try {
        return await readiness({ settings: await o.settings(), env, reach, programArgs });
      } catch (e) {
        return { ready: false, reason: messageOf(e), until: null };
      }
    },
    run: (r) => session(r, randomUUID(), true, r.prompt),
    resume: (r, id, message) => session(r, id, false, message),
    stop: async (id) => {
      const live = running.get(id);
      // A session that this process did not start can be left over from an earlier one.
      if (live === undefined) return stopLeftOver(id);
      live.wasStopped = true;
      await live.program.stop();
    },
  };
};
