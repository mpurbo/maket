import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description, Files } from "@maket/contracts";
import { checkDescription, parseDescription } from "@maket/description";
import { notesFiles } from "./fixture.ts";

const described = (changed: Files = {}): Description => {
  const r = parseDescription({ ...notesFiles, ...changed });
  assert.ok(r.ok, JSON.stringify(r));
  return r.value;
};
const edit = (path: string, from: string, to: string): Files => {
  assert.ok(notesFiles[path]!.includes(from), `${path} does not contain ${from}`);
  return { [path]: notesFiles[path]!.replace(from, to) };
};

test("the example has no problem", () => assert.deepEqual(checkDescription(described()), []));

const wrong: [string, Files, string, RegExp][] = [
  ["a behaviour of an unknown part", edit("features/notes/list.md", "part: cli", "part: phone"), "features/notes/list.md", /notes\.list\/2.*phone/],
  ["two behaviours with one id", edit("features/notes/list.md", "id: 2", "id: 1"), "features/notes/list.md", /notes\.list\/1/],
  ["a feature that names an unknown contract", edit("features/notes/list.md", "- notes-api", "- users-api"), "features/notes/list.md", /users-api/],
  ["a contract with an unknown consumer", edit("contracts/notes-api/contract.md", "- cli", "- phone"), "contracts/notes-api/contract.md", /phone/],
  ["a contract with an unknown producer", edit("contracts/notes-api/contract.md", "producer: service", "producer: phone"), "contracts/notes-api/contract.md", /phone/],
  ["an example that does not match its schema", edit("contracts/notes-api/examples/add.json", "201", "\"201\""), "contracts/notes-api/examples/add.json", /status/],
  ["a schema that is not a JSON Schema", { "contracts/notes-api/schema.json": `{ "type": "note" }` }, "contracts/notes-api/schema.json", /schema/],
  ["a schema that is null", { "contracts/notes-api/schema.json": "null" }, "contracts/notes-api/schema.json", /must be an object/],
  ["a schema with a misspelt keyword", { "contracts/notes-api/schema.json": `{ "type": "object", "requird": ["request"] }` }, "contracts/notes-api/schema.json", /requird/],
  ["a part that uses an unknown part", edit("parts/cli/part.md", "commands:", "uses: [phone]\ncommands:"), "parts/cli/part.md", /phone/],
  ["a part inside a part that has no page", { "parts/app/screens/part.md": notesFiles["parts/cli/part.md"]! }, "parts/app/screens/part.md", /app/],
  ["two parts with one id", { "parts/service/cli/part.md": notesFiles["parts/cli/part.md"]! }, "parts/service/cli/part.md", /cli/],
];
for (const [name, changed, where, what] of wrong) test(`${name} is one problem`, () => {
  const problems = checkDescription(described(changed));
  assert.equal(problems.length, 1, JSON.stringify(problems));
  assert.equal(problems[0]!.where, where);
  assert.match(problems[0]!.what, what);
});

test("a detail page without its feature page is a problem", () => {
  const d = described();
  const problems = checkDescription({ ...d, features: d.features.filter((f) => f.id !== "notes") });
  assert.deepEqual(problems.map((p) => p.where), ["features/notes/add.md", "features/notes/list.md"]);
  assert.match(problems[0]!.what, /features\/notes\/feature\.md/);
});
