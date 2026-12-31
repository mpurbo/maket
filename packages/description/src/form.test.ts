import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description, Files, Problem } from "@maket/contracts";
import { checkForm, MAX_WORDS, parseDescription } from "@maket/description";
import type { Form } from "@maket/description";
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
const formOf = (changed: Files, foreign?: string): Form => checkForm({ ...notesFiles, ...changed }, described(changed), foreign);
/** The page "Add a note" with this text below its header. */
const add = (body: string): Files => ({ "features/notes/add.md": `${notesFiles["features/notes/add.md"]!}\n${body}\n` });
const at = (where: string, ...what: string[]): Problem[] => what.map((w) => ({ where, what: w }));
const ADD = "features/notes/add.md";
const LIST = "features/notes/list.md";

test("the example has no problem and no warning", () => assert.deepEqual(checkForm(notesFiles, described()), { problems: [], warnings: [] }));

const LONG = "The service saves every note in one file on the disk.";
const words = (...preferred: string[]): Files => ({ "words.yaml": `preferred:\n${preferred.map((p) => `  - ${p}\n`).join("")}` });
const standIn = words("{ write: temporary solution, instead_of: [stand-in, fake] }");

const wrong: [string, Files, Problem[]][] = [
  ["a link to a page that does not exist", add("See [the page](../x.md)."), at(ADD, "The link to ../x.md leads nowhere")],
  ["a link that leaves the description", add("See [the page](../../../README.md#start)."), at(ADD, "The link to ../../../README.md#start leads nowhere")],
  ["a link in a behaviour", edit(LIST, "all notes, oldest first", "[all notes](all.md)"), at(LIST, "The link to all.md leads nowhere")],
  ["a sentence on two pages", { ...add(LONG), ...edit("parts/service/part.md", "Keeps the notes", `${LONG} Keeps the notes`) },
    [...at(ADD, `This sentence is also on parts/service/part.md: "${LONG}"`), ...at("parts/service/part.md", `This sentence is also on ${ADD}: "${LONG}"`)]],
  ["a behaviour that the text repeats", add("If the text is empty, the service answers\n400 and **saves nothing**."), at(ADD, 'This sentence is twice on the page: "If the text is empty, the service answers 400 and saves nothing."')],
  ["a word that another one replaces", { ...standIn, ...add("A Stand-in keeps the notes. It is a\nfake.") }, at(ADD, 'Write "temporary solution" and not "stand-in"', 'Write "temporary solution" and not "fake"')],
  ["such a word in a step", { ...standIn, ...edit(LIST, "behaviours:", "steps: { diagram: flow, list: [{ id: a, end: complete, text: The fake answers }] }\nbehaviours:") }, at(LIST, 'Write "temporary solution" and not "fake"')],
  ["such a word in a title", { ...standIn, ...edit("system.md", "title: Notes", "title: Fake notes") }, at("system.md", 'Write "temporary solution" and not "fake"')],
  ["a file that nobody would see", { "notes.txt": "x", "contracts/notes-api/examples/more/a.json": "{}" },
    [...at("contracts/notes-api/examples/more/a.json", "Maket does not know this file, so nobody would see it"), ...at("notes.txt", "Maket does not know this file, so nobody would see it")]],
  ["behaviours beside detail pages", edit("features/notes/feature.md", "title: Notes", "title: Notes\nbehaviours:\n  - { id: 1, part: cli, text: It works }"),
    at("features/notes/feature.md", "A page with detail pages has no behaviours of its own. Move them to a detail page")],
  ["a diagram in a text", add("```mermaid\nflowchart LR\n```\n\n~~~ d2\na -> b\n~~~"),
    at(ADD, "The Build Dashboard does not draw this diagram. Write the steps in the header", "The Build Dashboard does not draw this diagram. Write the steps in the header")],
  ["placeholders", { ...add("It is for {{who}}, and only for {{who}}."), ...edit("system.md", "title: Notes", 'title: "{{title}}"') },
    [...at(ADD, "The page still has the placeholder {{who}}"), ...at("system.md", "The page still has the placeholder {{title}}")]],
  ["a placeholder in words.yaml", words('{ write: "{{word}}", instead_of: [] }'), at("words.yaml", "The page still has the placeholder {{word}}")],
];
for (const [name, changed, problems] of wrong) test(`${name} is reported`, () => assert.deepEqual(formOf(changed), { problems, warnings: [] }));

