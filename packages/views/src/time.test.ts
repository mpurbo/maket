import assert from "node:assert/strict";
import { test } from "node:test";
import type { Effect, Event, EventData, NewItem } from "@maket/contracts";
import { timeOf, timesOf } from "./time.ts";

const at = (minute: number): string => new Date(Date.UTC(2026, 11, 27, 10, minute)).toISOString();
/** Each entry is [minute, data], or [minute, data, cause]. */
const numbered = (entries: [number, EventData, number?][]): Event[] => entries.map(([minute, data, cause], i) => ({ seq: i + 1, at: at(minute), cause: cause ?? null, data }));
const minutes = (events: Event[], now: number): [number, number] | null => {
  const time = timeOf(events, at(now));
  return time === null ? null : [time.workedMs / 60_000, time.stoodStillMs / 60_000];
};

const request: EventData = { kind: "change-requested", change: "c1", text: "Save notes", by: "owner" };
const phase = (name: "shaping" | "waiting-for-owner" | "building" | "closing" | "closed" | "stopped"): EventData => ({ kind: "phase-changed", phase: name });
const closed = phase("closed");
/** For each request, the minutes in which Maket waited for the owner. */
const waited = (events: Event[], now: number): number[] => timesOf(events, at(now)).map((t) => t.waitedForOwnerMs / 60_000);
const asks = (request: Effect): EventData => ({ kind: "effect-requested", request });
const waitRequested = asks({ id: "wait:1", kind: "wait-for-harness", role: "build", cause: "limit" });
const ready: EventData = { kind: "harness-ready", effect: "wait:1" };
const verify = asks({ id: "verify:a:1", kind: "verify-task", task: "a", result: { summary: "", decisions: [], standIns: [] } });
const failed: EventData = { kind: "effect-failed", effect: "verify:a:1", reason: "x" };
const item = (id: string, kind: NewItem["kind"]): EventData => ({ kind: "item-queued", item: { id, kind, text: "x", options: [], recommendation: null, blocks: true } });

test("overlapping reasons to stand still count once", () => {
  const events = numbered([[0, request], [10, waitRequested], [20, { kind: "slept", from: at(12), until: at(20) }], [30, ready], [40, closed]]);
  assert.deepEqual(timeOf(events, at(90)), { workedMs: 20 * 60_000, stoodStillMs: 20 * 60_000 });
});

test("the time runs until now, and ends when the request is complete or has stopped", () => {
  assert.equal(minutes([], 5), null);
  assert.deepEqual(minutes(numbered([[0, request]]), 7), [7, 0]);
  for (const end of [closed, phase("stopped")]) assert.deepEqual(minutes(numbered([[0, request], [5, end]]), 60), [5, 0]);
});

test("only the last request counts, and a request that was refused is none", () => {
  const events = numbered([[0, request], [5, closed], [20, request], [22, request], [22, { kind: "command-refused", reason: "Another request is active." }, 4]]);
  assert.deepEqual(minutes(events, 30), [10, 0]);
});

test("the time stands still while the guide waits for the owner", () => {
  const answered: EventData = { kind: "item-answered", item: "guide", answer: "complete without a checked guide", by: "owner" };
  assert.deepEqual(minutes(numbered([[0, request], [2, phase("closing")], [5, item("guide", "retry")], [25, answered], [27, closed]]), 60), [7, 20]);
});

test("the time in which the owner decides stands still", () => {
  assert.deepEqual(minutes(numbered([[0, request], [3, phase("waiting-for-owner")], [23, phase("building")]]), 30), [10, 20]);
});

test("a wait for the agent stands still only while nothing else is carried out", () => {
  const notify = asks({ id: "notify:1", kind: "notify", text: "x" });
  assert.deepEqual(minutes(numbered([[0, request], [2, verify], [4, waitRequested], [4, notify], [10, failed], [18, ready]]), 20), [12, 8]);
});

