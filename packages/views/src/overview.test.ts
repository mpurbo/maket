import assert from "node:assert/strict";
import { test } from "node:test";
import { OverviewSchema } from "@maket/contracts";
import type { Description, Item, Snapshot, StandIn, StructuralChange } from "@maket/contracts";
import { contract, notes, part, snapshot, task } from "./fixture.ts";
import { overview } from "./index.ts";

const cell = (s: Partial<Snapshot>, partId: string, feature: string, d: Description = notes) => {
  const found = overview(d, snapshot(s)).parts.find((p) => p.id === partId)?.features.find((f) => f.id === feature);
  assert.ok(found !== undefined, `No cell for ${feature} in ${partId}`);
  return { status: found.status, note: found.note };
};
const standIn: StandIn = { id: "memory-store", behaviours: ["notes.add/1"], insteadOf: "a file store", todo: "Write the file" };
const everything = notes.features.flatMap((f) => f.behaviours).map((b) => b.id);

test("a feature that nobody works on is planned", () => {
  assert.deepEqual(cell({}, "service", "notes.add"), { status: "planned", note: null });
  assert.equal(cell({ tasks: [task("a", ["notes.add/1"], "waiting"), task("b", ["notes.add/2"], "set-aside")] }, "service", "notes.add").status, "planned");
});

test("a feature in an active task is building", () => {
  assert.equal(cell({ tasks: [task("a", ["notes.add/1"], "reviewing")] }, "service", "notes.add").status, "building");
  assert.equal(cell({ tasks: [task("a", ["notes.add/1"], "reviewing")] }, "service", "notes.list").status, "planned");
});

test("a feature is building until its end-to-end behaviour is proven", () => {
  const proven = everything.filter((b) => b !== "notes.add/4");
  assert.equal(cell({ proven }, "cli", "notes.add").status, "building");
  assert.equal(cell({ proven }, "cli", "notes.list").status, "done");
});

test("a feature that uses a stand-in is not done, and says what is missing", () => {
  assert.deepEqual(cell({ proven: everything, standIns: [standIn] }, "service", "notes.add"), { status: "works with a stand-in", note: "a file store" });
});

test("a stand-in in one part leaves the feature in another part as done", () => {
  assert.deepEqual(cell({ proven: everything, standIns: [standIn] }, "cli", "notes.add"), { status: "done", note: null });
});

test("a feature is shown only in the parts that it has behaviours in", () => {
  const d: Description = { ...notes, parts: [...notes.parts, part("docs")] };
  assert.deepEqual(overview(d, snapshot()).parts.map((p) => [p.id, p.features.map((f) => f.id)]), [
    ["cli", ["notes.add", "notes.list"]], ["service", ["notes.add", "notes.list"]], ["docs", []],
  ]);
});

test("a contract gives a link from its producer to each consumer", () => {
  assert.deepEqual(overview(notes, snapshot()).links, [{ contract: "notes-api", title: "Notes API", from: "service", to: "cli" }]);
});

test("a contract with an outside system is a link too", () => {
  const d: Description = { ...notes, contracts: [contract({ id: "clock", producer: null }), contract({ id: "public", consumers: [] })] };
  assert.deepEqual(overview(d, snapshot()).links.map((l) => [l.contract, l.from, l.to]), [["clock", "an outside system", "cli"], ["public", "service", "an outside system"]]);
});

test("the parts inside a top-level part are shown as that part", () => {
  const d: Description = {
    ...notes,
    parts: [part("cli"), part("backend"), part("service", "backend"), part("store", "service")],
    contracts: [contract(), contract({ id: "store-api", producer: "store", consumers: ["service"] }), contract({ id: "log", producer: "cli", consumers: ["service", "store"] })],
  };
  const view = overview(d, snapshot({ proven: everything }));
  assert.deepEqual(view.parts.map((p) => p.id), ["cli", "backend"]);
  assert.equal(cell({ proven: everything }, "backend", "notes.add", d).status, "done");
  assert.deepEqual(view.links.map((l) => [l.contract, l.from, l.to]), [["notes-api", "backend", "cli"], ["log", "cli", "backend"]]);
});

test("the list of structural changes holds only those since the owner last looked", () => {
  const [first, second]: StructuralChange[] = [{ kind: "part-added", id: "cli", breaks: false }, { kind: "contract-changed", id: "notes-api", breaks: true }];
  const structure = [{ seq: 4, changes: [first!] }, { seq: 9, changes: [second!] }];
  assert.deepEqual(overview(notes, snapshot({ structure })).changed, [first, second]);
  assert.deepEqual(overview(notes, snapshot({ structure, lookedAt: 5 })).changed, [second]);
  assert.deepEqual(overview(notes, snapshot({ structure, lookedAt: 10 })).changed, []);
});

test("items without an answer need the owner", () => {
  const item: Item = { id: "question:storage", kind: "question", text: "Where?", options: ["a"], recommendation: "a", blocks: true, answer: null, answeredBy: null };
  const view = overview(notes, snapshot({ items: [{ ...item, id: "question:old", answer: "a", answeredBy: "owner" }, item] }));
  assert.deepEqual(view.needsYou, [item]);
  assert.deepEqual([view.title, view.purpose, view.phase], ["Notes", "Save short notes.", "building"]);
  assert.deepEqual(OverviewSchema.parse(view), view);
  assert.equal(overview(notes, snapshot({ change: null })).phase, null);
});
