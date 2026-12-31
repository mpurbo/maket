import assert from "node:assert/strict";
import { test } from "node:test";
import { DashboardSchema, GuideViewSchema } from "@maket/contracts";
import type { GuideCheck, GuidePage } from "@maket/contracts";
import { example, guide, inputOf } from "./fixture.ts";
import { guideView } from "./guide.ts";
import { dashboard } from "./index.ts";

const viewOf = (o: Partial<GuidePage> = {}) => guideView(inputOf({ shown: { ...example, guide: { ...guide, ...o } } }))!;
const looks = (o: Partial<GuidePage> = {}) => viewOf(o).chapters.flatMap((c) => c.steps.map((s) => s.look));
const at = new Date(2026, 11, 31, 10, 57).toISOString();
const failed = (step: number | null, saw: string): GuideCheck => ({ at, passed: false, step, saw });

test("the guide of the example is that of the mock-up", () => {
  const view = viewOf({ checked: { at, passed: true } });
  assert.deepEqual(view, {
    kind: "Guide", title: "Operate Notes", project: "Notes", intro: "How to start the notes service, use it and stop it. You need Node 22.18 or later.", warning: null, state: "Checked",
    note: "Maket ran steps 1 to 3 on a clean copy of the project on 31 December 2026 at 10:57, and saw what the guide says. Step 4 needs a person.",
    folder: "cd '/tmp/my notes'", file: "maket/description/guide/guide.md",
    chapters: [
      { title: "Start", steps: [{ number: 1, text: "Start the notes service.", run: "node service/src/main.ts", expect: "The notes service listens on http://127.0.0.1:4318", stays: true, look: "Checked" }] },
      { title: "Check that it works", steps: [
        { number: 2, text: "Save a note. The tool prints its id.", run: 'node cli/src/main.ts add "Buy milk"', expect: "1", stays: false, look: "Checked" },
        { number: 3, text: "List all notes.", run: "node cli/src/main.ts list", expect: "1 Buy milk", stays: false, look: "Checked" },
      ] },
      { title: "Stop", steps: [{ number: 4, text: "Press Ctrl+C in the terminal window of step 1.", run: null, expect: null, stays: false, look: "Only a person can do this" }] },
    ],
    configure: guide.configure, problems: guide.problems, temporary: guide.temporary,
  });
  assert.deepEqual(GuideViewSchema.parse(view), view);
});

test("the guide of a real product begins with a warning", () => {
  assert.equal(viewOf({ warning: true }).warning,
    "Agents wrote the programs of this product. In your own account, they can read, change and send your files. Decide in which account you follow this guide. README.md says what each account risks.");
});

test("a guide that was not checked says so, and which of its steps Maket has seen", () => {
  const view = viewOf({ checked: failed(3, "1 Buy milk") });
  assert.deepEqual([view.state, view.note], ["Not checked", "This guide was not checked. Step 3 failed: 1 Buy milk"]);
  assert.deepEqual(looks({ checked: failed(3, "x") }), ["Checked", "Checked", "Not checked", "Only a person can do this"]);
  assert.equal(viewOf({ checked: failed(null, "No agent could write a guide for the last request.") }).note, "This guide was not checked. No agent could write a guide for the last request.");
  assert.deepEqual(looks({ checked: failed(null, "x") }).slice(0, 3), ["Not checked", "Not checked", "Not checked"]);
  assert.deepEqual([viewOf({ checked: null }).state, viewOf({ checked: null }).note], ["Not checked", "This guide was not checked."]);
});

test("[guide/9] the note names each step that Maket ran, and each that needs a person", () => {
  const [run, person] = [{ text: "Run it.", run: "node a.ts" }, { text: "Press it.", person: true }] as const;
  const note = (...start: GuidePage["start"]) => viewOf({ start, test: [], stop: [], checked: { at, passed: true } }).note;
  assert.match(note(run), /^Maket ran step 1 on a clean copy .* and saw what the guide says\.$/);
  assert.match(note(run, person, run, person), /^Maket ran steps 1 and 3 on .* Steps 2 and 4 need a person\.$/);
  assert.match(note(run, run, person, run), /^Maket ran steps 1, 2 and 4 on .* Step 3 needs a person\.$/);
});

test("a chapter without steps is left out, and without a guide there is no view", () => {
  assert.deepEqual(viewOf({ stop: [] }).chapters.map((c) => c.title), ["Start", "Check that it works"]);
  assert.equal(guideView(inputOf({ shown: example })), null);
});

test("the dashboard says that there is a guide, and if it was checked", () => {
  const guideOf = (o?: Partial<GuidePage>) => dashboard(inputOf({ shown: o === undefined ? example : { ...example, guide: { ...guide, ...o } } }));
  assert.equal(guideOf().guide, null);
  assert.deepEqual(guideOf({}).guide, { title: "Operate Notes", state: "Checked", file: "maket/description/guide/guide.md" });
  assert.equal(guideOf({ checked: null }).guide?.state, "Not checked");
  assert.deepEqual(DashboardSchema.parse(guideOf({})), guideOf({}));
});
