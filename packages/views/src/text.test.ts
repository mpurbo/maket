import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { InlineSchema, TextBlockSchema } from "@maket/contracts";
import type { Inline, TextBlock } from "@maket/contracts";
import { example } from "./fixture.ts";
import { addressOf, inline, readText } from "./text.ts";

const plain = (text: string): Inline => ({ text, look: "plain", to: null });
const code = (text: string): Inline => ({ text, look: "code", to: null });
const strong = (text: string): Inline => ({ text, look: "strong", to: null });
const paragraph = (...text: Inline[]): TextBlock => ({ kind: "paragraph", text });

const PAGE = `The first line
goes on here, with \`code\` and **bold** words.
## A heading
- One
- Two with \`code\`

1. First
2. Second

| Name | Meaning |
|---|:-:|
| \`a\` | **A** |
| b \\| c | |

\`\`\`sh
node  main.ts   # not a heading

- not a list
\`\`\`
The end.`;

test("paragraphs, headings, lists, tables and code become blocks", () => {
  const blocks = readText(PAGE, "system.md");
  assert.deepEqual(blocks, [
    paragraph(plain("The first line goes on here, with "), code("code"), plain(" and "), strong("bold"), plain(" words.")),
    { kind: "heading", text: [plain("A heading")] },
    { kind: "list", isNumbered: false, items: [[plain("One")], [plain("Two with "), code("code")]] },
    { kind: "list", isNumbered: true, items: [[plain("First")], [plain("Second")]] },
    { kind: "table", head: [[plain("Name")], [plain("Meaning")]], rows: [[[code("a")], [strong("A")]], [[plain("b | c")], []]] },
    { kind: "code", text: "node  main.ts   # not a heading\n\n- not a list" },
    paragraph(plain("The end.")),
  ]);
  assert.deepEqual(TextBlockSchema.array().parse(blocks), blocks);
  assert.deepEqual(readText(PAGE.replaceAll("\n", "\r\n"), "system.md"), blocks);
  assert.deepEqual(readText("\n \n", "system.md"), []);
});

test("a list item that goes on in the next line is one item, and a list inside a list is flat", () => {
  assert.deepEqual(readText("- One\n  goes on\n  1. Inside\n  2. Also inside\n\n  With a paragraph.\n- Two\n\nAfter it.", "system.md"), [
    { kind: "list", isNumbered: false, items: [[plain("One goes on")], [plain("Inside")], [plain("Also inside With a paragraph.")], [plain("Two")]] },
    paragraph(plain("After it.")),
  ]);
});

test("a number at the start of a line does not begin a list in the middle of a sentence", () => {
  assert.deepEqual(readText("It was built in\n2024. It still works.", "system.md"), [paragraph(plain("It was built in 2024. It still works."))]);
});

test("a code block that is never closed goes to the end, and one inside a list keeps its lines", () => {
  assert.deepEqual(readText("~~~\na\nb", "system.md"), [{ kind: "code", text: "a\nb" }]);
  assert.deepEqual(readText("- Run it:\n  ```\n  a\n    b\n  ```\n- ```\n  c\n  ```\nEnd", "system.md"), [
    { kind: "list", isNumbered: false, items: [[plain("Run it:")]] }, { kind: "code", text: "a\n  b" }, { kind: "code", text: "c" }, paragraph(plain("End")),
  ]);
});

test("each page has an address, and other files have none", () => {
  const rows: [string, string | null][] = [
    ["features/notes/feature.md", "#/feature/notes"], ["features/notes/add.md", "#/feature/notes.add"], ["features/notes/50%.md", "#/feature/notes.50%25"],
    ["contracts/notes-api/contract.md", "#/contract/notes-api"], ["parts/a/b/part.md", "#/part/b"], ["parts/a/part.md", "#/part/a"],
    ["system.md", "#/overview"], ["decisions/0001-x.md", "#/overview"],
    ["contracts/notes-api/schema.json", null], ["contracts/notes-api/examples/add.json", null], ["words.yaml", null], ["features/feature.md", null], ["parts/part.md", null], ["../system.md", null], ["", null],
  ];
  for (const [path, address] of rows) assert.equal(addressOf(path), address, path);
});

