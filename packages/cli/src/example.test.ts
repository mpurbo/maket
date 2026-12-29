import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDescription } from "@maket/description";
import { notesFiles } from "../../description/src/fixture.ts";
import { example } from "../../views/src/fixture.ts";

test("the example in the tests of the views is the description of the example project", () => {
  assert.deepEqual({ ok: true, value: example }, parseDescription(notesFiles));
});
