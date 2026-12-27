import { execFile, spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

/** `env` is everything that the program sees. `input` goes through standard input, because every account can read arguments. */
export type Program = { file: string; args: string[]; cwd: string; env: Record<string, string>; input: string };
export type Started = { lines: AsyncIterable<string>; ended: Promise<{ exitCode: number | null; stderr: string }>; stop(): Promise<void> };

/** How long a program may take to end by itself after SIGTERM. */
const GRACE_MS = 5_000;
/** How long the output of a program that has ended may stay open. */
const OUTPUT_MS = 1_000;
const MAX_STDERR = 20_000;

/** Gives false when nothing is left. `target` is a process, or a group when it is negative. */
const kill = (target: number, signal: NodeJS.Signals | 0): boolean => {
  try {
    return process.kill(target, signal);
  } catch (e) {
    // macOS answers EPERM when only processes that have ended, but are not removed yet, are left.
    return (e as NodeJS.ErrnoException).code === "EPERM";
  }
};

const groupIsGone = async (group: number): Promise<void> => {
  for (let i = 0; i < 100 && kill(-group, "SIGKILL"); i += 1) await sleep(10);
};

/** Lines that arrive before somebody reads them. A program must never wait for its reader. */
const lineQueue = () => {
  const waiting: string[] = [];
  let isClosed = false;
  let wake = (): void => {};
  let rest = "";
  const push = (...lines: string[]): void => {
    waiting.push(...lines);
    wake();
  };
  return {
    // Only "\n" ends a line. A text in JSON can hold other separators, at which `node:readline` would cut it.
    add: (text: string): void => {
      const parts = (rest + text).split("\n");
      rest = parts.pop()!;
      push(...parts);
    },
    close: (): void => {
      if (isClosed) return;
      isClosed = true;
      push(...(rest === "" ? [] : [rest]));
    },
    lines: async function* (): AsyncIterable<string> {
      for (;;) {
        const next = waiting.shift();
        if (next !== undefined) yield next;
        else if (isClosed) return;
        else await new Promise<void>((resolve) => { wake = resolve; });
      }
    },
  };
};

export const startProgram = (p: Program): Started => {
  // `detached` gives the program its own process group, so that its children can be stopped with it.
  const child = spawn(p.file, p.args, { cwd: p.cwd, env: p.env, detached: true, stdio: ["pipe", "pipe", "pipe"] });
  const queue = lineQueue();
  let stderr = "";
  let hasEnded = false;
  child.stdout.setEncoding("utf8").on("data", queue.add);
  child.stderr.setEncoding("utf8").on("data", (text: string) => { stderr = (stderr + text).slice(-MAX_STDERR); });
  // A program may end, or close its input, before it has read everything.
  child.stdin.on("error", () => {});
  child.stdin.end(p.input);

  const ended = new Promise<{ exitCode: number | null; stderr: string }>((resolve) => {
    const finish = (exitCode: number | null): void => {
      hasEnded = true;
      queue.close();
      resolve({ exitCode, stderr });
    };
    child.on("error", (e) => {
      // Also a signal that can't be sent is an error. Then the program still runs.
      if (child.pid !== undefined) return;
      stderr = `The program ${p.file} can't be started in ${p.cwd}: ${e.message}`;
      finish(null);
    });
    // Not "close", because a process that is left behind keeps the output open.
    child.on("exit", (exitCode) => {
      const closed = new Promise((done) => child.on("close", done));
      void groupIsGone(child.pid!)
        .then(() => Promise.race([closed, sleep(OUTPUT_MS, undefined, { ref: false })]))
        .then(() => {
          child.stdout.destroy();
          child.stderr.destroy();
          finish(exitCode);
        });
    });
  });

  return {
    lines: queue.lines(),
    ended,
    stop: async () => {
      if (hasEnded || child.pid === undefined) return;
      child.kill("SIGTERM");
      const isLate = await Promise.race([ended.then(() => false), sleep(GRACE_MS, true, { ref: false })]);
      if (isLate) kill(-child.pid, "SIGKILL");
      await ended;
    },
  };
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Stops every process of this account whose arguments hold the session id, and what it started. */
export const stopLeftOver = async (session: string): Promise<void> => {
  if (!UUID.test(session)) return;
  // The number of the account, because a long name is cut. "-ww" gives the whole command line.
  const { stdout } = await promisify(execFile)("ps", ["-axww", "-o", "pid=,uid=,command="], { maxBuffer: 64 * 1024 * 1024 });
  const found = stdout.split("\n").flatMap((line) => {
    const [, pid, uid, command] = /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line) ?? [];
    return command?.includes(session) && Number(uid) === process.getuid?.() && Number(pid) !== process.pid ? [Number(pid)] : [];
  });
  await Promise.all(found.map(async (pid) => {
    kill(pid, "SIGTERM");
    for (const end = Date.now() + GRACE_MS; kill(pid, 0) && Date.now() < end;) await sleep(20);
    // A program that Maket started leads its own group. Its commands can still run after it has ended.
    await groupIsGone(pid);
    if (kill(pid, 0)) kill(pid, "SIGKILL");
  }));
};
