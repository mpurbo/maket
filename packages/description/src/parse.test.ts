import assert from "node:assert/strict";
import { test } from "node:test";
import { DescriptionSchema } from "@maket/contracts";
import type { Description, Files } from "@maket/contracts";
import { parseDescription } from "@maket/description";
import { notesFiles } from "./fixture.ts";

const parsed = (files: Files): Description => {
  const r = parseDescription(files);
  assert.ok(r.ok, JSON.stringify(r));
  return r.value;
};
const without = (path: string): Files => Object.fromEntries(Object.entries(notesFiles).filter(([p]) => p !== path));
const problemsOf = (files: Files): [string, string][] => {
  const r = parseDescription(files);
  return r.ok ? [] : r.problems.map((p) => [p.where, p.what]);
};

test("the pages of the example are read", () => {
  const d = parsed(notesFiles);
  assert.deepEqual(d.parts.map((p) => p.id), ["cli", "service"]);
  assert.deepEqual(d.contracts.map((c) => [c.id, c.producer, c.consumers, c.stability, c.examples.map((e) => e.name)]),
    [["notes-api", "service", ["cli"], "internal", ["add", "add-empty", "list"]]]);
  assert.deepEqual(d.features.flatMap((f) => f.behaviours).map((b) => [b.id, b.parts]), [
    ["notes.add/1", ["service"]], ["notes.add/2", ["service"]], ["notes.add/3", ["cli"]], ["notes.add/4", []],
    ["notes.list/1", ["service"]], ["notes.list/2", ["cli"]],
  ]);
  assert.deepEqual(d.features.map((f) => [f.id, f.parent]), [["notes", null], ["notes.add", "notes"], ["notes.list", "notes"]]);
  assert.equal(d.system.purpose, "Save short notes and list them from the terminal.");
  assert.deepEqual(d.system.risks, [{ area: "personal data", paths: ["service/src/store.ts"] }]);
  assert.deepEqual(d.system.endToEnd?.paths, ["e2e/**"]);
  assert.equal(d.system.body, "A service keeps the notes. A command line tool sends requests to it.");
  assert.equal(d.parts[0]!.commands.test, `node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "cli/test/**/*.test.ts"`);
  assert.equal(d.parts[0]!.commands.check, null);
});

const broken: [string, string, RegExp][] = [
  ["parts/cli/part.md", "---\ntitle: [\n---\n", /YAML/],
  ["parts/cli/part.md", "no header", /header/],
  ["parts/cli/part.md", "---\n---\n", /header/],
  ["parts/cli/part.md", "---\njust text\n---\n", /header must hold fields/],
  ["parts/cli/part.md", "---\ntitle: Command line\n---\n", /paths/],
  ["features/notes/add.md", "---\ntitle: Add\nbehaviors: []\n---\n", /behaviors/],
  ["features/notes/add.md", "---\ntitle: Add\nbehaviours:\n  - { id: 1, text: \"No part is named.\" }\n---\n", /^The field behaviours\.0\.part is missing in the header$/],
  ["contracts/notes-api/contract.md", "---\ntitle: API\nproducer: service\nconsumers: []\nstability: stable\n---\n", /stability/],
  ["contracts/notes-api/schema.json", "{", /JSON/],
  ["contracts/notes-api/examples/add.json", "{", /JSON/],
];
for (const [path, text, what] of broken) test(`${path}: ${what}`, () => {
  const r = parseDescription({ ...notesFiles, [path]: text });
  assert.ok(!r.ok && r.problems.some((p) => p.where === path && what.test(p.what)), JSON.stringify(r));
});

/** The page of a feature with one behaviour, whose field `part` is written in this way. */
const withPart = (part: string): Files => ({ ...notesFiles, "features/notes/add.md": `---\ntitle: Add\nbehaviours:\n  - { id: 1, part: ${part}, text: "It works." }\n---\n` });

test("a behaviour belongs to one part, to several, or to all parts together", () => {
  const partsOf = (part: string) => parsed(withPart(part)).features.find((f) => f.id === "notes.add")!.behaviours;
  for (const [part, parts] of [["null", []], ["service", ["service"]], ["[service]", ["service"]], ["[service, cli]", ["service", "cli"]]] as const) {
    assert.deepEqual(partsOf(part), [{ id: "notes.add/1", parts, text: "It works." }], part);
  }
});

test("a list of parts that is empty, or that names a part twice, is a problem of the page", () => {
  const what = (part: string) => problemsOf(withPart(part));
  const field = "The field behaviours.0.part in the header is not valid: ";
  assert.deepEqual(what("[]"), [["features/notes/add.md", `${field}The list names no part. Write null when all parts are tested together`]]);
  assert.deepEqual(what("[cli, service, cli]"), [["features/notes/add.md", `${field}The list names cli twice`]]);
  assert.deepEqual(what("3"), [["features/notes/add.md", `${field}It must be the id of a part, a list of these ids, or null`]]);
});

test("a YAML problem names the line in the file", () => {
  assert.match(problemsOf({ ...notesFiles, "features/notes/feature.md": "---\ntitle: Notes\ntitle: Again\n---\n" })[0]![1], /line 3/);
});

test("every broken page is reported, not only the first", () => {
  const wheres = problemsOf({ ...notesFiles, "parts/cli/part.md": "x", "features/notes/add.md": "x" }).map(([where]) => where);
  assert.deepEqual(wheres.sort(), ["features/notes/add.md", "parts/cli/part.md"]);
});

