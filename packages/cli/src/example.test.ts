import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkCoverage, parseDescription, readSource } from "@maket/description";
import type { ShapeResult } from "@maket/contracts";
import { notesFiles } from "../../description/src/fixture.ts";
import { script } from "../../../examples/notes/script.ts";
import { coverage, example, requirements } from "../../views/src/fixture.ts";

test("the example in the tests of the views is the description of the example project", () => {
  assert.deepEqual({ ok: true, value: example }, parseDescription(notesFiles));
});

test("the source document and the coverage in the tests of the views are those of the example project", () => {
  const read = readSource("requirements.md", readFileSync(new URL("../../../examples/notes/requirements.md", import.meta.url), "utf8"));
  assert.ok(read.ok);
  assert.deepEqual({ ...read.value, text: "" }, requirements);
  assert.deepEqual(checkCoverage(read.value, coverage, example), []);
  const proposals = script.filter((s) => s.role === "shape").map((s) => (s.result as ShapeResult).coverage).filter((c) => c !== undefined);
  assert.ok(proposals.some((c) => JSON.stringify(c) === JSON.stringify(coverage)));
});