test("a sentence of the instructions for the agent is reported", () => {
  const foreign = `1. ${LONG}\n2. A page has a title.`;
  assert.deepEqual(formOf(add(`${LONG} A page has a title.`), foreign), { problems: at(ADD, `This sentence comes from the instructions for the agent: "${LONG}"`), warnings: [] });
});

test("a page that is too long gets a warning", () => {
  assert.equal(MAX_WORDS, 400);
  // The header stays, and does not count.
  const long = (n: number): Files => ({ [ADD]: notesFiles[ADD]!.replace(/\n---\n[^]*$/, `\n---\n\n${Array.from({ length: n }, (_, i) => `w${i}`).join(" ")}\n`) });
  assert.deepEqual(formOf(long(400)), { problems: [], warnings: [] });
  assert.deepEqual(formOf(long(512)), { problems: [], warnings: at(ADD, "The page has 512 words. With more than 400, it probably needs a detail page") });
});

test("a link to a page, to an address on the internet, and one to a heading of the same page, are no problem", () => {
  assert.deepEqual(formOf(add(`[List](list.md), [part](../../parts/cli/part.md#top "The part"), [schema](../../contracts/notes-api/schema.json),
[web](https://example.com/x.md), [mail](mailto:a@example.com), [below](#below) and \`[code](x.md)\`.

\`\`\`md
[code](x.md)
\`\`\``)).problems, []);
});

test("a word inside another word, between backticks or inside the preferred words, is not reported", () => {
  const preferred = words("{ write: Build Dashboard, instead_of: [dashboard] }", "{ write: simulated agent, instead_of: [fake] }");
  assert.deepEqual(formOf({ ...preferred, ...add("The fakery is in `fake`, and the Build Dashboard shows it.\n\n```\nfake\n```") }).problems, []);
});

test("short sentences, and sentences that differ only in their code, may repeat", () => {
  assert.deepEqual(formOf(add("The service saves the note. The service saves the note.\n\n- A person runs `notes add` in the terminal to begin with it.\n- A person runs `notes list` in the terminal to begin with it.")).problems, []);
});

test("[request.propose/7] two pages may link to the same page with the same sentence", () => {
  const linked = "A failed command prints a message, as the [Command line tool](../../parts/cli/part.md) describes it.";
  const list = (body: string): Files => ({ [LIST]: `${notesFiles[LIST]!}\n${body}\n` });
  assert.deepEqual(formOf({ ...add(linked), ...list(linked) }).problems, []);
  // The sentence beside the link is no link, and an address on the internet is no page.
  const beside = "It says which exit code each of the commands has.";
  assert.deepEqual(formOf({ ...add(`${linked} ${beside}`), ...list(`${linked} ${beside}`) }).problems,
    [...at(ADD, `This sentence is also on ${LIST}: "${beside}"`), ...at(LIST, `This sentence is also on ${ADD}: "${beside}"`)]);
  const outside = "The format of each note follows [this standard](https://example.com/x) in all parts.";
  assert.equal(formOf({ ...add(outside), ...list(outside) }).problems.length, 2);
  assert.deepEqual(formOf(add(`${linked} ${linked}`)).problems, at(ADD, 'This sentence is twice on the page: "A failed command prints a message, as the Command line tool describes it."'));
});

test("list items, table cells and headings are sentences of their own", () => {
  const body = `# One heading\n\n- ${LONG}\n- Another item\n\n| Step | What |\n|---|---|\n| 1 | ${LONG} |`;
  assert.deepEqual(formOf(add(body)).problems, at(ADD, `This sentence is twice on the page: "${LONG}"`));
});

test("a guide that can't be read is named with its reason, and other files beside it are not known", () => {
  assert.deepEqual(formOf({ "guide/guide.md": "# My own guide\n", "guide/more.md": "More {{words}}\n" }).problems, [
    ...at("guide/guide.md", "The Build Dashboard does not show this guide, and Maket replaces it after the next build. The page does not start with a YAML header between two lines of ---"),
    ...at("guide/more.md", "Maket does not know this file, so nobody would see it"),
  ]);
});
