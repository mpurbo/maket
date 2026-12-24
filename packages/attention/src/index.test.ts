import assert from "node:assert/strict";
import { test } from "node:test";
import type { Question } from "@maket/contracts";
import { itemsBeforeRun, riskAreas, standInItem } from "@maket/attention";

const storageQuestion: Question = { id: "storage", text: "Where should notes be stored?", options: ["In memory for now", "In a file"], recommendation: "In memory for now" };

test("questions come first, then one approval that names every structural change", () => {
  const items = itemsBeforeRun([storageQuestion], [{ kind: "part-added", id: "service", breaks: false }, { kind: "contract-added", id: "notes-api", breaks: false }]);
  assert.deepEqual(items.map((i) => [i.id, i.kind, i.blocks]), [["question:storage", "question", true], ["approval:structure", "approval", true]]);
  assert.deepEqual(items[1]!.options, ["approve", "change it"]);
  assert.match(items[1]!.text, /service/); assert.match(items[1]!.text, /notes-api/);
});

test("a question keeps its text, its options and its recommendation", () => {
  assert.deepEqual(itemsBeforeRun([storageQuestion], []), [{
    id: "question:storage", kind: "question", text: "Where should notes be stored?",
    options: ["In memory for now", "In a file"], recommendation: "In memory for now", blocks: true,
  }]);
});

test("the approval says which change breaks something", () => {
  const text = itemsBeforeRun([], [{ kind: "contract-changed", id: "notes-api", breaks: true }, { kind: "part-added", id: "web", breaks: false }])[0]!.text;
  assert.equal(text.split("\n").filter((line) => /break/.test(line)).length, 1);
  assert.match(text.split("\n").find((line) => /break/.test(line))!, /notes-api/);
});

test("no question and no structural change needs nobody", () => assert.deepEqual(itemsBeforeRun([], []), []));

test("a changed file in the paths of a risk names its area once", () => {
  const risks = [{ area: "personal data", paths: ["service/src/store.ts"] }, { area: "secrets", paths: ["**/.env", "config/**"] }];
  assert.deepEqual(riskAreas(risks, ["service/src/store.ts"]), ["personal data"]);
  assert.deepEqual(riskAreas(risks, ["cli/src/main.ts"]), []);
  assert.deepEqual(riskAreas(risks, ["service/.env"]), ["secrets"]);
  assert.deepEqual(riskAreas(risks, ["config/.keys/a.pem", "config/b.json", "service/src/store.ts"]), ["personal data", "secrets"]);
});

test("a stand-in is queued without stopping the run", () => {
  const item = standInItem({ id: "memory-store", behaviours: ["notes.add/1"], insteadOf: "a file store", todo: "Write the notes to a file." });
  assert.deepEqual([item.id, item.kind, item.blocks], ["stand-in:memory-store", "stand-in", false]);
  assert.match(item.text, /a file store/); assert.match(item.text, /Write the notes to a file\./);
});
