import assert from "node:assert/strict";
import { test } from "node:test";
import type { Files, ShapeResult } from "@maket/contracts";
import { GUIDE } from "@maket/description";
import { notesFiles } from "../../description/src/fixture.ts";
import { checkProposal, withProposal } from "./pages.ts";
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
