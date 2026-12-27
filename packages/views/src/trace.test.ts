import assert from "node:assert/strict";
import { test } from "node:test";
import { TraceLineSchema } from "@maket/contracts";
import type { EventData, TraceLine } from "@maket/contracts";
import { accepted, build, ended, log, merge, merged, prepare, prepared, verified, verify } from "./fixture.ts";
import { trace } from "./index.ts";

const events = log(
  [0, null, accepted("cli-notes", "service-notes")], // 1
  [0, 1, prepare("cli-notes", 1)], // 2
  [0, 1, prepare("service-notes", 1)], // 3
  [1, 2, prepared("cli-notes", 1)], // 4
  [1, 4, build("cli-notes", 1)], // 5
  [2, 3, prepared("service-notes", 1)], // 6
  [3, 5, ended("build:cli-notes:1", 500)], // 7
  [3, 7, verify("cli-notes", 1)], // 8
  [4, 8, verified("cli-notes", 1, "The lines are joined")], // 9
  [4, 9, { kind: "task-changed", task: "cli-notes", status: "preparing", notes: ["The lines are joined"] }], // 10
  [4, 9, prepare("cli-notes", 2)], // 11
  [5, 11, prepared("cli-notes", 2)], // 12
  [5, 12, build("cli-notes", 2)], // 13
  [6, 13, ended("build:cli-notes:2", 400)], // 14
  [6, 14, verify("cli-notes", 2)], // 15
  [7, 15, verified("cli-notes", 2, null)], // 16
  [7, 16, merge("cli-notes", 2)], // 17
  [8, 17, merged("cli-notes", 2)], // 18
  [8, 18, prepare("e2e-notes", 1)], // 19
);
const lineOf = (lines: TraceLine[], seq: number): TraceLine => lines.find((l) => l.seq === seq)!;

test("the trace of a task holds its attempts and the problem of the first one", () => {
  const lines = trace(events, "cli-notes");
  assert.deepEqual(lines.map((l) => TraceLineSchema.parse(l)), lines);
  const text = lines.map((l) => l.text).join("\n");
  assert.match(text, /Attempt 1[\s\S]*The lines are joined[\s\S]*Attempt 2[\s\S]*Merged/);
  assert.equal(text.match(/^Attempt \d/gm)?.length, 2);
  assert.equal(lineOf(lines, 9).at, "2026-12-24T10:00:04.000Z");
});

test("the trace of a task holds nothing of another task", () => {
  assert.doesNotMatch(JSON.stringify(trace(events, "cli-notes")), /service-notes|e2e-notes/);
  assert.deepEqual(trace(events, "service-notes").map((l) => l.seq), [3, 6]);
  assert.deepEqual(trace(events, "unknown"), []);
});

test("each line is indented below its cause, and each attempt starts at the left", () => {
  assert.deepEqual(trace(events, "cli-notes").map((l) => [l.seq, l.depth]), [
    [2, 0], [4, 1], [5, 2], [7, 3], [8, 4], [9, 5],
    [11, 0], [12, 1], [13, 2], [14, 3], [15, 4], [16, 5], [17, 6], [18, 7],
  ]);
});

test("an interruption, the wait for the agent and a task that failed are in the trace", () => {
  // The text of the item is that of milestone 1. The trace shows the words of today.
  const item: EventData = { kind: "item-queued", item: { id: "set-aside:a", kind: "set-aside", text: "The task was set aside.\n- a long list", options: [], recommendation: null, blocks: false } };
  const lines = trace(log(
    [0, null, build("a", 3)],
    [1, 1, { kind: "session-ended", effect: "build:a:3", outcome: "interrupted", result: null, reason: "The network was lost.", tokens: 7 }],
    [1, 2, { kind: "effect-requested", request: { id: "wait:build:a:3", kind: "wait-for-harness", role: "build" } }],
    [2, 3, { kind: "harness-ready", effect: "wait:build:a:3" }],
    [3, 4, { kind: "effect-requested", request: { id: "build:a:3:r1", kind: "run-session", role: "build", task: "a", attempt: 3, notes: [] } }],
    [4, 5, { kind: "effect-failed", effect: "build:a:3:r1", reason: "The disk is full" }],
    [4, 6, item],
  ), "a");
  assert.deepEqual(lines.map((l) => l.text), [
    "The agent builds the task", "The agent was interrupted after 7 tokens: The network was lost.", "Wait until the agent is available", "The agent is available",
    "The agent builds the task", "This could not be carried out: The disk is full", "The task failed 3 times",
  ]);
});

