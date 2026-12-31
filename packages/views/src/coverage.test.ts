import assert from "node:assert/strict";
import { test } from "node:test";
import { CoverageViewSchema } from "@maket/contracts";
import type { Covered, Description, Snapshot, Source } from "@maket/contracts";
import { coverageView } from "./coverage.ts";
import { decisionView } from "./decision.ts";
import { approval, coverage, example, inPhase, inputOf, requirements, standIn, waitsFor } from "./fixture.ts";
import { requestView } from "./request.ts";

const all = example.features.flatMap((f) => f.behaviours).map((b) => b.id);
const complete = inPhase("closed", { source: requirements, coverage, proven: all, standIns: [{ ...standIn, behaviours: ["notes.add/1", "notes.list/1"] }] });
const waits = (o: Partial<Snapshot> = {}): Snapshot => waitsFor([approval], [], { source: requirements, coverage, ...o });
const viewOf = (snapshot: Snapshot, shown: Description = example, required: string[] = []) => coverageView(inputOf({ shown, snapshot, required }));

const add = (words: string) => ({ title: `Add a note, ${words}`, to: "#/feature/notes.add" });
const list = (words: string) => ({ title: `List all notes, ${words}`, to: "#/feature/notes.list" });

test("[request.source/6] the complete example: the status of each entry, and where it is or why not", () => {
  const view = viewOf(complete)!;
  assert.deepEqual([view.kind, view.project, view.title, view.folder], ["Coverage", "Notes", "requirements.md", "maket/sources/c1"]);
  assert.deepEqual(view.rows.map((r) => [r.number, r.status, r.where, r.why]), [
    [1, "Complete", [add("behaviour 3")], null],
    [2, "Temporary solution", [add("behaviours 1 and 3")], null],
    [3, "Complete", [add("behaviour 2")], null],
    [4, "Temporary solution", [list("behaviour 1")], null],
    [5, "Complete", [list("behaviour 2")], null],
    [6, "Rule", [{ title: "Overview, rule 1", to: "#/overview" }], null],
    ...coverage.slice(6).map((c) => [c.entry, { "included": "", "later": "Later", "dropped": "Dropped", "not-a-requirement": "Not a requirement" }[c.status], [], c.why]),
  ]);
  assert.deepEqual([view.rows[0]!.text, view.rows[0]!.under], ["A person can add a note from the terminal.", ["Requirements for the notes", "Adding"]]);
  assert.deepEqual(CoverageViewSchema.parse(view), view);
});

test("while the proposal waits, its entries are planned", () => {
  assert.deepEqual(viewOf(waits(), example, all)!.rows.map((r) => r.status).slice(0, 7), ["Planned", "Planned", "Planned", "Planned", "Planned", "Rule", "Later"]);
});

test("an entry on two pages has both, and one for the rules of a feature and a part leads to them", () => {
  const rule = { id: "r", text: "It is so." };
  const shown: Description = { ...example, features: example.features.map((f) => ({ ...f, rules: [rule] })), parts: example.parts.map((p) => ({ ...p, rules: [rule, { ...rule, id: "s" }] })) };
  const one: Covered[] = [{ entry: 1, status: "included", where: ["notes.list/1", "features/notes/add.md#r", "notes.add/1", "parts/cli/part.md#s", "notes.add/2", "notes.add/1"] }];
  assert.deepEqual(viewOf(waits({ coverage: one }), shown, all)!.rows[0], {
    number: 1, text: requirements.entries[0]!.text, under: requirements.entries[0]!.under, status: "Planned", why: null,
    where: [list("behaviour 1"), add("rule 1"), add("behaviours 1 and 2"), { title: "Command line tool, rule 2", to: "#/part/cli" }],
  });
});

test("without a document there is no view, and before a valid proposal there are no rows", () => {
  assert.equal(viewOf(inPhase("shaping")), null);
  assert.deepEqual(viewOf(inPhase("shaping", { source: requirements }))!.rows, []);
});

test("a place that is no longer in the description that is shown is left out", () => {
  assert.deepEqual(viewOf(inPhase("stopped", { source: requirements, coverage }), { ...example, features: [] })!.rows[0], { ...requirements.entries[0]!, status: "No record", where: [], why: null });
});

test("[request.source/5] an approval has the entries in four groups, and the request names its document", () => {
  const view = (snapshot: Snapshot) => decisionView(inputOf({ main: null, shown: example, snapshot, required: all }))!.approval!;
  const { coverage: groups, counts } = view(waits());
  assert.deepEqual([groups!.included, groups!.later, groups!.dropped, groups!.notRequired].map((rows) => rows.map((r) => r.number)), [[1, 2, 3, 4, 5, 6], [7, 8], [9], [10]]);
  assert.equal(counts, "The proposal includes 6 of 10 entries of your source document.");
  assert.equal(view(waitsFor([approval])).coverage, null);
  const source = (s: Source | null) => requestView(waits({ source: s }), { now: "2026-12-24T10:00:00.000Z", events: [], readiness: null })!.source;
  assert.deepEqual([source(requirements), source(null)], ["requirements.md", null]);
});
