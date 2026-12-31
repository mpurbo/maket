import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import type { Checks, Followed } from "@maket/contracts";
import { afterAwake, execute, killGroup, MAX_OUTPUT } from "./processes.ts";

type Guide = Parameters<Checks["follow"]>[0];
type Around = { env: Record<string, string>; now: () => number; groups: Set<number>; services: Set<() => Promise<void>>; checkMayStart(): void };

const KEEPER = join(import.meta.dirname, "keeper.ts");
/** How long a command that keeps running may take until it is ready. */
const READY_MS = 2 * 60_000;
/** A command that has printed its text must still run after this time. */
const SETTLED_MS = 1000;
/** How long the last output of a program may take to arrive. */
const LAST_MS = 100;
/** How long a command that keeps running may take to end. */
const END_MS = 5000;
/** How much is kept of what a running command printed while a later step failed. */
const MAX_SINCE = 1000;

/** What a person sees: without colours, and with the same line ends everywhere. */
const plain = (text: string): string => stripVTControlCharacters(text).replace(/\r\n/g, "\n");

/** Looks for a text in an output that arrives in pieces. `found` ends when it is there. */
const lookFor = (expect: string | null): { onText(text: string): void; found: Promise<void>; isFound(): boolean } => {
  const wanted = expect === null ? "" : plain(expect).trim();
  let [last, isFound, tell] = ["", wanted === "", (): void => {}];
  const found = new Promise<void>((done) => (tell = done));
  if (isFound) tell();
  return {
    found, isFound: () => isFound,
    onText: (text) => {
      if (isFound) return;
      isFound = plain(last + text).includes(wanted);
      if (isFound) tell();
      last = (last + text).slice(-Math.max(MAX_OUTPUT, 2 * wanted.length));
    },
  };
};

type Service = { command: string; how: "ready" | "ended" | "late"; output(): string; forget(): void; end(): Promise<void> };

/** Starts a command that keeps running, and waits until it is ready. Its keeper ends it when Maket ends without a word. */
const startService = async (command: string, expect: string | null, { dir, timeLimitMs }: Guide, { env, now, services }: Around): Promise<Service> => {
  let output = "";
  const { onText, found } = lookFor(expect);
  // `detached`, so that Ctrl+C in the terminal of Maket reaches only Maket, which then ends everything in its order.
  const keeper = spawn(process.execPath, [KEEPER, command], { cwd: dir, env, detached: true, stdio: ["pipe", "pipe", "pipe"] });
  const collect = (text: string): void => {
    output = (output + text).slice(-MAX_OUTPUT);
    onText(text);
  };
  keeper.stdout.setEncoding("utf8").on("data", collect);
  keeper.stderr.setEncoding("utf8").on("data", collect);
  // The keeper can end before the pipe to it is closed.
  keeper.stdin.on("error", () => {});
  const gone = new Promise<void>((done) => {
    keeper.on("exit", () => done());
    keeper.on("error", (e) => {
      collect(`The command can't be started: ${e.message}\n`);
      done();
    });
  });
  const end = async (): Promise<void> => {
    keeper.stdin.end();
    const timer = new AbortController();
    await Promise.race([gone, sleep(END_MS, undefined, { signal: timer.signal }).then(() => { killGroup(keeper.pid!); }, () => {})]);
    timer.abort();
    keeper.stdout.destroy();
    keeper.stderr.destroy();
    services.delete(end);
  };
  services.add(end);

  let stopCount = (): void => {};
  const late = new Promise<"late">((done) => { stopCount = afterAwake(Math.min(READY_MS, timeLimitMs), now, () => done("late")); });
  const ended = gone.then(() => "ended" as const);
  const settled = found.then(async () => {
    stopCount();
    await sleep(SETTLED_MS);
    return "ready" as const;
  });
  const how = await Promise.race([ended, settled, late]);
  stopCount();
  if (how === "ended") await sleep(LAST_MS);
  return { command, how, output: () => plain(output), forget: () => { output = ""; }, end };
};

/** Runs the steps of a guide one after the other, and ends everything that it started. */
export const followGuide = async (i: Guide, around: Around): Promise<Followed> => {
  const running: Service[] = [];
  /** What the commands that run have printed since they were ready. It often says why a later step failed. */
  const since = async (): Promise<string> => {
    await sleep(LAST_MS);
    return running.map((s) => ({ command: s.command, text: s.output() })).filter(({ text }) => text.trim() !== "")
      .map(({ command, text }) => `\n\`${command}\` printed since it was ready:\n${text.slice(-MAX_SINCE)}`).join("");
  };
  const carry = async (index: number): Promise<Followed> => {
    const { run, expect, stays } = i.steps[index]!;
    around.checkMayStart();
    if (stays) {
      const service = await startService(run, expect, i, around);
      if (service.how !== "ready") {
        const output = `${service.output()}${await since()}`;
        await service.end();
        return { ok: false, index, why: service.how, output };
      }
      service.forget();
      running.push(service);
      return { ok: true };
    }
    const { onText, isFound } = lookFor(expect);
    const { exitCode, stopped, output } = await execute({ dir: i.dir, command: run, timeLimitMs: i.timeLimitMs }, around.env, around.now, around.groups, onText);
    const why = stopped ? "late" : exitCode !== 0 ? "failed" : isFound() ? null : "other text";
    return why === null ? { ok: true } : { ok: false, index, why, output: `${plain(output)}${await since()}` };
  };

  let index = 0;
  try {
    await stat(i.dir);
    for (; index < i.steps.length; index += 1) {
      const followed = await carry(index);
      if (!followed.ok) return followed;
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, index, why: "failed", output: (e as Error).message };
  } finally {
    // The last one that started ends first, because it can need the others.
    for (const service of running.toReversed()) await service.end();
  }
};