test("a repeated preparation is no new attempt, and a session that continues says so", () => {
  const again: EventData = { kind: "effect-requested", request: { id: "prepare:a:1:r2", kind: "prepare-task", task: "a" } };
  const resumed: EventData = { kind: "effect-requested", request: { id: "build:a:1:r1", kind: "run-session", role: "build", task: "a", attempt: 1, notes: [], resume: { session: "s-1", because: "interrupted" } } };
  const item: EventData = { kind: "item-queued", item: { id: "missing:a", kind: "retry", text: "x", options: ["try again"], recommendation: "try again", blocks: true } };
  const lines = trace(log([0, null, accepted("a")], [0, 1, prepare("a", 1)], [1, 2, resumed], [2, 3, again], [3, 4, item], [4, 4, prepare("a", 2)]), "a");
  assert.deepEqual(lines.map((l) => [l.text, l.depth]), [
    ["Attempt 1: prepare a clean folder", 0], ["The agent continues where it stopped", 1], ["Prepare a clean folder again, for the same attempt", 2], ["Maket waits until you try again", 3], ["Attempt 2: prepare a clean folder", 0],
  ]);
});

test("the trace says why a session waits, and until when", () => {
  const wait: EventData = { kind: "effect-requested", request: { id: "wait:build:a:1", kind: "wait-for-harness", role: "build", cause: "limit" } };
  const why = (reason: string, until: string | null): EventData => ({ kind: "harness-waits", effect: "wait:build:a:1", cause: "limit", reason, until });
  const held: EventData = { kind: "session-held", request: { id: "review:b:1:1", kind: "run-session", role: "review", task: "b", attempt: 1, notes: [] } };
  const limit: EventData = { kind: "item-queued", item: { id: "spending", kind: "spending", text: "x", options: [], recommendation: null, blocks: true } };
  const events = log([0, null, build("a", 1)], [1, 1, wait], [1, 2, why("The limit is reached", "2026-12-24T12:00:00.000Z")], [2, 2, why("No network", null)], [3, 1, held], [4, 5, limit]);
  assert.deepEqual(trace(events, "a").map((l) => l.text), [
    "The agent builds the task", "Wait until the agent is available", "The agent is not available until 2026-12-24T12:00:00.000Z: The limit is reached", "The agent is not available: No network",
  ]);
  assert.deepEqual(trace(events, "b").map((l) => l.text), ["Review 1 starts later, because no agent can start now", "Maket waits for a new spending limit"]);
});

test("the packages that a task adds stand below its check", () => {
  const packages = [{ name: "yaml", version: "2.8.0", file: "cli/package.json" }, { name: "zod", version: "^4", file: "cli/package.json" }];
  const checked: EventData = { kind: "task-verified", effect: "verify:a:1", risks: [], report: { ok: true, problems: [], proven: [] }, standIns: [], packages };
  const lines = trace(log([0, null, verify("a", 1)], [1, 1, checked]), "a");
  assert.deepEqual(lines.map((l) => [l.depth, l.text]), [[0, "Run the checks"], [1, "All checks passed"], [2, "New package: yaml 2.8.0"], [2, "New package: zod ^4"]]);
});

test("the trace uses the terms of the Build Dashboard", () => {
  const lines = trace(log(
    [0, null, verify("a", 1)],
    [1, 1, { kind: "task-verified", effect: "verify:a:1", risks: ["money"], report: { ok: true, problems: [], proven: [] }, standIns: [{ id: "store", behaviours: [], insteadOf: "a file store", todo: "Write it" }] }],
    [1, 2, { kind: "effect-requested", request: { id: "review:a:1:1", kind: "run-session", role: "review", task: "a", attempt: 1, notes: [] } }],
    [2, 3, ended("review:a:1:1", 1)],
    [2, 4, merge("a", 1)],
    [3, 5, merged("a", 1)],
    [3, 6, { kind: "item-queued", item: { id: "stand-in:store", kind: "stand-in", text: "A stand-in is used instead of a file store.", options: [], recommendation: null, blocks: false } }],
  ), "a");
  assert.deepEqual(lines.slice(2).map((l) => l.text), [
    "Review 1 starts", "The agent finished after 1 token", "Merge into the branch of the request", "Merged as c0ffee1", "Temporary solution: Used instead of a file store",
  ]);
});

test("a later change that uses the same task id starts again with attempt 1", () => {
  const lines = trace(log([0, null, accepted("a")], [0, 1, prepare("a", 1)], [9, null, accepted("a")], [9, 3, prepare("a", 1)]), "a");
  assert.deepEqual(lines.map((l) => l.text.slice(0, 9)), ["Attempt 1", "Attempt 1"]);
});

test("the trace says how to open the conversation of a session", () => {
  const lines = trace(log(
    [0, null, build("a", 1)],
    [1, 1, { kind: "session-started", effect: "build:a:1", session: "s-1", command: "cd /tmp/a && open s-1" }],
    [2, 1, { kind: "session-started", effect: "build:a:1", session: "s-2" }],
  ), "a");
  assert.deepEqual(lines.map((l) => [l.seq, l.depth, l.text]), [[1, 0, "The agent builds the task"], [2, 1, "To open the conversation: cd /tmp/a && open s-1"]]);
});
