import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EventSchema } from "@maket/contracts";
import type { Event, EventData, Problem } from "@maket/contracts";
import { accepted, build, ended, log, merge, merged, prepare, prepared, verified, verify } from "./fixture.ts";
import { spans, traceParent } from "./index.ts";
import type { Span } from "./index.ts";

const PROJECT = "0b8f6c1e-3a52-4c0e-9d5b-6a1f2e7c4d10";
/** The log of a run of the example, recorded with milestone 1b. */
const complete: Event[] = readFileSync(new URL("./logs/milestone-1b-complete.jsonl", import.meta.url), "utf8").trimEnd().split("\n").map((line) => EventSchema.parse(JSON.parse(line)));
const requested = (change: string): EventData => ({ kind: "change-requested", change, text: "A secret plan", by: "owner" });
const named = (all: Span[], name: string): Span[] => all.filter((s) => s.name === name);
const only = (all: Span[], name: string): Span => {
  assert.equal(named(all, name).length, 1, `${name}: ${all.map((s) => s.name).join(", ")}`);
  return named(all, name)[0]!;
};

test("every span of a complete run has a parent except the run, and each parent starts before its child", () => {
  const all = spans(complete, PROJECT);
  const run = only(all, "request");
  assert.deepEqual(all.filter((s) => s.parentSpanId === null), [run]);
  for (const s of all) {
    assert.match(s.traceId, /^[0-9a-f]{32}$/);
    assert.match(s.spanId, /^[0-9a-f]{16}$/);
    assert.ok(s.start <= s.end, s.name);
    if (s === run) continue;
    const parent = all.find((p) => p.spanId === s.parentSpanId);
    assert.ok(parent !== undefined, `${s.name} has no parent`);
    assert.ok(parent.start <= s.start && parent.end >= s.end, `${s.name} is not inside ${parent.name}`);
    assert.equal(parent.traceId, s.traceId);
  }
  assert.equal(new Set(all.map((s) => s.spanId)).size, all.length);
  assert.deepEqual([run.start, run.end], [complete[0]!.at, complete.find((e) => e.data.kind === "phase-changed" && e.data.phase === "closed")!.at]);
});

test("a task holds its sessions and its checks, and the failed first attempt of the command line tool is an error", () => {
  const all = spans(complete, PROJECT);
  assert.deepEqual(named(all, "task").map((s) => s.attributes["task"]).sort(), ["cli-notes", "e2e-notes", "service-notes"]);
  const task = named(all, "task").find((s) => s.attributes["task"] === "cli-notes")!;
  const inside = all.filter((s) => s.parentSpanId === task.spanId);
  assert.deepEqual(inside.map((s) => [s.name, s.attributes["attempt"], s.isError]), [
    ["session build", 1, false], ["verify task", 1, true], ["session build", 2, false], ["verify task", 2, false], ["merge task", 2, false],
  ]);
  assert.deepEqual([task.isError, task.attributes["attempt"]], [false, 2]);
  assert.deepEqual(named(all, "session plan").map((s) => s.parentSpanId), [only(all, "request").spanId]);
});

test("the check of the guide is a span, and one that found a problem is an error", () => {
  const operates = { title: "", intro: "", start: [], test: [], stop: [], configure: [], problems: [] };
  const events = (problems: Problem[]): Event[] => ([
    [null, { kind: "change-requested", change: "c1", text: "Save notes", by: "owner" }],
    [1, { kind: "effect-requested", request: { id: "guide:2", kind: "run-session", role: "guide", task: null, attempt: 2, notes: [] } }],
    [2, { kind: "session-ended", effect: "guide:2", outcome: "finished", result: operates, reason: null, tokens: 5 }],
    [3, { kind: "effect-requested", request: { id: "check-guide:2", kind: "check-guide", result: operates } }],
    [4, { kind: "guide-checked", effect: "check-guide:2", problems }],
  ] as [number | null, EventData][]).map(([cause, data], i) => ({ seq: i + 1, at: `2026-12-31T10:00:0${i}.000Z`, cause, data }));
  const seen = (problems: Problem[]) => spans(events(problems), PROJECT).map((s) => [s.name, s.attributes["attempt"], s.isError]);
  assert.deepEqual(seen([]), [["session guide", 2, false], ["check guide", 2, false]]);
  assert.deepEqual(seen([{ where: "guide", what: "x" }]).at(-1), ["check guide", 2, true]);
});

