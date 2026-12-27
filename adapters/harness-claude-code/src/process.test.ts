import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { startProgram, stopLeftOver } from "./process.ts";
import type { Program } from "./process.ts";

/** A small Node program in place of the real one. */
const program = (code: string, o: Partial<Program> = {}): Program =>
  ({ file: process.execPath, args: ["-e", code], cwd: process.cwd(), env: { PATH: process.env["PATH"] ?? "" }, input: "", ...o });

const linesOf = async (lines: AsyncIterable<string>): Promise<string[]> => {
  const all: string[] = [];
  for await (const l of lines) all.push(l);
  return all;
};

const isAlive = (pid: number): boolean => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
const isGone = async (pid: number): Promise<boolean> => {
  for (let i = 0; i < 100 && isAlive(pid); i += 1) await sleep(20);
  return !isAlive(pid);
};

test("a line that arrives in two pieces, with a character of several bytes, is one line", async () => {
  const p = startProgram(program(`
    const bytes = Buffer.from("caf\\u00e9 \\u{1F3E0}\\nlast");
    process.stdout.write(bytes.subarray(0, 4));
    setTimeout(() => process.stdout.write(bytes.subarray(4, 8)), 100);
    setTimeout(() => process.stdout.write(bytes.subarray(8)), 200);
  `));
  assert.deepEqual(await linesOf(p.lines), ["café 🏠", "last"]);
  assert.deepEqual(await p.ended, { exitCode: 0, stderr: "" });
});

test("a line separator inside a text of JSON does not end the line", async () => {
  const p = startProgram(program(`console.log(JSON.stringify({ text: "a\\u2028b" }))`));
  assert.deepEqual((await linesOf(p.lines)).map((l) => JSON.parse(l)), [{ text: "a\u2028b" }]);
});

test("the program gets its input, its folder and only the given variables", async () => {
  const p = startProgram(program(`process.stdin.on("data", (d) => console.log(String(d), process.cwd(), process.env.HOME))`, { input: "hello", cwd: "/" }));
  assert.deepEqual(await linesOf(p.lines), ["hello / undefined"]);
});

test("the exit code and the error output are reported", async () => {
  const p = startProgram(program(`console.error("bad"); process.exitCode = 3;`));
  await linesOf(p.lines);
  assert.deepEqual(await p.ended, { exitCode: 3, stderr: "bad\n" });
});

test("a program that ignores SIGTERM is killed after 5 seconds, with its children", { timeout: 20_000 }, async () => {
  const p = startProgram(program(`
    process.on("SIGTERM", () => {});
    const child = require("node:child_process").spawn("sleep", ["300"], { stdio: "inherit" });
    console.log(child.pid);
    setInterval(() => {}, 1000);
  `));
  let child = 0;
  for await (const l of p.lines) {
    child = Number(l);
    break;
  }
  const began = Date.now();
  await p.stop();
  assert.ok(Date.now() - began >= 4900);
  assert.equal((await p.ended).exitCode, null);
  assert.ok(await isGone(child));
});

test("a child that is left behind does not keep a finished program open", { timeout: 20_000 }, async () => {
  const p = startProgram(program(`
    const child = require("node:child_process").spawn("sleep", ["300"], { stdio: "inherit" });
    console.log(child.pid);
    child.unref();
  `));
  const [child] = await linesOf(p.lines);
  assert.equal((await p.ended).exitCode, 0);
  assert.ok(await isGone(Number(child)));
});

test("a file that does not exist gives an end with a reason, and no exception", async () => {
  const p = startProgram(program("", { file: "/nowhere/agent" }));
  assert.deepEqual(await linesOf(p.lines), []);
  const end = await p.ended;
  assert.equal(end.exitCode, null);
  assert.match(end.stderr, /\/nowhere\/agent/);
  await p.stop();
});

test("a program that does not read its input does no harm", async () => {
  const p = startProgram(program(`process.stdin.destroy(); console.log("done")`, { input: "x".repeat(5_000_000) }));
  assert.deepEqual(await linesOf(p.lines), ["done"]);
  assert.equal((await p.ended).exitCode, 0);
});

test("stopLeftOver ends a process that has the id in its arguments, and no other", { timeout: 20_000 }, async () => {
  const [id, other] = [randomUUID(), randomUUID()];
  const [ours, theirs] = [id, other].map((word) => spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)", word], { detached: true, stdio: "ignore" }));
  try {
    await Promise.all([once(ours!, "spawn"), once(theirs!, "spawn")]);
    await stopLeftOver(id);
    assert.deepEqual([isAlive(ours!.pid!), isAlive(theirs!.pid!)], [false, true]);
    // An id of another form could be a part of any command line.
    await stopLeftOver("node");
    await stopLeftOver("");
    assert.equal(isAlive(theirs!.pid!), true);
  } finally {
    theirs!.kill("SIGKILL");
  }
});

test("stopLeftOver also ends the commands that such a process started", { timeout: 20_000 }, async () => {
  const id = randomUUID();
  // The agent ends at once, and its command does not hear about it.
  const agent = spawn(process.execPath, ["-e", `
    const child = require("node:child_process").spawn("sleep", ["300"], { stdio: "ignore" });
    console.log(child.pid);
    setInterval(() => {}, 1000);
  `, id], { detached: true, stdio: ["ignore", "pipe", "ignore"] });
  const [first] = await once(agent.stdout!, "data") as [Buffer];
  const command = Number(String(first));
  try {
    await stopLeftOver(id);
    assert.deepEqual([isAlive(agent.pid!), await isGone(command)], [false, true]);
  } finally {
    if (isAlive(command)) process.kill(command, "SIGKILL");
  }
});
