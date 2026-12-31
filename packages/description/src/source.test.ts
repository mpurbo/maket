import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Covered, Description, Source } from "@maket/contracts";
import { checkCoverage, coverageText, parseDescription, readSource, sourceEntries } from "@maket/description";
import { notesFiles } from "./fixture.ts";

const textOf = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const texts = (document: string): string[] => sourceEntries(document).map((e) => e.text);

test("the document of the example has 10 entries", () => {
  assert.deepEqual(texts(textOf("examples/notes/requirements.md")), [
    "A person can add a note from the terminal.", "Each note gets an id, which is printed.", "A note without text is refused.",
    "The list shows the oldest note first.", "The list has one line for each note.", "The tool reads notes only through the service.",
    "Notes are still there after a restart of the service.", "Two people can share a list of notes.", "The notes can be read on a phone.",
    "Until now, the team wrote its notes on paper.",
  ]);
});

const rows: [string, string, string[]][] = [
  ["a heading without text is an entry", "# Tool\n\n## It works offline\n\n## Export\n\nAs CSV.", ["It works offline", "As CSV."]],
  ["a heading at the end is an entry, and the headings above it are not", "# Tool\n\n## Speed\n\n### Fast start ###", ["Fast start"]],
  ["nested items", "- a\n  - b\n\n    more of b\n- c", ["a", "b more of b", "c"]],
  ["a second paragraph belongs to the item below which it stands", "- a\n  - b\n\n  more of a\n\nnot of the list", ["a more of a", "b", "not of the list"]],
  ["a table without outer lines", "Name | Must\n--- | ---\nadd | yes\nlist | no", ["add | yes", "list | no"]],
  ["a table with outer lines and an empty row", "| Name |\n|:---:|\n| add |\n| |\n", ["add"]],
  ["a paragraph directly after a table", "|a|\n|-|\n|b|\nMore.", ["b", "More."]],
  ["Windows line ends", "One\r\ntwo.\r\n\r\n1. three\r\n2) four", ["One two.", "three", "four"]],
  ["a block of code is one entry, also with a list in it", "```\n- a\n\n- b\n```", ["- a - b"]],
  ["a block of code in an item", "- run:\n\n  ```sh\n  # not a heading\n  ```\n\n  and wait", ["run: and wait", "# not a heading"]],
  ["a block of code that nothing closes", "Text\n~~~\n# a\n```", ["Text", "# a ```"]],
  ["a block of code on the line of an item ends where it is closed", "- ```\n  code\n  ```\n- second\n- third\n\n## H\n\nMore.", ["code", "second", "third", "More."]],
  ["a block of code on the line of a numbered item", "1. ```sh\n   run it\n   ```\n\n   and wait\n2. second", ["and wait", "run it", "second"]],
  ["a table with only a head", "| Must work offline |\n|---|\n\nMore.", ["Must work offline", "More."]],
  ["a table whose rows are empty", "| Must work offline |\n|---|\n| |", ["Must work offline"]],
  ["a list that was copied from a text program", "It must:\n•\tadd\n•\tlist\n   ◦ the oldest first\n▪ delete", ["It must:", "add", "list", "the oldest first", "delete"]],
  ["a list directly after a paragraph", "It must:\n- add\n- list", ["It must:", "add", "list"]],
  ["a number at the start of a line belongs to the sentence", "It was built in\n2024. Then it changed.", ["It was built in 2024. Then it changed."]],
  ["a hashtag and a strong word are text", "#export is **new**\n\n**Must** work", ["#export is **new**", "**Must** work"]],
  ["lines of marks are no entries", "One\n\n---\n\n* * *\nTwo\n---\n-\n", ["One", "Two"]],
  ["a title with a line below it is a heading", "Tool\n====\n\nIt lists.", ["It lists."]],
  ["a quotation is read like other text", "> - a\n> - b\n\nc", ["a", "b", "c"]],
  ["a mark at the start of the file is no text", "\uFEFF# Tool\n\nIt lists.", ["It lists."]],
];
for (const [name, document, expected] of rows) test(`entries: ${name}`, () => assert.deepEqual(texts(document), expected));

const wordsOf = (text: string): string[] => text.match(/[\p{L}\p{N}]+/gu) ?? [];

