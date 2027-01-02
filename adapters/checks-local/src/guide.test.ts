import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect, createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import type { Checks, Followed } from "@maket/contracts";
import { createLocalChecks } from "./index.ts";

const dir = mkdtempSync(join(tmpdir(), "maket-guide-"));
after(() => rmSync(dir, { recursive: true, force: true }));

type Step = Parameters<Checks["follow"]>[0]["steps"][number];
const step = (run: string, expect: string | null = null): Step => ({ run, expect, stays: false });
const stays = (run: string, expect: string | null = null): Step => ({ run, expect, stays: true });
const follow = (steps: Step[], timeLimitMs = 20_000, checks = createLocalChecks({ folder: join(dir, "checks") })): Promise<Followed> => checks.follow({ dir, steps, timeLimitMs });

/** A port that nothing uses now. */
const freePort = async (): Promise<number> => {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;
  await new Promise((done) => server.close(done));
  return port;
};
const isOpen = (port: number): Promise<boolean> => new Promise((done) => {
  const socket = connect(port, "127.0.0.1", () => { socket.destroy(); done(true); });
  socket.on("error", () => done(false));
});
const isClosedWithin = async (port: number, ms: number): Promise<boolean> => {
  for (const end = Date.now() + ms; Date.now() < end; await pause(20)) if (!(await isOpen(port))) return true;
  return false;
};

writeFileSync(join(dir, "service.mjs"), `import { createServer } from "node:http";
const server = createServer((_, res) => { console.log("asked"); res.end("hello"); });
server.listen(Number(process.argv[2]), "127.0.0.1", () => console.log("The service listens"));
`);
writeFileSync(join(dir, "ask.mjs"), `console.log(await (await fetch("http://127.0.0.1:" + process.argv[2])).text());\n`);
const service = (port: number): Step => stays(`node service.mjs ${port}`, "listens");

test("[guide/3] a service keeps running while the next steps use it, and has ended afterwards", async () => {
  const port = await freePort();
  assert.deepEqual(await follow([step("echo ready > made.txt"), service(port), step(`node ask.mjs ${port}`, "hello"), step("cat made.txt", "ready")]), { ok: true });
  assert.equal(await isOpen(port), false);
});

const rows: [string, Step[], Followed][] = [
  ["prints the text and fails", [step(`node -e "console.log('ready'); process.exitCode = 3"`, "ready")], { ok: false, index: 0, why: "failed", output: "ready\n" }],
  ["keeps running, but ends at once", [stays(`node -e "console.log('ready')"`, "ready")], { ok: false, index: 0, why: "ended", output: "ready\n" }],
  ["prints another text", [step(`echo 2`, "1")], { ok: false, index: 0, why: "other text", output: "2\n" }],
  ["fails after a good step", [step("echo 1", "1"), step("echo no >&2; exit 1")], { ok: false, index: 1, why: "failed", output: "no\n" }],
  ["leaves a program behind", [stays("sleep 60 & echo ready", "ready")], { ok: false, index: 0, why: "ended", output: "ready\n" }],
];
for (const [what, steps, expected] of rows) test(`a guide with a step that ${what} does not work`, async () => assert.deepEqual(await follow(steps), expected));

test("a command that says nothing about its text must only end without an error", async () => {
  assert.deepEqual(await follow([step("true")]), { ok: true });
});

test("a text that arrives in two pieces, and one with colours, is found", async () => {
  assert.deepEqual(await follow([
    step(`printf 'Buy '; sleep 0.2; printf 'milk\\n'`, "Buy milk"), step(`printf '\\033[32mBuy\\033[0m milk\\r\\nCall Ana\\n'`, "Buy milk\nCall Ana"),
    stays(`printf '\\033[1mre'; sleep 0.2; printf 'ady\\033[0m\\n'; sleep 60`, "ready"),
  ]), { ok: true });
});

test("a text at the beginning of a long output is found", async () => {
  assert.deepEqual(await follow([step(`node -e "console.log('first'); for (let i = 0; i < 9000; i += 1) console.log('line ' + i)"`, "first")]), { ok: true });
});

