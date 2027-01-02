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
  ["two parts in different repositories", { ...edit("parts/cli/part.md", "stack:", "repo: one\nstack:"), ...edit("parts/service/part.md", "stack:", "repo: two\nstack:") }, "parts/service/part.md",
    /^Maket works with one repository, but the parts name two: one, two$/],
  ["a decision about something that does not exist", { "decisions/memory.md": "---\ntitle: Memory\nabout: [cli, notes-api, notes.add, nothing]\n---\n" }, "decisions/memory.md",
    /^The decision memory is about nothing, which is no part, contract or feature$/],
  ["steps that can't be drawn on a feature", edit("features/notes/list.md", "behaviours:", "steps: { diagram: flow, list: [] }\nbehaviours:"), "features/notes/list.md", /^The steps can't be drawn: There are no steps\.$/],
  ["steps that can't be drawn on a contract", edit("contracts/notes-api/contract.md", "stability:", "steps: { diagram: sequence, list: [{ id: a, from: cli, to: phone, text: Send }] }\nstability:"), "contracts/notes-api/contract.md",
    /^The steps can't be drawn: The step a names phone, which is neither a part nor a name under outside\.$/],
  ["two parts with one id", { "parts/service/cli/part.md": notesFiles["parts/cli/part.md"]! }, "parts/service/cli/part.md", /cli/],
];
for (const [name, changed, where, what] of wrong) test(`${name} is one problem`, () => {
  const problems = checkDescription(described(changed));
  assert.equal(problems.length, 1, JSON.stringify(problems));
  assert.equal(problems[0]!.where, where);
  assert.match(problems[0]!.what, what);
});

test("two parts with one test command can't share a behaviour", () => {
  const shared = edit("features/notes/add.md", "id: 1, part: service", "id: 1, part: [service, cli]");
  assert.deepEqual(checkDescription(described(shared)), []);
  const d = described({ ...shared, "parts/cli/part.md": notesFiles["parts/cli/part.md"]!.replaceAll("cli/test/", "service/test/") });
  assert.equal(new Set(d.parts.map((p) => p.commands.test)).size, 1);
  assert.deepEqual(checkDescription(d), [{
    where: "features/notes/add.md",
    what: "The behaviour notes.add/1 belongs to service and cli, which have the same test command. Maket can't tell their tests apart, so each needs its own",
  }]);
});

test("each part of a behaviour must exist", () => {
  assert.deepEqual(checkDescription(described(edit("features/notes/add.md", "id: 1, part: service", "id: 1, part: [service, phone]"))).map((p) => p.what),
    ["The behaviour notes.add/1 names the part phone, which does not exist"]);
});

test("steps can name a part inside another part, and one repository can be named by several parts", () => {
  const inside = { "parts/service/store/part.md": notesFiles["parts/service/part.md"]!.replace("stack:", "repo: one\nstack:") };
  const steps = edit("features/notes/list.md", "behaviours:", "steps: { diagram: sequence, list: [{ id: a, from: service, to: store, text: Read }] }\nbehaviours:");
  assert.deepEqual(checkDescription(described({ ...inside, ...steps, ...edit("parts/cli/part.md", "stack:", "repo: one\nstack:") })), []);
});

test("a detail page without its feature page is a problem", () => {
  const d = described();
  const problems = checkDescription({ ...d, features: d.features.filter((f) => f.id !== "notes") });
  assert.deepEqual(problems.map((p) => p.where), ["features/notes/add.md", "features/notes/list.md"]);
  assert.match(problems[0]!.what, /features\/notes\/feature\.md/);
});