test("a page that must exist and does not is reported", () => {
  assert.deepEqual(problemsOf(without("system.md")).map(([where]) => where), ["system.md"]);
  for (const file of ["contract.md", "schema.json"]) {
    assert.deepEqual(problemsOf(without(`contracts/notes-api/${file}`)).map(([where]) => where), [`contracts/notes-api/${file}`]);
  }
});

test("a page in a place where no page is expected is reported, and other files are left alone", () => {
  assert.deepEqual(problemsOf({ ...notesFiles, "parts/service.md": "---\ntitle: S\n---\n" }).map(([where]) => where), ["parts/service.md"]);
  assert.deepEqual(problemsOf({ ...notesFiles, "notes.txt": "a: b", "guide/start.md": "Start" }), []);
});

const withHeader = (path: string, more: string): Files => ({ [path]: notesFiles[path]!.replace(/\n---\n/, `\n${more}\n---\n`) });

test("the new fields are read, and a description without them is the same as before", () => {
  const d = parsed({
    ...notesFiles,
    ...withHeader("features/notes/add.md", `steps:
  diagram: sequence
  outside: [You]
  list:
    - { id: send, from: You, to: cli, text: "You run the command." }
    - { id: again, back: send, text: "It starts again." }`),
    ...withHeader("contracts/notes-api/contract.md", `steps:
  diagram: flow
  list:
    - { id: ask, text: "Is the text empty?", yes: bad, no: done }
    - { id: done, text: "The note is saved.", end: complete }
    - { id: bad, text: "Nothing is saved.", end: failed }`),
    ...withHeader("parts/cli/part.md", "repo: notes"),
    "decisions/memory.md": "---\ntitle: Notes in memory\nabout: [service]\n---\nIt is simple.\n",
    "words.yaml": `own:
  - { word: note, means: "A short text that a person saved" }
preferred:
  - { write: temporary solution, instead_of: [stand-in, fake] }
`,
  });
  assert.deepEqual(d.features.find((f) => f.id === "notes.add")!.steps, { diagram: "sequence", outside: ["You"], list: [
    { id: "send", from: "You", to: "cli", text: "You run the command." }, { id: "again", back: "send", text: "It starts again." },
  ] });
  assert.deepEqual(d.contracts[0]!.steps, { diagram: "flow", list: [
    { id: "ask", text: "Is the text empty?", yes: "bad", no: "done" }, { id: "done", text: "The note is saved.", end: "complete" }, { id: "bad", text: "Nothing is saved.", end: "failed" },
  ] });
  assert.equal(d.parts.find((p) => p.id === "cli")!.repo, "notes");
  assert.deepEqual(d.decisions[0]!.about, ["service"]);
  assert.deepEqual(d.words, { own: [{ word: "note", means: "A short text that a person saved" }], preferred: [{ write: "temporary solution", insteadOf: ["stand-in", "fake"] }] });
  assert.deepEqual(DescriptionSchema.parse(d), d);

  const before = parsed(notesFiles);
  assert.deepEqual(before.words, { own: [], preferred: [] });
  for (const page of [...before.features, ...before.parts, ...before.contracts, ...before.decisions]) {
    for (const key of ["steps", "repo", "about"]) assert.ok(!(key in page), `${page.id} has the key ${key}`);
  }
});

test("names under outside may be left out", () => {
  const steps = `steps:\n  diagram: sequence\n  list:\n    - { id: a, from: cli, to: service, text: "It sends." }`;
  assert.deepEqual(parsed({ ...notesFiles, ...withHeader("features/notes/add.md", steps) }).features.find((f) => f.id === "notes.add")!.steps,
    { diagram: "sequence", outside: [], list: [{ id: "a", from: "cli", to: "service", text: "It sends." }] });
});

test("a words.yaml that is not valid names the file and the field", () => {
  for (const [text, what] of [
    ["own:\n  - { word: note }\n", "The field own.0.means is missing"],
    ["preferred:\n  - { write: note, insteadOf: [memo] }\n", "The file has a field that Maket does not know: preferred.0.insteadOf"],
    ["just text", "The file must hold fields, such as own and preferred"],
    ["own: [\n", "The YAML can't be read at line 2"],
  ] as const) {
    const problems = problemsOf({ ...notesFiles, "words.yaml": text });
    assert.ok(problems.some(([where, w]) => where === "words.yaml" && w.startsWith(what)), JSON.stringify(problems));
  }
  assert.deepEqual(parsed({ ...notesFiles, "words.yaml": "# No words yet\n" }).words, { own: [], preferred: [] });
});

test("a part in the folder of another part is inside it", () => {
  const d = parsed({ ...notesFiles, "parts/service/store/part.md": notesFiles["parts/service/part.md"]! });
  assert.deepEqual(d.parts.map((p) => [p.id, p.parent]), [["cli", null], ["service", null], ["store", "service"]]);
});

test("files with Windows line ends are read", () => {
  const windows = Object.fromEntries(Object.entries(notesFiles).map(([path, text]) => [path, text.replaceAll("\n", "\r\n")]));
  assert.equal(parsed(windows).parts.length, 2);
});

test("a guide of another form is left out, and the description can still be read", () => {
  assert.equal(parsed({ ...notesFiles, "guide/guide.md": "# My own guide\n" }).guide, undefined);
  assert.equal(parsed({ ...notesFiles, "guide/guide.md": "---\ntitle: Mine\nsteps: []\n---\n" }).guide, undefined);
  assert.ok(!("guide" in parsed(notesFiles)));
});
