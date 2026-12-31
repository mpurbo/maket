import assert from "node:assert/strict";
import { test } from "node:test";
import { HealthSchema } from "@maket/contracts";
import type { EventData, Phase, Problem, Role, Says } from "@maket/contracts";
import { accepted, build, ended, log, merge, merged, prepare } from "./fixture.ts";
import { health } from "./index.ts";
import { timeOf, timesOf } from "./time.ts";

/** The moment that is `seconds` after the first entry of a log. */
const after = (seconds: number): string => new Date(Date.parse(log([seconds, null, { kind: "maket-started" }])[0]!.at)).toISOString();
const asked: EventData = { kind: "change-requested", change: "c1", text: "Save notes", by: "owner" };
const NO_TIME = { workedMs: 0, stoodStillMs: 0, waitingForOwnerMs: 0 };
const NO_REVIEWS = { all: 0, refused: 0, findings: [] };

const phase = (to: Phase): EventData => ({ kind: "phase-changed", phase: to });
const session = (role: Role): EventData => ({ kind: "effect-requested", request: { id: `${role}:1`, kind: "run-session", role, task: null, attempt: 1, notes: [] } });
const notify: EventData = { kind: "effect-requested", request: { id: "notify:1", kind: "notify", text: "Please answer" } };

test("health counts merged tasks, first attempts and tokens", () => {
  const h = health(log(
    [0, null, session("shape")], [1, 1, ended("shape:1", 250)],
    [1, 2, session("plan")], [2, 3, ended("plan:1", 200)],
    [2, 4, accepted("a", "b", "c")],
    [2, 4, prepare("a", 1)], [2, 6, build("a", 1)], [3, 7, ended("build:a:1", 1000)], [3, 8, merge("a", 1)], [4, 9, merged("a", 1)],
    [4, 4, prepare("b", 1)], [4, 11, build("b", 1)], [5, 12, ended("build:b:1", 700)],
    [5, 13, prepare("b", 2)], [5, 14, build("b", 2)], [6, 15, ended("build:b:2", 800)], [6, 16, merge("b", 2)], [7, 17, merged("b", 2)],
    [8, 18, session("read")], [9, 19, ended("read:1", 50)],
  ), after(9));
  assert.deepEqual(h, {
    requests: 0, mergedTasks: 2, firstTime: 1, tokensPerMergedTask: 1500, workedMsPerMergedTask: 0,
    tokensByRole: { shape: 250, read: 50, plan: 200, build: 2500, review: 0, answer: 0, guide: 0 }, ...NO_TIME, reviews: NO_REVIEWS, feedback: [],
  });
  assert.deepEqual(HealthSchema.parse(h), h);
});

test("a repeated preparation is not a second attempt", () => {
  const again: EventData = { kind: "effect-requested", request: { id: "prepare:a:1:r2", kind: "prepare-task", task: "a" } };
  assert.equal(health(log([0, null, accepted("a")], [0, 1, prepare("a", 1)], [1, 2, again], [2, 3, merge("a", 1)], [3, 4, merged("a", 1)]), after(3)).firstTime, 1);
});

test("the reader has its own number of tokens", () => {
  const { tokensByRole } = health(log([0, null, session("shape")], [1, 1, ended("shape:1", 250)], [2, 2, session("read")], [3, 3, ended("read:1", 40)]), after(3));
  assert.deepEqual([tokensByRole.shape, tokensByRole.read], [250, 40]);
});

test("an empty log has no numbers per task", () => {
  assert.deepEqual(health([], after(0)), {
    requests: 0, mergedTasks: 0, firstTime: 0, tokensPerMergedTask: null, workedMsPerMergedTask: null,
    tokensByRole: { shape: 0, read: 0, plan: 0, build: 0, review: 0, answer: 0, guide: 0 }, ...NO_TIME, reviews: NO_REVIEWS, feedback: [],
  });
});

test("a task of a later change with the same id is counted on its own", () => {
  const h = health(log(
    [0, null, accepted("a")], [0, 1, prepare("a", 1)], [1, 2, merge("a", 1)], [2, 3, merged("a", 1)],
    [9, null, accepted("a")], [9, 5, prepare("a", 1)], [10, 6, merge("a", 1)], [11, 7, merged("a", 1)],
  ), after(11));
  assert.deepEqual([h.mergedTasks, h.firstTime], [2, 2]);
});

