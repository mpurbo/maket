import assert from "node:assert/strict";
import { test } from "node:test";
import type { OwnerDecision, Question } from "@maket/contracts";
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

test("[request.decide/2] no question and no structural change needs nobody", () => assert.deepEqual(itemsBeforeRun([], []), []));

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
  assert.equal(item.text, "Temporary solution: used instead of a file store. To replace it: Write the notes to a file.");
  const titled = standInItem({ id: "memory-store", title: "Notes are stored in memory", effect: "They are lost.", behaviours: [], insteadOf: "a file store", todo: "Write the notes to a file." });
  assert.equal(titled.text, "Temporary solution: Notes are stored in memory. To replace it: Write the notes to a file.");
});

// Later proposals of the same request

const before = (o: Partial<OwnerDecision>): OwnerDecision => ({ proposal: 1, answers: [], open: [], verdict: null, text: null, hadApproval: false, ...o });
const answered = (choice: string, text = storageQuestion.text): OwnerDecision => before({ answers: [{ question: "storage", text, choice, isRecommended: false }] });

test("a question that has an answer is not asked again", () => {
  const [item] = itemsBeforeRun([storageQuestion], [], [answered("In a file"), before({ proposal: 2 })]);
  assert.deepEqual([item!.kept, item!.blocks, item!.again], ["In a file", false, undefined]);
});
test("a question is asked again when it changed, lost the choice or was left open, and says why", () => {
  for (const [d, why] of [
    [answered("In a file", "Where are notes stored?"), /changed since you answered/], [answered("In a cloud"), /"In a cloud" is no longer one of the choices/], [before({ open: ["storage"] }), /did not answer it for proposal 1/],
  ] as const) {
    const [item] = itemsBeforeRun([storageQuestion], [], [d]);
    assert.equal(item!.blocks, true);
    assert.match(item!.again!, why);
  }
});
test("a proposal that was sent back always needs an approval", () => {
  for (const d of [before({ verdict: "changes-requested", text: "No" }), before({ hadApproval: true })]) {
    const items = itemsBeforeRun([], [], [d, before({ proposal: 2 })]);
    assert.deepEqual(items.map((i) => i.id), ["approval:structure"]);
    assert.match(items[0]!.text, /structure does not change/);
  }
  assert.deepEqual(itemsBeforeRun([], [], [answered("In a file")]), []);
});
test("the latest decision about a question counts", () => {
  const [item] = itemsBeforeRun([storageQuestion], [], [answered("In a cloud"), { ...answered("In a file"), proposal: 2 }]);
  assert.equal(item!.kept, "In a file");
});
test("a question brings the effect of each choice", () => {
  assert.deepEqual(itemsBeforeRun([{ ...storageQuestion, effects: ["They are lost.", "They are kept."] }], [])[0]!.effects, ["They are lost.", "They are kept."]);
  assert.ok(!("effects" in itemsBeforeRun([storageQuestion], [])[0]!));
});

test("[request.source/4] a proposal for a document waits for an approval, also when nothing changes in the structure", () => {
  const items = itemsBeforeRun([], [], [], { included: 6, all: 10 });
  assert.deepEqual(items.map((i) => [i.id, i.blocks, i.text]), [["approval:structure", true, "The proposal includes 6 of 10 entries of your source document."]]);
  const [changed] = itemsBeforeRun([], [{ kind: "part-added", id: "web", breaks: false }], [], { included: 6, all: 10 });
  assert.equal(changed!.text, "The proposal changes the structure of the system:\n- New part: web");
});
