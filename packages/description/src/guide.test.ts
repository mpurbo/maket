import assert from "node:assert/strict";
import { test } from "node:test";
import type { GuidePage, GuideResult, GuideStep } from "@maket/contracts";
import { checkGuide, GUIDE, guideSteps, guideText, parseDescription } from "@maket/description";
import { notesFiles } from "./fixture.ts";

const result: GuideResult = {
  title: "Operate Notes", intro: "How to start the notes service, use it and stop it.",
  start: [{ text: "Start the notes service.", run: "node service/src/main.ts", expect: "The notes service listens on http://127.0.0.1:4318", stays: true }],
  test: [{ text: "Save a note.", run: 'node cli/src/main.ts add "Buy milk"', expect: "1" }, { text: "List all notes.", run: "node cli/src/main.ts list", expect: "1 Buy milk" }],
  stop: [{ text: "Press Ctrl+C in the terminal window of step 1.", person: true }],
  configure: [{ variable: "NOTES_PORT", meaning: "The port on which the service listens.", without: "4318" }],
  problems: [{ see: "The service can't be reached.", do: "Start it, as in step 1." }],
};
const pageOf = (o: Partial<GuidePage> = {}): GuidePage => ({
  ...result, checked: { at: "2026-12-31T10:57:00.000Z", passed: true }, warning: false,
  temporary: [{ title: "Notes are stored in memory", effect: "Notes are lost when the service stops.", todo: "Send a request to store the notes in a file." }], ...o,
});
const readAgain = (g: GuidePage): GuidePage | undefined => {
  const d = parseDescription({ ...notesFiles, [GUIDE]: guideText(g) });
  assert.ok(d.ok, JSON.stringify(d));
  return d.value.guide;
};
/** What a person reads who opens the file in an editor and leaves out the header. */
const bodyOf = (g: GuidePage): string => guideText(g).split(/^---$/m).slice(2).join("---");

test("what guideText writes is read again as the same guide", () => {
  assert.equal(GUIDE, "guide/guide.md");
  const odd = `"quoted" 'single': a # b\n---\n- { x: [1] }\n\t\`\`\`\n| c | \\ \u2028 é`;
  for (const g of [
    pageOf(), pageOf({ warning: true, temporary: [], checked: null }), pageOf({ checked: { at: "2026-12-31T10:57:00.000Z", passed: false, step: null, saw: odd } }),
    pageOf({
      title: odd, intro: odd, start: [{ text: odd, run: odd, expect: odd, stays: true }, { text: "yes" }], configure: [{ variable: odd, meaning: "null", without: "" }], problems: [{ see: odd, do: "~" }],
      temporary: [{ title: odd, effect: null, todo: odd }],
    }),
  ]) assert.deepEqual(readAgain(g), g);
});

test("the steps are numbered through all chapters", () => {
  assert.deepEqual(guideSteps(result).map((s) => [s.number, s.text]), [
    [1, "Start the notes service."], [2, "Save a note."], [3, "List all notes."], [4, "Press Ctrl+C in the terminal window of step 1."],
  ]);
});

const only = (...start: GuideStep[]): GuideResult => ({ ...result, start, test: [], stop: [] });
const good: GuideStep = { text: "Run it.", run: "node a.ts" };
const HOME = "The command names a home folder, which does not exist on another computer";
const wrong: [string, GuideResult, [string, string][]][] = [
  ["a step that nobody can do", only(good, { text: "Look at it." }), [["guide, step 2", "The step has no command, and does not say that a person does it"]]],
  ["a command that keeps running without a text", only({ ...good, stays: true }, { ...good, stays: true, expect: " " }), [1, 2].map((n) => [`guide, step ${n}`, "A command that keeps running needs a text under expect, which says that it is ready"])],
  ["a command on two lines", only({ text: "Run it.", run: "node a.ts\nnode b.ts" }), [["guide, step 1", "The command has more than one line"]]],
  ["a home folder", only({ text: "Go.", run: "cd /Users/someone/notes" }, { text: "Go.", run: 'cat "/home/someone/x"', person: true }, good), [["guide, step 1", HOME], ["guide, step 2", HOME]]],
  ["only a person can do it", only({ text: "Press it.", person: true }, { ...good, person: true }), [["guide", "No step has a command that Maket can run"]]],
];
for (const [name, g, problems] of wrong) test(`each problem of a guide: ${name}`, () => assert.deepEqual(checkGuide(g), problems.map(([where, what]) => ({ where, what }))));

test("a good guide has no problem, also with an address that holds the word home", () => {
  assert.deepEqual(checkGuide(result), []);
  assert.deepEqual(checkGuide(only({ text: "Open it.", run: "curl http://127.0.0.1:1/home/page\n" })), []);
});

test("the text can be followed without the header", () => {
  const body = bodyOf(pageOf({ warning: true }));
  const inOrder = [
    "# Operate Notes", "Agents wrote the programs of this product.", result.intro, "## Start", "1. Start the notes service.", "node service/src/main.ts", "The notes service listens on http://127.0.0.1:4318", "This command keeps running.",
    "## Check that it works", "2. Save a note.", 'node cli/src/main.ts add "Buy milk"', "3. List all notes.", "1 Buy milk", "## Stop", "4. Press Ctrl+C", "Only a person can do this",
    "## Configure", "NOTES_PORT", "## Known problems", "The service can't be reached.", "## Temporary solutions in use", "Notes are stored in memory", "Notes are lost when the service stops.", "Send a request to store the notes in a file.",
  ];
  inOrder.reduce((from, text) => {
    const at = body.indexOf(text, from);
    assert.ok(at >= 0, `"${text}" is missing, or stands too early:\n${body}`);
    return at + text.length;
  }, 0);
  assert.doesNotMatch(bodyOf(pageOf()), /Agents wrote/);
  assert.doesNotMatch(bodyOf(pageOf({ temporary: [], configure: [], problems: [], stop: [] })), /## (Stop|Configure|Known|Temporary)/);
});

test("a command with backticks stays in its block", () => {
  assert.match(bodyOf(pageOf({ start: [{ text: "Run it.", run: "echo ```" }] })), /^ {3}````sh\n {3}echo ```\n {3}````$/m);
});

test("a guide that was not checked says so first", () => {
  const body = bodyOf(pageOf({ warning: true, checked: { at: "2026-12-31T10:57:00.000Z", passed: false, step: 3, saw: "1 Buy milk" } }));
  assert.match(body, /^\s*# Operate Notes\n\n> Agents wrote[^\n]*\n\nThis guide was not checked\. Step 3 failed: 1 Buy milk\n\nHow to start/);
  const none = bodyOf(pageOf({ checked: { at: "2026-12-31T10:57:00.000Z", passed: false, step: null, saw: "No agent could write a guide for the last request." } }));
  assert.match(none, /^\s*# Operate Notes\n\nThis guide was not checked\. No agent could write a guide for the last request\.\n\nHow to start/);
});
