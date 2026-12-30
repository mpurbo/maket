import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Checks } from "@maket/contracts";
import { failuresIn, parseJUnit } from "./junit.ts";

export { parseJUnit } from "./junit.ts";

const MAX_OUTPUT = 20_000;
/** How much is kept of the reason of one failed test. */
const MAX_REASON = 2_000;
const PASSED_ON = ["PATH", "HOME", "TMPDIR", "LANG"];

/** How often the clock is read, and which step of the clock means that the computer was asleep. */
const TICK_MS = 1000;
const GAP_MS = 30_000;

type Input = Parameters<Checks["run"]>[0];
type Ended = { exitCode: number | null; stopped: boolean; output: string };

/** Stops every process of the group. Gives false when none is left. */
const killGroup = (group: number): boolean => {
  try {
    return process.kill(-group, "SIGKILL");
  } catch (e) {
    // macOS answers EPERM when only processes that have ended, but are not removed yet, are left.
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
};

const groupIsGone = async (group: number): Promise<void> => {
  for (let i = 0; i < 100 && killGroup(group); i += 1) await sleep(10);
};

/** Calls `end` after `ms` in which the computer was awake. Gives the function that stops the count. */
const afterAwake = (ms: number, now: () => number, end: () => void): (() => void) => {
  const tickMs = Math.max(10, Math.min(TICK_MS, ms / 10));
  let [left, last] = [ms, now()];
  const timer = setInterval(() => {
    const at = now();
    const step = at - last;
    last = at;
    left -= step > GAP_MS ? tickMs : Math.max(0, step);
    if (left > 0) return;
    clearInterval(timer);
    end();
  }, tickMs);
  return () => clearInterval(timer);
};

const execute = ({ dir, command, timeLimitMs }: Input, env: Record<string, string>, now: () => number, groups: Set<number>): Promise<Ended> =>
  new Promise((resolve) => {
    let output = "";
    let stopped = false;
    // `detached` gives the command its own process group, so that its children can be stopped with it.
    const child = spawn("/bin/sh", ["-c", command], { cwd: dir, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    if (child.pid !== undefined) groups.add(child.pid);
    const collect = (text: string): void => { output = (output + text).slice(-MAX_OUTPUT); };
    child.stdout.setEncoding("utf8").on("data", collect);
    child.stderr.setEncoding("utf8").on("data", collect);

    const stopCount = afterAwake(timeLimitMs, now, () => {
      stopped = true;
      killGroup(child.pid!);
    });
    child.on("error", (e) => {
      stopCount();
      resolve({ exitCode: null, stopped: false, output: `The command can't be started in ${dir}: ${e.message}` });
    });
    // Not "close", because a process that is left behind keeps the output open.
    child.on("exit", (exitCode) => {
      stopCount();
      const closed = new Promise((done) => child.on("close", done));
      void groupIsGone(child.pid!)
        // A process that left the group can still hold the output, so the wait for it is short.
        .then(() => Promise.race([closed, sleep(1000, undefined, { ref: false })]))
        .then(() => {
          groups.delete(child.pid!);
          child.stdout.destroy();
          child.stderr.destroy();
          const note = stopped ? `${output.endsWith("\n") || output === "" ? "" : "\n"}The command was stopped after ${timeLimitMs / 1000} seconds.\n` : "";
          resolve({ exitCode, stopped, output: output + note });
        });
    });
  });

/** Runs commands on this computer. The time limit counts by the clock `now`, without the time asleep. A command sees only the variables in PASSED_ON, MAKET_REPORT and `env`. */
export const createLocalChecks = (o: { env?: Record<string, string>; now?: () => number } = {}): Checks => {
  /** The process groups of the commands that run now. */
  const groups = new Set<number>();
  const running = new Set<Promise<unknown>>();
  let isStopped = false;

  /** Runs the command, and reads the report that it wrote to MAKET_REPORT. */
  const withReport = (input: Input): Promise<Ended & { report: string }> => {
    const done = reported(input).finally(() => running.delete(done));
    running.add(done);
    return done;
  };
  const reported = async (input: Input): Promise<Ended & { report: string }> => {
    const known = Object.fromEntries(PASSED_ON.flatMap((name) => (process.env[name] === undefined ? [] : [[name, process.env[name]]])));
    const folder = await mkdtemp(join(tmpdir(), "maket-report-"));
    const file = join(folder, "report.xml");
    try {
      await stat(input.dir);
      if (isStopped) throw new Error("The checks were stopped, so this command did not start.");
      const ended = await execute(input, { ...known, ...o.env, MAKET_REPORT: file }, o.now ?? Date.now, groups);
      return { ...ended, report: await readFile(file, "utf8").catch(() => "") };
    } catch (e) {
      return { exitCode: null, stopped: false, output: (e as Error).message, report: "" };
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  };

  return {
    stopAll: async () => {
      isStopped = true;
      for (const group of groups) killGroup(group);
      await Promise.allSettled([...running]);
    },
    run: async (input) => {
      const { exitCode, stopped, output } = await withReport(input);
      return { ok: exitCode === 0 && !stopped, output };
    },
    tests: async (input) => {
      const { exitCode, stopped, output, report } = await withReport(input);
      const tests = parseJUnit(report);
      // A command that fails although no test failed has another problem, such as a file that can't be read.
      // Many test commands write the reason of a failure only to the report.
      const reasons = failuresIn(report).map((f) => `${f.name}\n${f.reason.slice(0, MAX_REASON)}\n`);
      const hasReport = report.trim() !== "";
      return {
        finished: !stopped && hasReport && (exitCode === 0 || tests.some((t) => !t.passed)), tests, output: [output, ...reasons].join("\n").trim().slice(-MAX_OUTPUT),
        ...(!stopped && !hasReport && exitCode === 0 ? { isWithoutReport: true } : {}),
      };
    },
  };
};
