import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { SessionEventSchema } from "@maket/contracts";
import type { SessionEvent } from "@maket/contracts";
import { begin as beginIn, readEnd, readLine } from "./stream.ts";
import type { Reading } from "./stream.ts";

/** The folder of the recorded sessions. */
const PROJECT = "/tmp/project";
const begin = beginIn(PROJECT);

/** Plays a recorded file as the adapter does: line by line until the session is over, or until the output ends. */
const eventsOf = (name: string): SessionEvent[] => {
  const [first, ...lines] = readFileSync(new URL(`./recorded/${name}.jsonl`, import.meta.url), "utf8").trimEnd().split("\n");
  const { exit, stderr } = JSON.parse(first!) as { exit: number | null; stderr: string };
  const events: SessionEvent[] = [];
  let reading: Reading = begin;
  for (const line of lines) {
    const read = readLine(reading, line);
    reading = read.reading;
    events.push(...read.events);
    if (read.isOver) return events.map((e) => SessionEventSchema.parse(e));
  }
  return [...events, ...readEnd(reading, { exitCode: exit, stderr, wasStopped: false })].map((e) => SessionEventSchema.parse(e));
};

const endOf = (name: string) => { const e = eventsOf(name).at(-1)!; assert.ok(e.kind === "ended"); return e; };
const line = (o: object): string => JSON.stringify(o);
const lastOf = (...lines: object[]) => {
  let reading: Reading = begin;
  let events: SessionEvent[] = [];
  for (const l of lines) ({ reading, events } = readLine(reading, line(l)));
  const e = events.at(-1);
  assert.ok(e?.kind === "ended");
  return e;
};

test("each kind of end has its outcome and its cause", () => {
  for (const [name, outcome, cause] of [
    ["finished", "finished", undefined], ["no-result", "finished", undefined], ["continued", "finished", undefined], ["refused", "finished", undefined],
    ["budget", "interrupted", "budget"], ["no-network", "interrupted", "network"], ["lost", "interrupted", "lost"],
    ["overloaded", "interrupted", "network"], ["limit-event", "interrupted", "limit"], ["limit-retry", "interrupted", "limit"], ["sign-in", "interrupted", "harness"], ["crash", "interrupted", "harness"],
  ] as const) assert.deepEqual([endOf(name).outcome, endOf(name).cause], [outcome, cause], name);
});

test("a plan limit names the time of the reset", () => {
  assert.equal(endOf("limit-event").until, "2026-12-27T15:00:00.000Z");
  assert.equal(endOf("limit-retry").until, "2026-12-27T15:00:00.000Z");
  assert.ok(eventsOf("limit-event").some((e) => e.kind === "limited" && e.until === "2026-12-27T15:00:00.000Z"));
});

test("a rate limit without a time is a plan limit without a time", () => {
  const end = lastOf({ type: "system", subtype: "api_retry", error: "rate_limit", error_status: 429 }, { type: "result", subtype: "success", is_error: true, api_error_status: 429, result: "Too many requests" });
  assert.deepEqual([end.cause, "until" in end], ["limit", false]);
});

test("tokens and cost are reported once for a session", () => {
  const usage = eventsOf("finished").filter((e) => e.kind === "usage");
  assert.equal(usage.length, 1);
  assert.ok(usage[0]!.tokens > 0 && usage[0]!.costUsd! > 0);
});

test("a session that continues reports only what the new start used", () => {
  // The recorded line also holds the total of the conversation: 0.00174244 dollars and 8095 new tokens.
  const [usage] = eventsOf("continued").filter((e) => e.kind === "usage");
  assert.deepEqual([usage?.tokens, usage?.costUsd], [2 + 347 + 54, 0.00017244]);
});

test("a session that reached its budget reports what it used", () => {
  const [usage] = eventsOf("budget").filter((e) => e.kind === "usage");
  assert.deepEqual([usage?.tokens, usage?.costUsd], [2 + 715 + 148, 0.00026819]);
});

test("a session without a result reports the tokens of its messages, each message once, and no cost", () => {
  assert.deepEqual(eventsOf("crash").filter((e) => e.kind === "usage"), [{ kind: "usage", tokens: 240 }]);
  const message = (output_tokens: number): string => line({ type: "assistant", message: { id: "m1", usage: { input_tokens: 1, output_tokens } } });
  const { reading } = readLine(readLine(begin, message(5)).reading, message(9));
  assert.deepEqual(readEnd(reading, { exitCode: 143, stderr: "", wasStopped: true }), [{ kind: "usage", tokens: 10 }, { kind: "ended", outcome: "stopped", reason: "The agent was stopped." }]);
});

test("the result is the structured one, or null when there is none", () => {
  assert.deepEqual([endOf("finished").result, endOf("continued").result, endOf("no-result").result], [{ word: "harbour" }, { word: "marmalade" }, null]);
});

test("a refused action names the tool and what it wanted", () => {
  assert.deepEqual(eventsOf("refused").filter((e) => e.kind === "denied"), [{ kind: "denied", action: "Write /tmp/outside.txt" }]);
  const denied = readLine(begin, line({
    type: "result", subtype: "success", is_error: false,
    permission_denials: [{ tool_name: "Bash", tool_input: { command: `echo ${"x".repeat(500)}` } }, { tool_name: "WebFetch", tool_input: { url: "https://example.com" } }, { tool_name: "Odd", tool_input: { n: 1 } }],
  })).events.flatMap((e) => (e.kind === "denied" ? [e.action] : []));
  assert.deepEqual([denied[0]!.startsWith("Bash echo xxx"), denied[0]!.length <= 200, ...denied.slice(1)], [true, true, "WebFetch https://example.com", "Odd"]);
});

