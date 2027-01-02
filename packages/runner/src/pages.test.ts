import assert from "node:assert/strict";
import { test } from "node:test";
import type { Behaviour, Description, Files, ShapeResult } from "@maket/contracts";
import { GUIDE, parseDescription } from "@maket/description";
import { notesFiles } from "../../description/src/fixture.ts";
import { checkProposal, newBehaviours, withProposal } from "./pages.ts";
import { shapePrompt } from "./prompts.ts";

const own = "# My own guide\n";
const main: Files = { ...notesFiles, [GUIDE]: own };
const proposal = (...files: ShapeResult["files"]): ShapeResult => ({ files, questions: [] });
const problemsOf = (files: Files, p: ShapeResult) => {
  const r = checkProposal(files, p);
  return r.ok ? [] : r.problems;
};

test("a proposal can't write the guide", () => {
  const refused = (path: string) => [{ where: path, what: "Maket writes the guide after the build. Leave this file out" }];
  assert.deepEqual(problemsOf(notesFiles, proposal({ path: GUIDE, text: own })), refused(GUIDE));
  assert.deepEqual(problemsOf(notesFiles, proposal({ path: "guide/more.md", text: "More" })), refused("guide/more.md"));
  // An empty text removes a page.
  assert.deepEqual(problemsOf(main, proposal({ path: GUIDE, text: "" })), refused(GUIDE));
});

test("a proposal keeps the guide", () => {
  const p = proposal({ path: "system.md", text: notesFiles["system.md"]!.replace("title: Notes", "title: My notes") });
  assert.deepEqual(problemsOf(main, p), []);
  assert.equal(withProposal(main, p)[GUIDE], own);
});

test("the agent of a proposal does not get the guide, because it can't change it", () => {
  const prompt = shapePrompt({ request: "Save notes", files: main, notes: [], latest: null, source: null });
  assert.ok(!prompt.includes("My own guide"));
  assert.ok(prompt.includes("### system.md"));
});

test("a behaviour must be built where it is new: in all its parts, or only in a new one", () => {
  const withBehaviour = (...behaviours: Behaviour[]): Description => {
    const parsed = parseDescription(notesFiles);
    assert.ok(parsed.ok);
    return { ...parsed.value, features: [{ ...parsed.value.features[0]!, behaviours }] };
  };
  const b = (parts: string[], text = "It works."): Behaviour => ({ id: "x.y/1", parts, text });
  const ids = (before: Behaviour | null, after: Behaviour) => newBehaviours(withBehaviour(...(before === null ? [] : [before])), withBehaviour(after));
  assert.deepEqual(newBehaviours(null, withBehaviour(b(["ios", "android"]))), ["x.y/1"], "the first description");
  assert.deepEqual(ids(null, b(["ios", "android"])), ["x.y/1"], "a new behaviour");
  assert.deepEqual(ids(b(["ios"]), b(["ios", "android"], "It works better.")), ["x.y/1"], "a new text");
  assert.deepEqual(ids(b(["ios"]), b(["ios", "android"])), ["x.y/1@android"], "a new part");
  assert.deepEqual(ids(b(["ios"]), b(["web", "android"])), ["x.y/1@web", "x.y/1@android"], "other parts");
  assert.deepEqual(ids(b(["ios", "android"]), b(["android"])), [], "a part less");
  assert.deepEqual(ids(b(["ios", "android"]), b(["android", "ios"])), [], "another order");
  assert.deepEqual(ids(b([]), b(["ios"])), ["x.y/1@ios"], "from end to end to a part");
  assert.deepEqual(ids(b(["ios"]), b([])), ["x.y/1"], "from a part to end to end");
  assert.deepEqual(ids(b([]), b([])), [], "no change");
});
