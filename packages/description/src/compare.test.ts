import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description, Files } from "@maket/contracts";
import { parseDescription, structuralChanges } from "@maket/description";
import { notesFiles } from "./fixture.ts";

const described = (files: Files): Description => {
  const r = parseDescription(files);
  assert.ok(r.ok, JSON.stringify(r));
  return r.value;
};
const notes = described(notesFiles);
const changedBy = (changed: Files) => structuralChanges(notes, described({ ...notesFiles, ...changed }));
const edit = (path: string, from: string, to: string): Files => {
  assert.ok(notesFiles[path]!.includes(from), `${path} does not contain ${from}`);
  return { [path]: notesFiles[path]!.replace(from, to) };
};
const without = (start: string): Files => Object.fromEntries(Object.entries(notesFiles).filter(([p]) => !p.startsWith(start)));
const contractChanged = (breaks: boolean) => [{ kind: "contract-changed", id: "notes-api", breaks }];

test("a new system adds its parts and contracts, and breaks nothing", () => {
  assert.deepEqual(structuralChanges(null, notes), [
    { kind: "part-added", id: "cli", breaks: false },
    { kind: "part-added", id: "service", breaks: false },
    { kind: "contract-added", id: "notes-api", breaks: false },
  ]);
});

test("nothing changed", () => assert.deepEqual(changedBy({}), []));

test("a changed schema breaks the contract", () => {
  assert.deepEqual(changedBy(edit("contracts/notes-api/schema.json", "400", "422")), contractChanged(true));
});

test("the order of the keys in a schema means nothing", () => {
  const schema = JSON.parse(notesFiles["contracts/notes-api/schema.json"]!) as object;
  assert.deepEqual(changedBy({ "contracts/notes-api/schema.json": JSON.stringify(Object.fromEntries(Object.entries(schema).reverse())) }), []);
});

test("a new example changes the contract and does not break it", () => {
  assert.deepEqual(changedBy({ "contracts/notes-api/examples/list-empty.json": `{ "request": { "method": "GET", "path": "/notes", "body": null }, "response": { "status": 200, "body": [] } }` }), contractChanged(false));
});

test("a changed or removed example breaks the contract", () => {
  assert.deepEqual(changedBy(edit("contracts/notes-api/examples/add.json", `"1"`, `"note-1"`)), contractChanged(true));
  assert.deepEqual(structuralChanges(notes, described(without("contracts/notes-api/examples/list"))), contractChanged(true));
});

test("a changed text, stability or list of consumers changes the contract and does not break it", () => {
  for (const [from, to] of [["HTTP with JSON bodies.", "HTTPS with JSON bodies."], ["stability: internal", "stability: deployed"], ["- cli", "- cli\n  - service"]] as const) {
    assert.deepEqual(changedBy(edit("contracts/notes-api/contract.md", from, to)), contractChanged(false));
  }
});

test("a removed part and a removed contract break what used them", () => {
  assert.deepEqual(structuralChanges(notes, described(without("contracts/"))), [{ kind: "contract-removed", id: "notes-api", breaks: true }]);
  assert.deepEqual(structuralChanges(notes, described(without("parts/cli/"))), [{ kind: "part-removed", id: "cli", breaks: true }]);
});

test("a changed behaviour is not a structural change", () => {
  assert.deepEqual(changedBy(edit("features/notes/add.md", "saves nothing", "keeps nothing")), []);
});

test("a part inside another part, and a contract between two of them, are not structural changes", () => {
  const inside = notesFiles["parts/service/part.md"]!;
  assert.deepEqual(changedBy({
    "parts/service/store/part.md": inside,
    "parts/service/api/part.md": inside,
    "contracts/store-api/contract.md": "---\ntitle: Store\nproducer: store\nconsumers: [api]\nstability: internal\n---\n",
    "contracts/store-api/schema.json": "{}",
  }), []);
});

test("a new or changed decision is a structural change", () => {
  const first = { "decisions/0001-http.md": "---\ntitle: HTTP between the parts\n---\n\nBecause it is simple.\n" };
  const second = { "decisions/0001-http.md": "---\ntitle: HTTP between the parts\n---\n\nBecause a browser needs it.\n" };
  const changed = [{ kind: "decision-changed", id: "0001-http", breaks: false }];
  assert.deepEqual(changedBy(first), changed);
  assert.deepEqual(structuralChanges(described({ ...notesFiles, ...first }), described({ ...notesFiles, ...second })), changed);
});