test("a service that never says that it is ready is late, and is ended", async () => {
  const port = await freePort();
  const late = await follow([stays(`node service.mjs ${port}`, "never printed")], 1500);
  assert.deepEqual(late, { ok: false, index: 0, why: "late", output: "The service listens\n" });
  assert.equal(await isOpen(port), false);
});

test("a command that does not end is late", async () => {
  const late = await follow([step("echo begins; sleep 60", "begins")], 1500);
  assert.ok(!late.ok);
  assert.deepEqual([late.why, late.index, late.output], ["late", 0, "begins\nThe command was stopped after 1.5 seconds.\n"]);
});

test("when a later step fails, the output also has what the service printed since", async () => {
  const port = await freePort();
  const result = await follow([service(port), step(`node ask.mjs ${port}`, "good-bye")]);
  assert.ok(!result.ok);
  assert.deepEqual([result.index, result.why], [1, "other text"]);
  assert.match(result.output, /^hello\n[^]*node service\.mjs[^]*asked\n$/);
  assert.doesNotMatch(result.output, /listens/);
});

test("a command of a guide sees the variables that are given, and not those of Maket", async () => {
  process.env["MAKET_TEST_SECRET"] = "secret";
  const checks = createLocalChecks({ folder: join(dir, "checks"), env: { GIVEN: "yes" } });
  assert.deepEqual(await follow([step(`echo "$GIVEN-$MAKET_TEST_SECRET."`, "yes-."), stays(`echo "$GIVEN-$MAKET_TEST_SECRET."; sleep 60`, "yes-.")], 20_000, checks), { ok: true });
});

test("a folder that does not exist gives the reason", async () => {
  const result = await createLocalChecks({ folder: join(dir, "checks") }).follow({ dir: join(dir, "missing"), steps: [stays("sleep 1", "x")], timeLimitMs: 1000 });
  assert.ok(!result.ok);
  assert.match(result.output, /missing/);
});

test("[guide/4] when the process that called follow is killed, the service ends too", async () => {
  const port = await freePort();
  const caller = join(dir, "caller.ts");
  writeFileSync(caller, `import { createLocalChecks } from ${JSON.stringify(join(import.meta.dirname, "index.ts"))};
void createLocalChecks({ folder: ${JSON.stringify(join(dir, "checks"))} }).follow({ dir: ${JSON.stringify(dir)}, steps: [{ run: "node service.mjs ${port}", expect: "listens", stays: true }, { run: "touch begun.txt; sleep 60", expect: null, stays: false }], timeLimitMs: 60000 });
`);
  const child = spawn(process.execPath, [caller], { stdio: "ignore" });
  while (!existsSync(join(dir, "begun.txt"))) await pause(20);
  assert.equal(await isOpen(port), true);
  child.kill("SIGKILL");
  assert.equal(await isClosedWithin(port, 5000), true);
});

test("[guide/4] when the process that called follow is killed, a command that would end by itself ends too", async () => {
  const port = await freePort();
  const caller = join(dir, "caller-of-a-test.ts");
  writeFileSync(caller, `import { createLocalChecks } from ${JSON.stringify(join(import.meta.dirname, "index.ts"))};
void createLocalChecks({ folder: ${JSON.stringify(join(dir, "checks"))} }).follow({ dir: ${JSON.stringify(dir)}, steps: [{ run: "node service.mjs ${port}", expect: "listens", stays: false }], timeLimitMs: 60000 });
`);
  const child = spawn(process.execPath, [caller], { stdio: "ignore" });
  while (!(await isOpen(port))) await pause(20);
  child.kill("SIGKILL");
  assert.equal(await isClosedWithin(port, 5000), true);
});

test("stopAll ends a service", async () => {
  const port = await freePort();
  const checks = createLocalChecks({ folder: join(dir, "checks") });
  const running = follow([service(port), step("echo $$ > stop.txt; sleep 60")], 60_000, checks);
  while (!existsSync(join(dir, "stop.txt")) || readFileSync(join(dir, "stop.txt"), "utf8") === "") await pause(20);
  await checks.stopAll();
  assert.equal(await isOpen(port), false);
  assert.equal((await running).ok, false);
  assert.equal((await follow([step("true")], 1000, checks)).ok, false);
});