test("a crash gives the end of the error output as the reason", () => {
  assert.match(endOf("crash").reason!, /TypeError: Cannot read properties/);
  const end = readEnd(begin, { exitCode: 1, stderr: `${"x".repeat(5000)}the end`, wasStopped: false }).at(-1)!;
  assert.ok(end.kind === "ended" && end.reason!.endsWith("the end") && end.reason!.length < 2100);
  const silent = readEnd(begin, { exitCode: 7, stderr: "", wasStopped: false }).at(-1)!;
  assert.ok(silent.kind === "ended");
  assert.match(silent.reason!, /7/);
});

test("an error that was overcome does not explain a later end", () => {
  const end = lastOf(
    { type: "system", subtype: "api_retry", error: "overloaded", error_status: 529 },
    { type: "assistant", message: { id: "m1", usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: "result", subtype: "success", is_error: true, api_error_status: 400, result: "The prompt is too long" },
  );
  assert.deepEqual([end.outcome, end.reason], ["failed", "The prompt is too long"]);
});

test("an error that is the fault of the request is a failed session with its text", () => {
  const end = lastOf({ type: "assistant", error: "invalid_request", message: { id: "m1" } }, { type: "result", subtype: "success", is_error: true, api_error_status: 400, result: "The prompt is too long" });
  assert.deepEqual([end.outcome, end.cause, end.reason], ["failed", undefined, "The prompt is too long"]);
  const turns = lastOf({ type: "result", subtype: "error_max_turns", is_error: true, errors: ["Reached the maximum"] });
  assert.deepEqual([turns.outcome, turns.reason], ["failed", "Reached the maximum"]);
});

test("a model that does not exist, and an error of the service without a name, are not the fault of the task", () => {
  const errorOf = (error: string, status: number) => {
    const end = lastOf({ type: "assistant", error, message: { id: "m1" } }, { type: "result", subtype: "success", is_error: true, api_error_status: status, result: "Why" });
    return [end.outcome, end.cause, end.reason];
  };
  assert.deepEqual(errorOf("model_not_found", 404), ["interrupted", "harness", "Why"]);
  assert.deepEqual(errorOf("unknown", 403), ["interrupted", "harness", "Why"]);
  assert.deepEqual(errorOf("unknown", 502), ["interrupted", "network", "Why"]);
  assert.deepEqual(errorOf("unknown", 422), ["failed", undefined, "Why"]);
});

test("an allowed request is no limit, whatever is said about extra usage", () => {
  const read = readLine(begin, line({ type: "rate_limit_event", rate_limit_info: { status: "allowed", overageStatus: "rejected", resetsAt: 1798383600 } }));
  assert.deepEqual([read.events, read.isOver], [[], false]);
});

test("a line that is no JSON, or of a kind that is not known, changes nothing", () => {
  for (const l of ["", "Warning: old version", '{"type":"new_kind"}', '{"type":"result"', "null", "[]", "3", '{"type":"assistant"}', '{"type":"rate_limit_event"}']) {
    assert.deepEqual(readLine(begin, l).events, [], l);
  }
});

// What the agent does now

const uses = (name: string, input: object = {}): object => ({ type: "tool_use", id: "t", name, input });
/** The reports of one message that uses these tools. */
const reportsIn = (cwd: string, ...tools: object[]): string[] =>
  readLine(beginIn(cwd), line({ type: "assistant", message: { id: "m1", content: [{ type: "text", text: "I read it." }, ...tools] } })).events.flatMap((e) => (e.kind === "activity" ? [e.summary] : []));

test("each tool gives one report", () => {
  assert.deepEqual(eventsOf("activity").flatMap((e) => (e.kind === "activity" ? [e.summary] : [])), [
    "Reads service/src/main.ts", "Runs ls service/src", "Searches for NOTES_PORT in service", "Searches for **/*.ts in the project",
  ]);
  assert.deepEqual(reportsIn(PROJECT,
    uses("Write", { file_path: "/tmp/project/cli/new.ts" }), uses("Edit", { file_path: "/tmp/project/cli/old.ts" }), uses("Read", { file_path: "/etc/hosts" }),
    uses("Grep", { pattern: "a", path: "/tmp/project" }), uses("StructuredOutput", { word: "a" }), uses("WebFetch", { url: "https://example.com" }), uses("Read"), { type: "tool_use" },
  ), ["Changes cli/new.ts", "Changes cli/old.ts", "Reads /etc/hosts", "Searches for a in the project", "Writes its result", "Uses WebFetch", "Uses Read"]);
});

test("a path below the working folder is relative, also through a link", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "maket-stream-")));
  after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "real/src"), { recursive: true });
  mkdirSync(join(root, "real-other"));
  writeFileSync(join(root, "real/src/a.ts"), "");
  symlinkSync(join(root, "real"), join(root, "link"));
  for (const [cwd, path, shown] of [
    ["real", "link/src/a.ts", "src/a.ts"], ["link", "real/src/a.ts", "src/a.ts"], ["link", "link/src/a.ts", "src/a.ts"],
    // The agent is about to make this file and its folder.
    ["real", "link/new/b.ts", "new/b.ts"], ["real", "real-other/c.ts", join(root, "real-other/c.ts")],
  ] as const) assert.deepEqual(reportsIn(join(root, cwd), uses("Read", { file_path: join(root, path) })), [`Reads ${shown}`], `${cwd} ${path}`);
});

test("a long command with line breaks is one line of 200 characters", () => {
  const [short, long] = reportsIn(PROJECT, uses("Bash", { command: "cd cli\n  npm test\r\n" }), uses("Bash", { command: "echo one\n".repeat(100) }));
  assert.equal(short, "Runs cd cli npm test");
  assert.deepEqual([long!.length, long!.includes("\n"), long!.startsWith("Runs echo one echo one")], [200, false, true]);
});
