import assert from "node:assert/strict";
import { test } from "node:test";
import type { EventData, StandIn, Task } from "@maket/contracts";
import { snapshot } from "@maket/engine";
import { ended, happy, play, playOn, request, step, verified } from "./run.ts";
import type { Facts, Played } from "./run.ts";

const taskIn = (id: string, part: string | null, behaviours: string[]): Task => ({ id, title: id, part, behaviours, paths: [`${part ?? "e2e"}/**`], needs: [], steps: 3 });
const inIos = taskIn("ios-app", "ios", ["x.y/1", "x.y/2"]);
const inAndroid = taskIn("android-app", "android", ["x.y/1"]);
const together = taskIn("both", null, ["x.y/3"]);

/** A request with these new behaviours and these tasks. `standIns` holds the temporary solutions of a task. */
const factsOf = (behaviours: string[], tasks: Task[], standIns: Record<string, StandIn[]> = {}): Facts => (s, e) =>
  e.kind === "commit-proposal" ? { kind: "proposal-committed", effect: e.id, commit: "c1", behaviours }
    : e.kind === "run-session" && e.role === "plan" ? ended(e.id, "finished", { tasks })
      : e.kind === "verify-task" ? verified(e.id, { standIns: standIns[e.task] ?? [] }) : happy(s, e);
const next = (p: Played, facts: Facts): Played => playOn(step(p, { ...request, change: "c2" } as EventData), facts);
const proven = (p: Played): string[] => snapshot(p.state).proven.toSorted();

test("a merge proves the behaviour only in the part of the task", () => {
  assert.deepEqual(proven(play(factsOf(["x.y/1"], [inAndroid]))), ["x.y/1@android"]);
  assert.deepEqual(proven(play(factsOf(["x.y/1", "x.y/2", "x.y/3"], [inIos, inAndroid, together]))), ["x.y/1@android", "x.y/1@ios", "x.y/2@ios", "x.y/3"]);
});

test("a part that is added later keeps the proof of the first one", () => {
  const first = play(factsOf(["x.y/1", "x.y/2"], [inIos]));
  const notBuilt: Facts = (s, e) => (e.kind === "run-session" && e.role === "plan" ? null : factsOf(["x.y/1@android"], [inAndroid])(s, e));
  assert.deepEqual(proven(next(first, notBuilt)), ["x.y/1@ios", "x.y/2@ios"]);
  assert.deepEqual(proven(next(first, factsOf(["x.y/1@android"], [inAndroid]))), ["x.y/1@android", "x.y/1@ios", "x.y/2@ios"]);
});

test("a new text removes the proofs of a behaviour in all its parts, and no others", () => {
  const notBuilt = (behaviours: string[]): Facts => (s, e) => (e.kind === "run-session" && e.role === "plan" ? null : factsOf(behaviours, [])(s, e));
  const ten = taskIn("ten", "ios", ["x.y/10"]);
  const first = play(factsOf(["x.y/1", "x.y/2", "x.y/3", "x.y/10"], [inIos, inAndroid, together, ten]));
  assert.deepEqual(proven(next(first, notBuilt(["x.y/1"]))), ["x.y/10@ios", "x.y/2@ios", "x.y/3"]);
  assert.deepEqual(proven(next(first, notBuilt(["x.y/1@ios", "x.y/3"]))), ["x.y/10@ios", "x.y/1@android", "x.y/2@ios"]);
});

test("a temporary solution counts in the part of its task, and in all parts when the task does not build the behaviour", () => {
  const standIn = (...behaviours: string[]): StandIn => ({ id: "map", behaviours, insteadOf: "a map", todo: "Draw it" });
  const behavioursOf = (standIns: Record<string, StandIn[]>) => snapshot(play(factsOf(["x.y/1", "x.y/2", "x.y/3"], [inIos, inAndroid, together], standIns)).state).standIns.map((i) => i.behaviours);
  assert.deepEqual(behavioursOf({ "ios-app": [standIn("x.y/1", "x.y/3")] }), [["x.y/1@ios", "x.y/3"]]);
  assert.deepEqual(behavioursOf({ "android-app": [standIn("x.y/2")] }), [["x.y/2"]]);
  assert.deepEqual(behavioursOf({ "both": [standIn("x.y/3")] }), [["x.y/3"]]);
  assert.deepEqual(behavioursOf({ "ios-app": [standIn("x.y/1")], "android-app": [standIn("x.y/1")] }).flat().toSorted(), ["x.y/1@android", "x.y/1@ios"]);
});
