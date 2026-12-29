import assert from "node:assert/strict";
import { test } from "node:test";
import { HealthSchema } from "@maket/contracts";
import type { EventData, Phase, Role } from "@maket/contracts";
import { accepted, build, ended, log, merge, merged, prepare } from "./fixture.ts";
import { health } from "./index.ts";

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
  ));
  assert.deepEqual(h, { mergedTasks: 2, firstTime: 1, tokensPerMergedTask: 1500, tokensByRole: { shape: 250, read: 50, plan: 200, build: 2500, review: 0 }, waitingForOwnerMs: 0 });
  assert.deepEqual(HealthSchema.parse(h), h);
});

test("a repeated preparation is not a second attempt", () => {
  const again: EventData = { kind: "effect-requested", request: { id: "prepare:a:1:r2", kind: "prepare-task", task: "a" } };
  assert.equal(health(log([0, null, accepted("a")], [0, 1, prepare("a", 1)], [1, 2, again], [2, 3, merge("a", 1)], [3, 4, merged("a", 1)])).firstTime, 1);
});

test("health of an empty log has no tokens per task", () => {
  assert.deepEqual(health([]), { mergedTasks: 0, firstTime: 0, tokensPerMergedTask: null, tokensByRole: { shape: 0, read: 0, plan: 0, build: 0, review: 0 }, waitingForOwnerMs: 0 });
});

test("a task of a later change with the same id is counted on its own", () => {
  const h = health(log(
    [0, null, accepted("a")], [0, 1, prepare("a", 1)], [1, 2, merge("a", 1)], [2, 3, merged("a", 1)],
    [9, null, accepted("a")], [9, 5, prepare("a", 1)], [10, 6, merge("a", 1)], [11, 7, merged("a", 1)],
  ));
  assert.deepEqual([h.mergedTasks, h.firstTime], [2, 2]);
});

test("the wait for the owner ends when work starts again, and the notification is not work", () => {
  const h = health(log(
    [0, null, phase("shaping")], [10, 1, phase("waiting-for-owner")], [10, 1, notify],
    [70, null, session("shape")], [90, 4, phase("planning")],
    [100, null, phase("waiting-for-owner")], [130, 6, phase("closing")],
  ));
  assert.equal(h.waitingForOwnerMs, 90_000);
});

test("a wait that is not over counts until the last event", () => {
  assert.equal(health(log([10, null, phase("waiting-for-owner")], [25, null, { kind: "viewer-looked", by: "owner" }])).waitingForOwnerMs, 15_000);
});