test("[request.source/1] no word of a document is lost", () => {
  for (const document of [...rows.map((r) => r[1]), ...["examples/notes/requirements.md", "README.md", "docs/terms.md", "RUNBOOK.md"].map(textOf)]) {
    const entries = sourceEntries(document);
    const lines = document.split(/\r?\n/);
    // The head of a table stands above a line of only marks, and a block of code can name its language.
    const heads = lines.filter((line, i) => line.includes("|") && /^[\s>|:-]+$/.test(lines[i + 1] ?? "") && lines[i + 1]!.includes("|"));
    const languages = lines.filter((line) => /^[\s>]*(?:[-*+]\s+|\d+[.)]\s+)?(```|~~~)/.test(line));
    const left = new Map<string, number>();
    for (const word of [...entries.map((e) => e.text), ...new Set(entries.flatMap((e) => e.under)), ...heads, ...languages].flatMap(wordsOf)) left.set(word, (left.get(word) ?? 0) + 1);
    const headings = new Set(entries.flatMap((e) => e.under).flatMap(wordsOf));
    // The number of an item is a mark, and not a word.
    const lost = wordsOf(document.replace(/^[\s>]*\d+[.)](?=\s)/gm, "")).filter((word) => {
      const n = left.get(word) ?? 0;
      left.set(word, n - 1);
      // The same heading can stand twice, and counts once here.
      return n <= 0 && !headings.has(word);
    });
    assert.deepEqual(lost, [], document.slice(0, 60));
  }
});

test("the numbers begin with 1 and have no gap", () => {
  const entries = sourceEntries(textOf("README.md"));
  assert.ok(entries.length > 50);
  assert.deepEqual(entries.map((e) => e.number), entries.map((_, i) => i + 1));
});

test("an entry has the headings above it, the outermost first", () => {
  const document = "Before\n\n# Tool\n\n## Notes\n\n- add\n\n#### Later\n\nshare\n\n## Export\n\nCSV\n\n# End\n\ndone";
  assert.deepEqual(sourceEntries(document).map((e) => [e.text, e.under]), [
    ["Before", []], ["add", ["Tool", "Notes"]], ["share", ["Tool", "Notes", "Later"]], ["CSV", ["Tool", "Export"]], ["done", ["End"]],
  ]);
});

const refusal = (text: string): string | null => {
  const read = readSource("a.md", text);
  return read.ok ? null : read.problems.map((p) => p.what).join("\n");
};

test("[request.source/2] each reason for which a document is refused", () => {
  for (const empty of ["", " \n\n", "---\n", "| |\n|---|\n"]) assert.equal(refusal(empty), "The document has no text.", JSON.stringify(empty));
  // A picture and a text in another encoding give these signs when they are read as UTF-8.
  for (const other of ["PNG\0", "caf\uFFFD"]) assert.equal(refusal(other), "Maket can read only text, such as Markdown.");
  const items = (n: number): string => Array.from({ length: n }, (_, i) => `- Entry ${i}`).join("\n");
  assert.equal(refusal(items(200)), null);
  assert.equal(refusal(items(201)), "The document has 201 entries. Maket accepts at most 200. Divide it, and send one part after the other.");
  assert.equal(refusal("a".repeat(200_000)), null);
  assert.equal(refusal("a".repeat(200_001)), "The document has 200,001 characters. Maket accepts at most 200,000. Divide it, and send one part after the other.");
});

test("the document keeps its text, and gets a name that a file can have", () => {
  const text = "\uFEFFOne\r\n\r\nTwo";
  assert.deepEqual(readSource("my notes.md", text), { ok: true, value: { name: "my-notes.md", text, entries: [{ number: 1, text: "One", under: [] }, { number: 2, text: "Two", under: [] }] } });
  const names: [string, string][] = [
    ["requirements.md", "requirements.md"], ["../../etc/passwd", "document..-..-etc-passwd"], [".env", "document.env"], ["", "document"], ["Anforderungen für 2.md", "Anforderungen-f-r-2.md"],
    ["coverage.md", "document-coverage.md"], ["COVERAGE.md", "document-coverage.md"], ["coverage.txt", "coverage.txt"], [`${"a".repeat(300)}.md`, `${"a".repeat(97)}.md`],
  ];
  for (const [given, expected] of names) {
    const read = readSource(given, "One");
    assert.equal(read.ok && read.value.name, expected, given);
  }
});

test("a document that is hard to read takes no longer than a short moment", () => {
  const started = performance.now();
  for (const piece of [" ", "-", "# ", "|", "| ", "`", "> ", "- ", "1. ", "a "]) {
    sourceEntries(piece.repeat(200_000 / piece.length));
    sourceEntries(`${piece.repeat(100_000 / piece.length)}\n`.repeat(2));
    sourceEntries(`${piece}\n`.repeat(200_000 / (piece.length + 1)));
  }
  assert.ok(performance.now() - started < 5000);
});

// The coverage list

const description = (files = notesFiles): Description => {
  const parsed = parseDescription(files);
  assert.ok(parsed.ok);
  return parsed.value;
};
const sourceOf = (...entries: string[]): Source => {
  const read = readSource("needs.md", entries.map((e) => `- ${e}`).join("\n"));
  assert.ok(read.ok);
  return read.value;
};
const two = sourceOf("A person adds a note.", `${"long ".repeat(20)}end`);
const fits: Covered[] = [{ entry: 1, status: "included", where: ["notes.add/1"] }, { entry: 2, status: "later", why: "It needs a server." }];

const wrongLists: [string, Covered[] | undefined, string[]][] = [
  ["an entry is missing", [fits[0]!], [`Entry 2 is missing: "${"long ".repeat(16)}"`]],
  ["there is no list", undefined, ['Entry 1 is missing: "A person adds a note."', `Entry 2 is missing: "${"long ".repeat(16)}"`]],
  ["an entry is listed twice", [...fits, fits[1]!, fits[1]!], ["Entry 2 is listed twice"]],
  ["a number that the document does not have", [...fits, { entry: 3, status: "dropped", why: "No." }], ["Entry 3 does not exist"]],
  ["an included entry without a place", [{ entry: 1, status: "included" }, fits[1]!], ["Entry 1 is included, but says nothing under where"]],
  ["an empty place", [{ entry: 1, status: "included", where: [] }, fits[1]!], ["Entry 1 is included, but says nothing under where"]],
  ["places that do not exist", [{ entry: 1, status: "included", where: ["notes.add/9", "system.md", "system.md#x", "features/notes/add.md#no-direct-access", "notes.add/1"] }, fits[1]!],
    ["notes.add/9", "system.md", "system.md#x", "features/notes/add.md#no-direct-access"].map((x) => `Entry 1 names ${x}, which is neither a behaviour nor a rule`)],
  ["no reason", [{ entry: 1, status: "dropped" }, { entry: 2, status: "not-a-requirement", why: " " }], ["Entry 1 needs a reason under why", "Entry 2 needs a reason under why"]],
];
test("each problem of a coverage list", () => {
  for (const [name, list, expected] of wrongLists) {
    assert.deepEqual(checkCoverage(two, list, description()), expected.map((what) => ({ where: "coverage", what })), name);
  }
});

/** The example with a rule on the page of a feature and of a part. */
const withRules = description({
  ...notesFiles,
  "features/notes/add.md": notesFiles["features/notes/add.md"]!.replace("---\n", "---\nrules:\n  - { id: short, text: A note is short. }\n"),
  "parts/cli/part.md": notesFiles["parts/cli/part.md"]!.replace("---\n", "---\nrules:\n  - { id: fast, text: It is fast. }\n  - { id: http-only, text: It uses only HTTP. }\n"),
});

test("a list without a gap has no problem, and an entry can lead to any behaviour or rule of the whole description", () => {
  assert.deepEqual(checkCoverage(two, fits, description()), []);
  assert.deepEqual(checkCoverage(two, [{ entry: 1, status: "included", where: ["system.md#no-direct-access", "features/notes/add.md#short", "parts/cli/part.md#http-only"] }, fits[1]!], withRules), []);
});

test("the coverage list as a file says what became of each entry, and leads to the pages", () => {
  const source = sourceOf("A person adds a note.", "`a|b` is allowed, and c\\|d.", "Only HTTP.", "On a phone.", "On paper.");
  const list: Covered[] = [
    { entry: 5, status: "not-a-requirement", why: "It is background." }, { entry: 4, status: "later", why: "First the terminal." },
    { entry: 1, status: "included", where: ["notes.add/1", "notes.add/3", "notes.add/4", "notes.list/2"] }, { entry: 2, status: "dropped", why: "a | b" },
    { entry: 3, status: "included", where: ["parts/cli/part.md#http-only", "system.md#no-direct-access"] },
  ];
  assert.equal(coverageText(source, list, withRules), `# Coverage of needs.md

Maket wrote this list when it saved the proposal. Each paragraph, list item and table row of the document is one entry. The list says what happened to it.

| No. | What the document says | What happened to it | Where it is, or why not |
|---|---|---|---|
| 1 | A person adds a note. | In the description | [Add a note](../../description/features/notes/add.md), behaviours 1, 3 and 4. [List all notes](../../description/features/notes/list.md), behaviour 2 |
| 2 | \`a\\|b\` is allowed, and c\\|d. | Dropped | a \\| b |
| 3 | Only HTTP. | In the description | [Command line tool](../../description/parts/cli/part.md), rule 2. [Overview](../../description/system.md), rule 1 |
| 4 | On a phone. | Later | First the terminal. |
| 5 | On paper. | Not a requirement | It is background. |
`);
});
