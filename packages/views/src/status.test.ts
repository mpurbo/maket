import assert from "node:assert/strict";
import { test } from "node:test";
import type { Snapshot } from "@maket/contracts";
import { notes, part, snapshot, standIn, task } from "./fixture.ts";
import { partStatus } from "./status.ts";

const all = ["notes.add/1", "notes.add/2", "notes.add/3", "notes.add/4", "notes.list/1", "notes.list/2"];
const rows: [string, Partial<Snapshot>, string[], string, string][] = [   // what, snapshot, required, words of cli, words of service
  ["nothing has started", {}, all, "Planned", "Planned"],
  ["one task is in work", { tasks: [task("a", ["notes.list/1"], "building")] }, all, "Planned", "Building, 0 of 2 features"],
  ["a task is missing something", { tasks: [task("a", ["notes.list/1"], "blocked")] }, all, "Planned", "Building, 0 of 2 features"],
  ["one feature is finished", { proven: ["notes.list/1"] }, all, "Planned", "Building, 1 of 2 features"],
  ["the run data was deleted", {}, [], "No record", "No record"],
  ["it was deleted, and a request changes one feature", {}, ["notes.list/1"], "No record", "Building, 0 of 1 feature"],
  ["a temporary solution is in use", { proven: all, standIns: [standIn] }, [], "Complete", "Temporary solution"],
  ["a proposal changes a proven behaviour", { proven: all, proposal: { number: 1, changes: [], items: [] } }, ["notes.list/2"], "Building, 1 of 2 features", "Complete"],
  ["a task waits or has failed", { tasks: [task("a", ["notes.list/1"], "waiting"), task("b", ["notes.add/1"], "set-aside")] }, all, "Planned", "Planned"],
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
  const { kind, features } = partStatus(notes, "service", snapshot({ proven: ["notes.list/1"] }), ["notes.add/1"]);
  assert.equal(kind, "Building");
  assert.deepEqual(features, [{ id: "notes.add", title: "Add a note", status: "Planned" }, { id: "notes.list", title: "List all notes", status: "Complete" }]);
});

test("the behaviours of a part inside a part count for the outer one", () => {
  const d = { ...notes, parts: [part("cli"), part("backend"), part("service", "backend")] };
  assert.equal(partStatus(d, "backend", snapshot({ proven: all }), []).words, "Complete");
});
