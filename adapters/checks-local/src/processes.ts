import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";

export const MAX_OUTPUT = 20_000;

/** How often the clock is read, and which step of the clock means that the computer was asleep. */
const TICK_MS = 1000;
const GAP_MS = 30_000;

export type Input = { dir: string; command: string; timeLimitMs: number };
export type Ended = { exitCode: number | null; stopped: boolean; output: string };

/** Stops every process of the group. Gives false when none is left. */
export const killGroup = (group: number): boolean => {
  try {
    return process.kill(-group, "SIGKILL");
  } catch (e) {
    // macOS answers EPERM when only processes that have ended, but are not removed yet, are left.
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
};

export const groupIsGone = async (group: number): Promise<void> => {
  for (let i = 0; i < 100 && killGroup(group); i += 1) await sleep(10);
};

/** Calls `end` after `ms` in which the computer was awake. Gives the function that stops the count. */
export const afterAwake = (ms: number, now: () => number, end: () => void): (() => void) => {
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

/** Runs one command until it ends. `onText` gets everything that it prints, also what is too long to keep. */
export const execute = ({ dir, command, timeLimitMs }: Input, env: Record<string, string>, now: () => number, groups: Set<number>, onText: (text: string) => void = () => {}): Promise<Ended> =>
  new Promise((resolve) => {
    let output = "";
    let stopped = false;
    // `detached` gives the command its own process group, so that its children can be stopped with it.
    const child = spawn("/bin/sh", ["-c", command], { cwd: dir, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    if (child.pid !== undefined) groups.add(child.pid);
    const collect = (text: string): void => {
      output = (output + text).slice(-MAX_OUTPUT);
      onText(text);
    };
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
