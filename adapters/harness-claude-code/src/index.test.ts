import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { harnessConformance } from "@maket/conformance";
import type { Harness, SessionEvent, SessionRequest } from "@maket/contracts";
import type { ClaudeCodeSettings } from "./arguments.ts";
import { createClaudeCodeHarness, play } from "./index.ts";
import { startProgram } from "./process.ts";

const root = realpathSync(mkdtempSync(join(tmpdir(), "maket-claude-code-")));
after(() => rmSync(root, { recursive: true, force: true }));

const REPLAY = fileURLToPath(new URL("./replay.ts", import.meta.url));
const plain: ClaudeCodeSettings = { program: process.execPath, sandbox: true, tools: [], hosts: [], models: {}, apiKey: false, traceUrl: null };
const wordSchema = { type: "object", properties: { word: { type: "string" } }, required: ["word"], additionalProperties: false };

const request = (o: Partial<SessionRequest> = {}): SessionRequest => ({
  id: "build:a:1", role: "build", task: "a", attempt: 1, cwd: mkdtempSync(join(root, "cwd-")), prompt: "Create the file new.txt",
  resultSchema: wordSchema, canWrite: true, timeLimitMs: 10_000, ...o,
});
const harnessWith = (programArgs: string[], o: { settings?: () => Promise<ClaudeCodeSettings>; env?: Record<string, string> } = {}): Harness =>
  createClaudeCodeHarness({ settings: o.settings ?? (async () => plain), env: { PATH: process.env["PATH"], ...o.env }, reach: async () => true, programArgs });
const eventsOf = async (events: AsyncIterable<SessionEvent>): Promise<SessionEvent[]> => {
  const all: SessionEvent[] = [];
  for await (const e of events) all.push(e);
  return all;
};

harnessConformance("claude-code", async (scenario) => {
  const recorded = { "finishes": "finished", "fails": "failed", "is slow": "slow", "cannot write": "writes", "uses a tool": "activity" }[scenario];
  return { harness: harnessWith([REPLAY, recorded]), request: request({ canWrite: scenario !== "cannot write" }) };
});

test("the test program writes when it may, so the conformance suite proves something", async () => {
  const r = request();
  await eventsOf(harnessWith([REPLAY, "writes"]).run(r));
  assert.ok(existsSync(join(r.cwd, "new.txt")));
});

test("the output of a program becomes the events of a session, and the program has ended before the last one", async () => {
  for (const [name, outcome] of [["finished", "finished"], ["limit-event", "interrupted"], ["crash", "interrupted"]] as const) {
    const program = startProgram({ file: process.execPath, args: [REPLAY, name], cwd: root, env: {}, input: "" });
    let hasEnded = false;
    void program.ended.then(() => { hasEnded = true; });
    const events: SessionEvent[] = [];
    for await (const e of play(program, { kind: "started", session: "s-1" }, () => false, root)) {
      events.push(e);
      if (e.kind === "ended") assert.ok(hasEnded, name);
    }
    assert.deepEqual(events[0], { kind: "started", session: "s-1" });
    const end = events.at(-1);
    assert.ok(end?.kind === "ended");
    assert.equal(end.outcome, outcome, name);
  }
});

test("settings that can't be read end the session as interrupted, with the reason", async () => {
  const broken = harnessWith([REPLAY, "finished"], { settings: async () => { throw new Error("settings.json has a wrong field"); } });
  const events = await eventsOf(broken.run(request()));
  assert.equal(events[0]?.kind, "started");
  assert.deepEqual(events.slice(1), [{ kind: "ended", outcome: "interrupted", cause: "harness", reason: "settings.json has a wrong field" }]);
  assert.deepEqual(await broken.check(), { ready: false, reason: "settings.json has a wrong field", until: null });
});

test("a program that does not exist ends the session as interrupted, after it started", async () => {
  const events = await eventsOf(harnessWith([], { settings: async () => ({ ...plain, program: "/nowhere/claude" }) }).run(request()));
  const end = events.at(-1);
  assert.ok(events[0]?.kind === "started" && end?.kind === "ended");
  assert.deepEqual([end.outcome, end.cause], ["interrupted", "harness"]);
  assert.match(end.reason!, /\/nowhere\/claude/);
});

/** A program that writes down how it was started, and then finishes. */
const witness = (): string => {
  const script = join(mkdtempSync(join(root, "witness-")), "program.js");
  writeFileSync(script, `
    let input = "";
    process.stdin.on("data", (d) => { input += d; }).on("end", () => {
      require("node:fs").writeFileSync("seen.json", JSON.stringify({ args: process.argv.slice(2), input, env: process.env }));
      console.log(JSON.stringify({ type: "result", subtype: "success", is_error: false, structured_output: { word: "a" }, usage: {} }));
    });
  `);
  return script;
};
type Seen = { args: string[]; input: string; env: Record<string, string> };
const seenIn = (r: SessionRequest): Seen => JSON.parse(readFileSync(join(r.cwd, "seen.json"), "utf8")) as Seen;

test("the instructions go through standard input, and a continued session gets the message in place of them", async () => {
  const harness = harnessWith([witness()], { env: { GITHUB_TOKEN: "t" } });
  const r = request();
  const [started] = await eventsOf(harness.run(r));
  assert.ok(started?.kind === "started");
  const first = seenIn(r);
  assert.equal(first.input, r.prompt);
  assert.equal(first.args[first.args.indexOf("--session-id") + 1], started.session);
  assert.ok(!("GITHUB_TOKEN" in first.env));

  const [again] = await eventsOf(harness.resume(r, started.session, "Go on"));
  const second = seenIn(r);
  assert.deepEqual([again?.kind === "started" && again.session, second.input, second.args[second.args.indexOf("--resume") + 1]], [started.session, "Go on", started.session]);
});

test("a person can open the session with the command of its start", async () => {
  const cwd = mkdtempSync(join(root, "with a space "));
  const startOf = async (env: Record<string, string>) => {
    const [started] = await eventsOf(harnessWith([REPLAY, "finished"], { settings: async () => ({ ...plain, program: process.execPath }), env }).run(request({ cwd })));
    assert.ok(started?.kind === "started");
    return started;
  };
  const plainly = await startOf({});
  assert.equal(plainly.command, `cd '${cwd}' && ${process.execPath} --resume ${plainly.session}`);
  // The conversation is stored in this folder, so without it the command would not find the session.
  const elsewhere = await startOf({ CLAUDE_CONFIG_DIR: "/tmp/my config" });
  assert.equal(elsewhere.command, `cd '${cwd}' && env 'CLAUDE_CONFIG_DIR=/tmp/my config' ${process.execPath} --resume ${elsewhere.session}`);
});

test("another harness can stop a session that was left over", async () => {
  const events: SessionEvent[] = [];
  for await (const e of harnessWith([REPLAY, "slow"]).run(request())) {
    events.push(e);
    if (e.kind === "started") void harnessWith([REPLAY, "slow"]).stop(e.session);
  }
  const end = events.at(-1);
  assert.ok(end?.kind === "ended");
  assert.deepEqual([end.outcome, end.cause], ["interrupted", "harness"]);
});