test("the time in which only the owner can go on stands still, also during the build", () => {
  const again: EventData = { kind: "item-answered", item: "missing:a", answer: "try again", by: "owner" };
  assert.deepEqual(minutes(numbered([[0, request], [2, verify], [2, item("missing:a", "retry")], [5, failed], [15, again]]), 20), [10, 10]);
  assert.deepEqual(minutes(numbered([[0, request], [5, item("spending", "spending")], [15, { kind: "limit-set", usd: 40, by: "owner" }]]), 20), [10, 10]);
  // A limit that was refused changes nothing.
  const refused = numbered([[0, request], [5, item("spending", "spending")], [15, { kind: "limit-set", usd: 1, by: "owner" }], [15, { kind: "command-refused", reason: "x" }, 3]]);
  assert.deepEqual(minutes(refused, 20), [5, 15]);
  // A temporary solution asks for nothing.
  assert.deepEqual(minutes(numbered([[0, request], [5, item("stand-in:a", "stand-in")]]), 20), [20, 0]);
});

test("the time in which Maket did not run stands still", () => {
  assert.deepEqual(minutes(numbered([[0, request], [5, verify], [45, { kind: "maket-started" }]]), 50), [10, 40]);
});

test("each accepted request has its own times, the oldest first", () => {
  const events = numbered([[0, request], [5, closed], [20, request], [22, request], [22, { kind: "command-refused", reason: "Another request is active." }, 4]]);
  assert.deepEqual(timesOf(events, at(30)).map((t) => t.workedMs / 60_000), [5, 10]);
  assert.deepEqual(timesOf([], at(30)), []);
});

test("a wait for the owner that is not over counts until now", () => {
  assert.deepEqual(waited(numbered([[0, request], [3, phase("waiting-for-owner")]]), 30), [27]);
  // Neither a notification nor somebody who looks ends the wait.
  const looked = numbered([[0, request], [3, phase("waiting-for-owner")], [3, asks({ id: "notify:1", kind: "notify", text: "x" })], [9, { kind: "viewer-looked", by: "owner" }]]);
  assert.deepEqual(waited(looked, 30), [27]);
});

test("a wait for the owner ends when the owner decides, and a second one is added", () => {
  const events = numbered([[0, request], [3, phase("waiting-for-owner")], [23, phase("building")], [40, phase("waiting-for-owner")], [45, phase("closing")], [50, closed]]);
  assert.deepEqual(waited(events, 90), [25]);
});

test("after a task has failed, the time in which nothing is carried out waits for the owner", () => {
  const events = numbered([[0, request], [2, verify], [5, failed], [5, item("set-aside:a", "set-aside")]]);
  assert.deepEqual([minutes(events, 65), waited(events, 65)], [[5, 60], [60]]);
  // Another task goes on.
  const other = numbered([[0, request], [2, item("set-aside:a", "set-aside")], [2, verify], [12, failed]]);
  assert.deepEqual([minutes(other, 20), waited(other, 20)], [[12, 8], [8]]);
  // An agent of another task waits for the plan limit.
  const limited = numbered([[0, request], [2, item("set-aside:a", "set-aside")], [2, waitRequested]]);
  assert.deepEqual([minutes(limited, 20), waited(limited, 20)], [[2, 18], [0]]);
});

test("a wait for Try again and for a higher limit counts, and a wait for the plan limit does not", () => {
  const again: EventData = { kind: "item-answered", item: "missing:a", answer: "try again", by: "owner" };
  assert.deepEqual(waited(numbered([[0, request], [2, verify], [2, item("missing:a", "retry")], [5, failed], [15, again]]), 20), [10]);
  assert.deepEqual(waited(numbered([[0, request], [5, item("spending", "spending")], [15, { kind: "limit-set", usd: 40, by: "owner" }]]), 20), [10]);
  assert.deepEqual(waited(numbered([[0, request], [4, waitRequested], [18, ready]]), 20), [0]);
  // While the plan limit holds the agents, the owner alone can't help.
  assert.deepEqual(waited(numbered([[0, request], [2, item("missing:a", "retry")], [4, waitRequested], [18, ready], [19, again]]), 20), [3]);
});

test("the time stands still while an agent answers a question of the owner", () => {
  const answers = asks({ id: "answer:c1:1:1", kind: "run-session", role: "answer", task: null, attempt: 1, notes: [] });
  const events = numbered([[0, request], [3, phase("waiting-for-owner")], [5, { kind: "question-asked", request: "c1", proposal: 1, text: "Why?", by: "owner" }], [5, answers], [9, { kind: "session-ended", effect: "answer:c1:1:1", outcome: "finished", result: {}, reason: null, tokens: 1 }], [13, phase("building")]]);
  assert.deepEqual([minutes(events, 20), waited(events, 20)], [[10, 10], [10]]);
});