test("a link to a page leads to its address, and a link to another file is only text", () => {
  assert.deepEqual(inline("See the [Notes API](../../contracts/notes-api/contract.md).", "features/notes/add.md"),
    [plain("See the "), { text: "Notes API", look: "plain", to: "#/contract/notes-api" }, plain(".")]);
  assert.deepEqual(inline("[schema](schema.json)", "contracts/notes-api/contract.md"), [plain("schema (schema.json)")]);
  assert.deepEqual(inline("[Add](add.md#top \"A title\") and [`all`](<list.md>)", "features/notes/feature.md"),
    [{ text: "Add", look: "plain", to: "#/feature/notes.add" }, plain(" and "), { text: "all", look: "code", to: "#/feature/notes.list" }]);
  assert.deepEqual(inline("**[Node](https://nodejs.org/a_(b))**", "system.md"), [{ text: "Node", look: "strong", to: "https://nodejs.org/a_(b)" }]);
  for (const to of ["#top", "../../../README.md", "/system.md", "%zz/part.md"]) assert.deepEqual(inline(`[a](${to})`, "system.md"), [plain(`a (${to})`)], to);
});

test("a link that can't be opened shows where it leads, once", () => {
  assert.deepEqual(inline("**[press](javascript:alert(1))** it", "system.md"), [{ text: "press (javascript:alert(1))", look: "strong", to: null }, plain(" it")]);
  assert.deepEqual(inline("[http://a.example](http://a.example)", "system.md"), [plain("http://a.example")]);
});

test("HTML and dangerous links stay text", () => {
  assert.deepEqual(inline("<img src=x onerror=alert(1)>", "system.md"), [plain("<img src=x onerror=alert(1)>")]);
  for (const to of ["javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,x", "//example.com", "http://example.com"]) {
    assert.deepEqual(inline(`[press](${to})`, "system.md").map((i) => i.to), [null], to);
  }
});

test("bold, code and emphasis follow the usual rules, and what is not closed stays as text", () => {
  const rows: [string, Inline[]][] = [
    ["An *important* and _quiet_ word", [plain("An important and quiet word")]],
    ["snake_case_name and 2 * 3 * 4", [plain("snake_case_name and 2 * 3 * 4")]],
    ["**never closed, `also not", [plain("**never closed, `also not")]],
    ["**bold with `**` inside**", [strong("bold with "), code("**"), strong(" inside")]],
    ["`` a ` b `` and \\*stars\\*", [code("a ` b"), plain(" and *stars*")]],
    ["[no link] (here) and [open](", [plain("[no link] (here) and [open](")]],
    ["![A picture](a.png)", [plain("A picture (a.png)")]],
    ["packages/**/*.ts and 2*3*4", [plain("packages/**/*.ts and 2*3*4")]],
    ["", []],
  ];
  for (const [text, expected] of rows) {
    assert.deepEqual(inline(text, "system.md"), expected, text);
    assert.deepEqual(InlineSchema.array().parse(expected), expected);
  }
});

const wordsOf = (text: string): string[] => text.match(/[\p{L}\p{N}]+/gu) ?? [];
const textOf = (b: TextBlock): string => {
  const join = (inlines: Inline[]): string => inlines.map((i) => i.text).join("");
  return b.kind === "code" ? b.text : b.kind === "list" ? b.items.map(join).join("\n") : b.kind === "table" ? [b.head, ...b.rows].flat().map(join).join("\n") : join(b.text);
};

test("no character is lost", () => {
  const folder = join(import.meta.dirname, "../../../maket/description");
  const files = readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((path) => path.endsWith(".md"))
    .map((path) => ({ path, body: readFileSync(join(folder, path), "utf8").replace(/^---\n.*?\n---\n/s, "") }));
  const pages = [...files, ...[example.system, ...example.features, ...example.parts, ...example.contracts].map(({ body }) => ({ path: "system.md", body }))];
  assert.ok(files.length > 20);
  for (const { path, body } of pages) {
    // The numbers of a list are drawn by the browser, and the target of a link is not shown.
    const expected = body.replace(/^\s*\d+[.)] /gm, "").replace(/\]\([^)\s]*\)/g, "]");
    assert.deepEqual(wordsOf(readText(body, path).map(textOf).join("\n")), wordsOf(expected), path);
  }
});
