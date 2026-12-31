import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";
import type { Checks, Followed } from "@maket/contracts";
import { afterAwake, killGroup, MAX_OUTPUT } from "./processes.ts";

type Guide = Parameters<Checks["follow"]>[0];
type Around = { env: Record<string, string>; now: () => number; kept: Set<() => Promise<void>>; checkMayStart(): void };

const KEEPER = join(import.meta.dirname, "keeper.ts");
/** How long a command that keeps running may take until it is ready. */
const READY_MS = 2 * 60_000;
/** A command that has printed its text must still run after this time. */
const SETTLED_MS = 1000;
/** How long the last output of a program may take to arrive. */
const LAST_MS = 100;
/** How long a command may take to end when Maket ends it. */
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

type Command = { command: string; gone: Promise<number | null>; output(): string; forget(): void; end(): Promise<void> };

/** Starts a command of the guide. Its keeper ends it when Maket ends without a word. `gone` gives the exit code. */
const startCommand = (command: string, onText: (text: string) => void, { dir }: Guide, { env, kept }: Around): Command => {
  let output = "";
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
  const closed = new Promise<void>((done) => keeper.on("close", () => done()));
  const gone = new Promise<number | null>((done) => {
    // A process that left the group can still hold the output, so the wait for the last text is short.
    keeper.on("exit", (code) => void Promise.race([closed, sleep(LAST_MS)]).then(() => done(code)));
    keeper.on("error", (e) => {
      collect(`The command can't be started: ${e.message}\n`);
      done(null);
    });
  });
  const end = async (): Promise<void> => {
    keeper.stdin.end();
    const timer = new AbortController();
    await Promise.race([gone, sleep(END_MS, undefined, { signal: timer.signal }).then(() => { killGroup(keeper.pid!); }, () => {})]);
    timer.abort();
    keeper.stdout.destroy();
    keeper.stderr.destroy();
    kept.delete(end);
  };
  kept.add(end);
  return { command, gone, output: () => plain(output), forget: () => { output = ""; }, end };
};

/** Runs the steps of a guide one after the other, and ends everything that it started. */
export const followGuide = async (i: Guide, around: Around): Promise<Followed> => {
  const running: Command[] = [];
  /** What the commands that run have printed since they were ready. It often says why a later step failed. */
  const since = async (): Promise<string> => {
    await sleep(LAST_MS);
    return running.map((s) => ({ command: s.command, text: s.output() })).filter(({ text }) => text.trim() !== "")
      .map(({ command, text }) => `\n\`${command}\` printed since it was ready:\n${text.slice(-MAX_SINCE)}`).join("");
  };
  const carry = async (index: number): Promise<Followed> => {
    const { run, expect, stays } = i.steps[index]!;
    around.checkMayStart();
    const { onText, found, isFound } = lookFor(expect);
    const command = startCommand(run, onText, i, around);
    let stopCount = (): void => {};
    const late = new Promise<"late">((done) => { stopCount = afterAwake(stays ? Math.min(READY_MS, i.timeLimitMs) : i.timeLimitMs, around.now, () => done("late")); });
    const ended = command.gone.then((exitCode) => (stays ? "ended" as const : exitCode !== 0 ? "failed" as const : isFound() ? null : "other text" as const));
    // Only a command that keeps running is good before it ends.
    const settled = stays ? [found.then(async () => {
      stopCount();
      await sleep(SETTLED_MS);
      return null;
    })] : [];
    const why = await Promise.race([ended, late, ...settled]);
    stopCount();
    if (why === null && stays) {
      command.forget();
      running.push(command);
      return { ok: true };
    }
    const text = command.output();
    // A command that should keep running has another limit, and "late" says enough about it.
    const note = why === "late" && !stays ? `${text === "" || text.endsWith("\n") ? "" : "\n"}The command was stopped after ${i.timeLimitMs / 1000} seconds.\n` : "";
    const output = why === null ? "" : `${text}${note}${await since()}`;
    await command.end();
    return why === null ? { ok: true } : { ok: false, index, why, output };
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
    for (const command of running.toReversed()) await command.end();
  }
};
