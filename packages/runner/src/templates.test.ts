import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description, Files } from "@maket/contracts";
import { checkDescription, checkForm, parseDescription } from "@maket/description";
import { shapePrompt } from "./prompts.ts";
import { INSTRUCTIONS, pagesSection, TEMPLATES } from "./templates.ts";

const VALUES: Record<string, string> = {
  title: "Notes", purpose: "Save short notes.", rule: "short-notes", area: "personal data", path: "cli/**", command: "run-tests", stack: "TypeScript",
  feature: "notes", detail: "add", part: "cli", contract: "notes-api", decision: "0001-memory", behaviour: "The tool prints the id.",
  text: "It is short.", step: "It starts.", who: "You", word: "note", meaning: "A short text", other: "memo",
};
const filled = (text: string): string => text.replace(/\{\{([^{}]*)\}\}/g, (_, name: string) => {
  assert.ok(Object.hasOwn(VALUES, name), `The test has no value for {{${name}}}`);
  return VALUES[name]!;
});

const templates = Object.values(TEMPLATES);
/** What the agent writes beside a contract page. */
const beside: Files = { "contracts/notes-api/schema.json": "{}", "contracts/notes-api/examples/add.json": "{}" };

const accepted = (files: Files): Description => {
  const parsed = parseDescription(files);
  assert.ok(parsed.ok, JSON.stringify(parsed));
  assert.deepEqual(checkDescription(parsed.value), []);
  return parsed.value;
};

test("each template can be read when its placeholders are replaced", () => {
  const files = { ...Object.fromEntries(templates.map((t) => [filled(t.path), filled(t.text)])), ...beside };
  assert.equal(Object.keys(files).length, templates.length + 2);
  assert.deepEqual(checkForm(files, accepted(files)), { problems: [], warnings: [] });
});

test("a template that is returned as it is has a problem for each placeholder", () => {
  // The names in the paths are replaced, because they are not part of the text.
  const files = { ...Object.fromEntries(templates.map((t) => [filled(t.path), t.text])), ...beside };
  const parsed = parseDescription(files);
  assert.ok(parsed.ok, JSON.stringify(parsed));
  const { problems } = checkForm(files, parsed.value);
  for (const { path, text } of templates) {
    const names = [...new Set(text.match(/\{\{[^{}]*\}\}/g))];
    assert.ok(names.length > 0, path);
    for (const name of names) assert.ok(problems.some((p) => p.where === filled(path) && p.what === `The page still has the placeholder ${name}`), `${path}: ${name}`);
  }
});

test("a new project gets the five default rules, and an existing one does not", () => {
  const ids = ["modular-parts", "pure-core", "contracts-only", "test-first", "observability"];
  for (const id of ids) assert.deepEqual([pagesSection(true).includes(id), pagesSection(false).includes(id)], [true, false], id);
});

test("the overview with the default rules can be read, and holds nothing of the instructions", () => {
  const overview = /### system\.md\n\n````\n([^]*?)\n````/.exec(pagesSection(true))![1]!;
  const files = { "system.md": filled(overview) };
  const d = accepted(files);
  assert.equal(d.system.rules.length, 5);
  assert.deepEqual(checkForm(files, d, INSTRUCTIONS).problems, []);
});

test("the examples of steps in the instructions can be drawn, but not returned as they are", () => {
  const examples = [...INSTRUCTIONS.matchAll(/```yaml\n([^]*?)\n\s*```/g)].map((m) => m[1]!.replace(/^ {3}/gm, ""));
  assert.equal(examples.length, 2);
  const kinds = examples.map((steps) => {
    const page = (text: string): Files => ({
      "system.md": filled(TEMPLATES.overview.text), "parts/cli/part.md": filled(TEMPLATES.part.text), "features/notes/feature.md": `---\ntitle: Notes\n${text}\n---\n`,
    });
    const parsed = parseDescription(page(steps));
    assert.ok(parsed.ok && checkForm(page(steps), parsed.value).problems.some((p) => p.what.includes("{{text}}")), JSON.stringify(parsed));
    return accepted(page(filled(steps))).features[0]!.steps!.diagram;
  });
  assert.deepEqual(kinds, ["sequence", "flow"]);
});

// Without these sentences, the agents of docs/experiments/guide.md wrote pages that Maket could not read.
test("the agent learns from where a path counts, and that a part never uses a contract", () => {
  assert.match(pagesSection(true), /`uses` on a part holds the ids of the parts whose code it imports, and never a contract\. Most parts leave it out\./);
  assert.match(shapePrompt({ request: "x", files: {}, notes: [], latest: null, source: null }), /Each path is relative to maket\/description, such as `system\.md` or `features\/notes\/add\.md`\./);
});

test("the agent sees the instructions, every template and how a part is tested", () => {
  const section = pagesSection(false);
  assert.ok(section.includes(INSTRUCTIONS));
  for (const { path, text } of templates) assert.ok(section.includes(`### ${path}\n\n\`\`\`\`\n${text.trimEnd()}\n`), path);
  assert.match(section, /A test command writes a JUnit report to the file named in \$MAKET_REPORT\./);
});