test("the spans hold no text of a prompt, a result or the owner", () => {
  const text = JSON.stringify(spans(complete, PROJECT));
  const request = complete[0]!.data;
  assert.ok(request.kind === "change-requested");
  // Every text of the log that has a space in it is written by a person or an agent.
  const texts = (value: unknown): string[] => (typeof value === "string" ? value.split("\n").filter((line) => line.trim().includes(" ")) : typeof value === "object" && value !== null ? Object.values(value).flatMap(texts) : []);
  const all = [...new Set([...texts(request.text), ...texts(complete.map((e) => e.data))])].map((t) => t.trim());
  assert.ok(all.length > 100);
  assert.deepEqual(all.filter((t) => text.includes(t)), []);
  assert.ok(!text.includes("/"), "No path");
});

test("a session says its role, how it ended, and what it used", () => {
  const all = spans(log(
    [0, null, requested("20261227072439-1")], // 1
    [0, 1, accepted("a")], // 2
    [1, 1, prepare("a", 1)], // 3
    [2, 3, prepared("a", 1)], // 4
    [2, 4, build("a", 1)], // 5
    [5, 5, { kind: "session-started", effect: "build:a:1", session: "s-1" }], // 6
    [9, 5, { kind: "session-ended", effect: "build:a:1", outcome: "interrupted", cause: "limit", result: null, reason: "A secret reason", tokens: 7, costUsd: 0.25 }], // 7
  ), PROJECT);
  assert.deepEqual(all, [{
    traceId: "0b8f6c1e3a524c0e0202612270724391", spanId: "0000000000000005", parentSpanId: "0000000000000003", name: "session build",
    start: "2026-12-24T10:00:02.000Z", end: "2026-12-24T10:00:09.000Z", isError: false,
    attributes: { role: "build", task: "a", attempt: 1, outcome: "interrupted", cause: "limit", tokens: 7, cost: 0.25 },
  }]);
});

test("a task that failed, an effect that could not be carried out and a request that has stopped are errors", () => {
  const all = spans(log(
    [0, null, requested("r-1")], [0, 1, prepare("a", 1)], [1, 2, prepared("a", 1)], [1, 3, build("a", 1)], [2, 4, ended("build:a:1", 5)],
    [2, 5, verify("a", 1)], [3, 6, { kind: "effect-failed", effect: "verify:a:1", reason: "The disk is full" }],
    [3, 7, { kind: "task-changed", task: "a", status: "set-aside", notes: ["x"] }],
    [4, 7, { kind: "phase-changed", phase: "stopped" }],
  ), PROJECT);
  assert.deepEqual(all.map((s) => [s.name, s.isError, s.attributes["outcome"]]), [["session build", false, "finished"], ["verify task", true, "failed"], ["task", true, "failed"], ["request", true, "stopped"]]);
});

test("each request is a trace of its own, and one that was refused is none", () => {
  const closed: EventData = { kind: "phase-changed", phase: "closed" };
  const one = (id: string, at: number): [number, number | null, EventData][] => [[at, null, requested(id)], [at, null, prepare("a", 1)], [at, null, merge("a", 1)], [at + 1, at === 0 ? 3 : 10, merged("a", 1)], [at + 1, null, { kind: "task-changed", task: "a", status: "merged", notes: [] }]];
  const all = spans(log(...one("r-1", 0), [1, null, requested("r-9")], [1, 6, { kind: "command-refused", reason: "Another request is active." }], [2, null, closed],
    ...one("r-2", 5).map(([at, cause, d], i): [number, number | null, EventData] => [at, i === 3 ? 11 : cause, d]), [7, null, closed]), PROJECT);
  assert.deepEqual(all.map((s) => [s.name, s.traceId.slice(-2)]), [["merge task", "01"], ["task", "01"], ["request", "01"], ["merge task", "02"], ["task", "02"], ["request", "02"]]);
  assert.notEqual(named(all, "task")[0]!.spanId, named(all, "task")[1]!.spanId);
});

test("the parent of a session is known when it starts", () => {
  const session = spans(complete, PROJECT).find((s) => s.name === "session build")!;
  const change = complete[0]!.data.kind === "change-requested" ? complete[0]!.data.change : "";
  assert.equal(traceParent(PROJECT, change, Number.parseInt(session.spanId, 16)), `00-${session.traceId}-${session.spanId}-01`);
  // The tenth request of a second does not get the trace of the first one.
  assert.notEqual(traceParent(PROJECT, "20261227072439-1", 1), traceParent(PROJECT, "20261227072439-10", 1));
  assert.match(traceParent("x", "y", 1), /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
});
