import assert from "node:assert/strict";
import { test } from "node:test";
import type { Behaviour, Snapshot } from "@maket/contracts";
import { notes, part, proofsIn, proposalOf, snapshot, standIn, task } from "./fixture.ts";
import { partStatus, proofsOf, statusOf } from "./status.ts";

const all = proofsIn(notes);
const rows: [string, Partial<Snapshot>, string[], string, string][] = [   // what, snapshot, required, words of cli, words of service
  ["nothing has started", {}, all, "Planned", "Planned"],
  ["one task is in work", { tasks: [task("a", ["notes.list/1"], "building", "service")] }, all, "Planned", "Building, 0 of 2 features"],
  ["a task is missing something", { tasks: [task("a", ["notes.list/1"], "blocked", "service")] }, all, "Planned", "Building, 0 of 2 features"],
  ["one feature is finished", { proven: ["notes.list/1@service"] }, all, "Planned", "Building, 1 of 2 features"],
  ["the run data was deleted", {}, [], "No record", "No record"],
  ["it was deleted, and a request changes one feature", {}, ["notes.list/1"], "No record", "Building, 0 of 1 feature"],
  ["a temporary solution is in use", { proven: all, standIns: [standIn] }, [], "Complete", "Temporary solution"],
  ["a proposal changes a proven behaviour", { proven: all, proposal: proposalOf() }, ["notes.list/2"], "Building, 1 of 2 features", "Complete"],
  ["a task waits or has failed", { tasks: [task("a", ["notes.list/1"], "waiting", "service"), task("b", ["notes.add/1"], "set-aside", "service")] }, all, "Planned", "Planned"],
  ["only the end-to-end behaviour is missing", { proven: all.filter((b) => b !== "notes.add/4") }, ["notes.add/4"], "Building, 1 of 2 features", "Building, 1 of 2 features"],
];

test("the status of a part follows from its features", () => {
  for (const [what, s, required, cli, service] of rows) {
    assert.deepEqual(["cli", "service"].map((id) => partStatus(notes, id, snapshot(s), required).words), [cli, service], what);
  }
});

test("a part without features says so", () => {
  const { kind, words, features } = partStatus({ ...notes, parts: [...notes.parts, part("docs")] }, "docs", snapshot(), all);
  assert.deepEqual([kind, words, features], ["No features", "No features", []]);
});

test("each feature of a part has a status of its own, and `kind` holds no numbers", () => {
  const { kind, features } = partStatus(notes, "service", snapshot({ proven: ["notes.list/1@service"] }), ["notes.add/1"]);
  assert.equal(kind, "Building");
  assert.deepEqual(features, [{ id: "notes.add", title: "Add a note", status: "Planned" }, { id: "notes.list", title: "List all notes", status: "Complete" }]);
});

test("the behaviours of a part inside a part count for the outer one", () => {
  const d = { ...notes, parts: [part("cli"), part("backend"), part("service", "backend")] };
  assert.equal(partStatus(d, "backend", snapshot({ proven: proofsIn(d) }), []).words, "Complete");
});

/** A behaviour of two apps. */
const shared: Behaviour = { id: "x.y/1", parts: ["ios", "android"], text: "The app shows the answer." };
const sharedStatus = (s: Partial<Snapshot>, required: string[] = []) =>
  [proofsOf(shared), ...proofsOf(shared).map((p) => [p])].map((proofs) => statusOf(proofs, snapshot(s), required));

test("a behaviour has one proof for each part, or one for all parts together", () => {
  assert.deepEqual(proofsOf(shared), [{ id: "x.y/1", part: "ios" }, { id: "x.y/1", part: "android" }]);
  assert.deepEqual(proofsOf({ ...shared, parts: [] }), [{ id: "x.y/1", part: null }]);
});

test("[request.build/13] a behaviour of two parts is complete when it is complete in both, and each part has its own status", () => {
  const ios = ["x.y/1@ios"];
  for (const [what, s, required, both, inIos, inAndroid] of [
    ["complete in one part, and planned in the other", { proven: ios }, ["x.y/1@android"], "Building", "Complete", "Planned"],
    ["the other part is in work", { proven: ios, tasks: [task("a", ["x.y/1"], "building", "android")] }, ["x.y/1@android"], "Building", "Complete", "Building"],
    ["a task of one part says nothing about the other", { tasks: [task("a", ["x.y/1"], "building", "ios")] }, ["x.y/1"], "Building", "Building", "Planned"],
    ["nothing has started", {}, ["x.y/1"], "Planned", "Planned", "Planned"],
    ["both are complete", { proven: [...ios, "x.y/1@android"] }, [], "Complete", "Complete", "Complete"],
    ["the other part was never built", { proven: ios }, [], "No record", "Complete", "No record"],
    ["a temporary solution in one part", { proven: [...ios, "x.y/1@android"], standIns: [{ ...standIn, behaviours: ["x.y/1@android"] }] }, [], "Temporary solution", "Complete", "Temporary solution"],
    ["a temporary solution in all parts", { proven: [...ios, "x.y/1@android"], standIns: [{ ...standIn, behaviours: ["x.y/1"] }] }, [], "Temporary solution", "Temporary solution", "Temporary solution"],
    ["a proposal adds a part", { proven: ios, proposal: proposalOf() }, ["x.y/1@android"], "Building", "Complete", "Planned"],
    ["a proposal changes the text", { proven: [...ios, "x.y/1@android"], proposal: proposalOf() }, ["x.y/1"], "Planned", "Planned", "Planned"],
  ] as [string, Partial<Snapshot>, string[], string, string, string][]) assert.deepEqual(sharedStatus(s, required), [both, inIos, inAndroid], what);
});

test("a part has the status of its own share of a behaviour", () => {
  const d = { ...notes, parts: [part("ios"), part("android")], features: [{ ...notes.features[0]!, behaviours: [shared] }] };
  const words = ["ios", "android"].map((id) => partStatus(d, id, snapshot({ proven: ["x.y/1@ios"] }), ["x.y/1@android"]).words);
  assert.deepEqual(words, ["Complete", "Planned"]);
});
