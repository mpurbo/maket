import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description } from "@maket/contracts";
import { pageChanges, parseDescription } from "@maket/description";
import { notesFiles } from "./fixture.ts";

const parsed = parseDescription(notesFiles);
assert.ok(parsed.ok);
const notes = parsed.value;
const changed = (o: Partial<Description>) => pageChanges(notes, { ...notes, ...o });

test("a first description has only new pages, in the order of the Build Dashboard", () => {
  assert.deepEqual(pageChanges(null, notes).map((p) => [p.kind, p.title, p.mark]), [
    ["Overview", "Notes", "New"], ["Feature", "Notes", "New"], ["Feature", "Add a note", "New"], ["Feature", "List all notes", "New"],
    ["Contract", "Notes API", "New"], ["Part", "Command line tool", "New"], ["Part", "Notes service", "New"],
  ]);
});

test("nothing changed", () => {
  assert.deepEqual(changed({}), []);
  // Another line break in a paragraph is no other text.
  assert.deepEqual(changed({ system: { ...notes.system, body: `\n${notes.system.body.trim().replace(". A ", ".\nA ")}\n\n` } }), []);
});

test("each changed page is named once, whatever changes on it", () => {
  const [part] = notes.parts;
  assert.deepEqual(changed({ parts: [...notes.parts, { ...part!, id: "web", title: "Website" }] }), [{ kind: "Part", title: "Website", mark: "New" }]);
  const features = notes.features.map((f) => ({ ...f, behaviours: f.behaviours.map((b) => (b.id === "notes.add/1" ? { ...b, text: "It works." } : b)) }));
  assert.deepEqual(changed({ features }), [{ kind: "Feature", title: "Add a note", mark: "Changed" }]);
  assert.deepEqual(changed({ contracts: [] }), [{ kind: "Contract", title: "Notes API", mark: "Removed" }]);
  assert.deepEqual(changed({ contracts: notes.contracts.map((c) => ({ ...c, examples: c.examples.slice(1), title: "Notes service API" })) }), [{ kind: "Contract", title: "Notes service API", mark: "Changed" }]);
});

test("a decision counts as a page, and a word of the glossary does not", () => {
  const decisions = [{ id: "0001", title: "One file", body: "Because." }];
  assert.deepEqual(changed({ decisions }), [{ kind: "Decision", title: "One file", mark: "New" }]);
  assert.deepEqual(changed({ words: { own: [{ word: "note", means: "A text." }], preferred: [] } }), []);
});

test("another order of the rules changes the page", () => {
  const rules = [{ id: "a", text: "A." }, { id: "b", text: "B." }];
  const before = { ...notes, system: { ...notes.system, rules } };
  assert.deepEqual(pageChanges(before, { ...before, system: { ...before.system, rules: rules.toReversed() } }), [{ kind: "Overview", title: "Notes", mark: "Changed" }]);
});
