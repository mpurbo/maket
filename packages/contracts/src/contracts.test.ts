import assert from "node:assert/strict";
import { test } from "node:test";
import { BuildResultSchema, EventSchema, ReadinessSchema, resultSchemas, SessionEventSchema, SessionRequestSchema, TaskSchema } from "@maket/contracts";
import type { Event } from "@maket/contracts";

test("an event survives JSON and the schema", () => {
  const event: Event = { seq: 1, at: "2026-12-24T10:00:00.000Z", cause: null, data: { kind: "change-requested", change: "c1", text: "Save notes", by: "owner" } };
  assert.deepEqual(EventSchema.parse(JSON.parse(JSON.stringify(event))), event);
});

test("an unknown key is refused", () => {
  assert.equal(TaskSchema.safeParse({ id: "t", title: "T", part: "service", behaviours: [], paths: [], needs: [], steps: 1, extra: 1 }).success, false);
});

test("each role has a JSON Schema for its result", () => {
  assert.deepEqual(Object.keys(resultSchemas).sort(), ["answer", "build", "guide", "plan", "read", "review", "shape"]);
  assert.equal((resultSchemas.review as { type: string }).type, "object");
});

const parsed = (data: unknown): unknown => EventSchema.parse({ seq: 1, at: "2026-12-27T10:00:00.000Z", cause: null, data }).data;

test("what is known about a session before its end is an event", () => {
  for (const data of [
    { kind: "session-started", effect: "plan:1", session: "s-1" },
    { kind: "session-started", effect: "plan:1", session: "s-1", command: "agent --resume s-1" },
    { kind: "harness-waits", effect: "wait:plan:1", cause: "limit", reason: "The limit is reached", until: "2026-12-27T15:00:00.000Z" },
    { kind: "harness-waits", effect: "wait:plan:1", cause: "network", reason: "No answer", until: null },
  ]) assert.deepEqual(parsed(data), data);
  assert.throws(() => parsed({ kind: "harness-waits", effect: "wait:plan:1", cause: "weather", reason: "Rain", until: null }));
});

test("the end of a session can say why it was interrupted, what it cost and what was refused, and needs none of it", () => {
  const end = { kind: "session-ended", effect: "plan:1", outcome: "interrupted", result: null, reason: null, tokens: 1 };
  const more = { ...end, cause: "limit", until: "2026-12-27T15:00:00.000Z", costUsd: 0.5, denied: ["Write /etc/hosts"] };
  assert.deepEqual([parsed(end), parsed(more)], [end, more]);
});

test("a session can be requested again with what it continues, and a wait can name its cause", () => {
  const session = { id: "plan:1", kind: "run-session", role: "plan", task: null, attempt: 1, notes: [] };
  const wait = { id: "wait:plan:1", kind: "wait-for-harness", role: "plan" };
  for (const request of [
    session, { ...session, resume: { session: "s-1", because: "interrupted" }, budgetUsd: 2 }, { ...session, resume: { session: "s-1", because: "missing" } },
    wait, { ...wait, cause: "limit", until: "2026-12-27T15:00:00.000Z" },
  ]) assert.deepEqual(parsed({ kind: "effect-requested", request }), { kind: "effect-requested", request });
});

test("the result of a build can name what is missing", () => {
  const result = { summary: "", decisions: [], standIns: [], missing: [{ what: "The program ffmpeg", why: "The task converts sound" }] };
  assert.deepEqual(BuildResultSchema.parse(result), result);
  assert.match(JSON.stringify(resultSchemas.build), /"missing"/);
});

test("the port of a harness knows a budget, a parent trace, the end of the sign-in and the cause of an end", () => {
  const request = { id: "plan:1", role: "plan", task: null, attempt: 1, cwd: "/tmp", prompt: "Plan", resultSchema: {}, canWrite: false, canRead: false, timeLimitMs: 1, budgetUsd: 2, traceParent: "00-1-2-01" };
  assert.deepEqual(SessionRequestSchema.parse(request), request);
  assert.deepEqual(ReadinessSchema.parse({ ready: true, signInEndsAt: "2027-01-08T00:00:00.000Z" }), { ready: true, signInEndsAt: "2027-01-08T00:00:00.000Z" });
  for (const event of [{ kind: "started", session: "s-1", command: "agent --resume s-1" }, { kind: "ended", outcome: "interrupted", cause: "budget", until: "2026-12-27T15:00:00.000Z" }]) {
    assert.deepEqual(SessionEventSchema.parse(event), event);
  }
});