test("the times of all requests are added up, and those of the last one are the line Time", () => {
  const events = log(
    [0, null, asked], [10, 1, phase("waiting-for-owner")], [10, 2, notify], [70, null, session("shape")], [90, 4, phase("closed")],
    [200, null, asked], [230, 6, phase("waiting-for-owner")],
  );
  const now = after(300);
  const all = timesOf(events, now);
  assert.equal(all.length, 2);
  assert.deepEqual(timeOf(events, now), { workedMs: all.at(-1)!.workedMs, stoodStillMs: all.at(-1)!.stoodStillMs });

  const h = health(events, now);
  assert.equal(h.requests, 2);
  assert.equal(h.workedMs, all.reduce((n, t) => n + t.workedMs, 0));
  assert.equal(h.stoodStillMs, all.reduce((n, t) => n + t.stoodStillMs, 0));
  assert.equal(h.waitingForOwnerMs, all.reduce((n, t) => n + t.waitedForOwnerMs, 0));
  assert.ok(h.workedMs > 0 && h.stoodStillMs > 0 && h.waitingForOwnerMs > 0);
});

test("the time for each merged task is the time in which Maket worked, and not the time that stood still", () => {
  const h = health(log(
    [0, null, asked], [10, 1, phase("waiting-for-owner")], [70, 2, phase("building")],
    [70, 3, accepted("a", "b")], [70, 3, prepare("a", 1)], [80, 5, merge("a", 1)], [90, 6, merged("a", 1)],
    [90, 7, prepare("b", 1)], [95, 8, merge("b", 1)], [100, 9, merged("b", 1)], [100, 10, phase("closed")],
  ), after(500));
  assert.deepEqual([h.workedMs, h.workedMsPerMergedTask], [40_000, 20_000]);
});

const reviewed = (n: number, approved: boolean, findings: Problem[]): [EventData, EventData] => [
  { kind: "effect-requested", request: { id: `review:a:1:${n}`, kind: "run-session", role: "review", task: "a", attempt: 1, notes: [] } },
  { kind: "session-ended", effect: `review:a:1:${n}`, outcome: "finished", result: { approved, findings }, reason: null, tokens: 10 },
];
const reviews = (...all: [EventData, EventData][]): ReturnType<typeof log> => log(...all.flat().map((e, i): [number, null, EventData] => [i, null, e]));

test("the findings of reviews are listed, the newest first, at most 10", () => {
  const finding = (n: number): Problem => ({ where: `service/src/${n}.ts`, what: `Problem ${n}.` });
  const all = reviews(...Array.from({ length: 6 }, (_, i) => reviewed(i + 1, i % 2 === 0, [finding(2 * i + 1), finding(2 * i + 2)])));
  const { reviews: found } = health(all, after(99));
  assert.deepEqual([found.all, found.refused], [6, 3]);
  // Within one review, the findings keep their order.
  assert.deepEqual(found.findings, [11, 12, 9, 10, 7, 8, 5, 6, 3, 4].map((n) => `service/src/${n}.ts: Problem ${n}.`));
});

test("a review without a result does not count, and neither does the result of another agent", () => {
  const [request, end] = reviewed(1, false, [{ where: "x", what: "y" }]);
  const failed: EventData = { kind: "session-ended", effect: "review:a:1:1", outcome: "failed", result: null, reason: "It crashed.", tokens: 10 };
  const invalid: EventData = { kind: "session-ended", effect: "review:a:1:1", outcome: "finished", result: { approved: "no" }, reason: null, tokens: 10 };
  for (const e of [failed, invalid]) assert.deepEqual(health(reviews([request, e]), after(9)).reviews, NO_REVIEWS);
  assert.deepEqual(health(reviews([session("plan"), { ...end, effect: "plan:1" } as EventData]), after(9)).reviews, NO_REVIEWS);
});

test("the extra answers of all requests are listed, the newest first, without what was taken back or refused", () => {
  const says = (request: string, about: string, isOn: boolean, o: { says?: Says; text?: string } = {}): EventData =>
    ({ kind: "feedback-sent", request, about, says: "not-needed", isOn, text: about, by: "owner", ...o });
  const second: EventData = { ...asked, change: "c2", text: "List notes\n\nThe oldest first" } as EventData;
  const all = health(log(
    [0, null, asked], [1, null, says("c1", "a", true, { text: "Question: Which color?" })], [2, null, says("c1", "b", true)], [3, null, says("c1", "b", false)], [4, null, phase("closed")],
    // The same thing can be shown in two requests.
    [5, null, second], [6, null, says("c2", "b", true, { says: "should-have-told", text: "Decision: Use blue" })],
    [7, null, says("c1", "a", false)], [7, 8, { kind: "command-refused", reason: "This request is not shown any more." }],
  ), after(9)).feedback;
  assert.deepEqual(all, [
    { says: "You should have told me", about: "Decision: Use blue", request: "List notes" },
    { says: "You didn't need to tell me", about: "Question: Which color?", request: "Save notes" },
  ]);
});
