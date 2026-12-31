import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { commandLine, DashboardSchema } from "@maket/contracts";
import type { CoverageRow, Dashboard } from "@maket/contracts";
import { dashboardText } from "./text.ts";

const example = (name: string): Dashboard =>
  DashboardSchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "../../../maket/description/contracts/local-api/examples", name), "utf8")));
const command = (...words: string[]): string => commandLine("maket", ...words);
const address = (to: string): string => `http://127.0.0.1:4747/?token=t${to}`;
const textOf = (d: Dashboard): string => dashboardText(d, command, address);
const decides = (text: string): string[] => text.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("maket decide"));

const recorded = example("notes-waiting.json");
const waiting = { ...recorded, decision: { ...recorded.decision!, request: "r1", asked: [] } };
const [question] = waiting.decision!.questions;
const other = { id: "size", text: "How long may a note be?", again: "Its text changed.", selected: null, choices: [
  { name: "80", effect: null, isRecommended: false }, { name: "200", effect: null, isRecommended: true },
], subject: { about: "proposal:1:question:size", says: "not-needed" as const, text: "Question: How long may a note be?", isOn: false } };

test("with two questions, each other choice has a command with the recommended answer to the other question", () => {
  const choices = question!.choices.map((c, i) => ({ ...c, name: ["Memory", "File"][i]! }));
  const text = textOf({ ...waiting, decision: { ...waiting.decision!, questions: [{ ...question!, choices }, other] } });
  assert.deepEqual(decides(text), [
    "maket decide --request r1 --proposal 1 --answer storage=Memory --answer size=200 --approve",
    "maket decide --request r1 --proposal 1 --answer storage=File --answer size=200",
    "maket decide --request r1 --proposal 1 --answer storage=Memory --answer size=80",
    "maket decide --request r1 --proposal 1 --request-changes 'Write here what should change.'",
  ]);
  assert.match(text, /Its text changed\./);
});

test("without an approval no command approves, and the structure has its own section", () => {
  const text = textOf({ ...waiting, decision: { ...waiting.decision!, count: 1, questions: [other], approval: null } });
  assert.deepEqual(decides(text)[0], "maket decide --request r1 --proposal 1 --answer size=200");
  assert.match(text, /^Structure$/m);
});

test("an approval without a question has one command to approve", () => {
  const text = textOf({ ...waiting, decision: { ...waiting.decision!, count: 1, questions: [] } });
  assert.deepEqual(decides(text), ["maket decide --request r1 --proposal 1 --approve", "maket decide --request r1 --proposal 1 --request-changes 'Write here what should change.'"]);
});

test("each thing that can be tried again has its own command", () => {
  const retry = (item: string, text: string, wayOut: string | null) => ({ item, title: "The agent is missing something", text, reasons: ["The program ffmpeg: It converts sound"], effect: "The agent continues.", wayOut, other: null, guide: null, subject: { about: `retry:${item}`, says: "not-needed" as const, text: "The agent is missing something", isOn: false } });
  const text = textOf({ ...example("notes-complete.json"), retries: [retry("missing:a", "The task A can't continue.", null), retry("close:1", "The tests failed.", "The only way out:")] });
  assert.match(text, /Action required \(2\)\n\nThe agent is missing something\nThe task A can't continue\.\n {2}The program ffmpeg: It converts sound\nTo try again, run:\n {2}maket retry --item missing:a\nThe agent continues\.\n\n/);
  assert.match(text, /The tests failed\.[^]*maket retry --item close:1\nThe agent continues\.\nThe only way out:\n {2}node \S+ delete-run-data /);
});

test("a guide that does not work shows its failed step, and a command for each answer", () => {
  const retry = {
    item: "guide", title: "The guide does not work", text: "An agent wrote the guide 3 times.", reasons: [], effect: "A new agent writes the guide.", wayOut: null,
    other: { answer: "complete without a checked guide", label: "Complete without a checked guide", effect: "The product goes to the main branch." },
    guide: { step: { number: 3, text: "List all notes.", run: "node a.ts list", expect: "1: Buy milk" }, saw: "1 Buy milk\n2 Call Ana", earlier: [{ attempt: 1, reason: "Step 1, node a.ts: x" }, { attempt: 2, reason: "Step 3" }] },
    subject: { about: "retry:guide", says: "not-needed" as const, text: "The guide does not work", isOn: false },
  };
  assert.ok(textOf({ ...example("notes-complete.json"), retries: [retry] }).includes(`The guide does not work
An agent wrote the guide 3 times.
Step 3 of the last guide: List all notes.
  node a.ts list
The guide says that you see:
  1: Buy milk
Maket saw:
  1 Buy milk
  2 Call Ana
Attempt 1 failed:
  Step 1, node a.ts: x
Attempt 2 failed:
  Step 3
To try again, run:
  maket retry --item guide
A new agent writes the guide.
Complete without a checked guide:
  maket retry --complete-without-guide
The product goes to the main branch.`));
});

test("a spending limit that is reached shows what was used, and complete commands", () => {
  const text = textOf({ ...example("notes-complete.json"), raise: { usedUsd: 15.8, limitUsd: 16, proposedUsd: 32 } });
  assert.match(text, /Action required \(1\)\n\nThe spending limit is reached\nThe request has used about 15\.80 of 16\.00 dollars\. The agents wait until you raise the limit\.\n/);
  assert.match(text, /\n {2}maket limit 32\n {2}maket limit none\n/);
});

test("the cost stands below the progress, with the limit when there is one", () => {
  const complete = example("notes-complete.json");
  const withCost = (cost: { usd: number; limitUsd: number | null; isPlan: boolean }): string => textOf({ ...complete, request: { ...complete.request!, cost } });
  assert.match(withCost({ usd: 3.2, limitUsd: 20, isPlan: false }), /\n {2}Cost: about 3\.20 of 20\.00 dollars\n/);
  assert.match(withCost({ usd: 3.2, limitUsd: null, isPlan: false }), /\n {2}Cost: about 3\.20 dollars\n/);
});

test("a wait, the time and the end of the sign-in are shown, each on its own line", () => {
  const complete = example("notes-complete.json");
  const wait = { text: "Maket waits, because the usage limit of your plan is reached. It continues by itself.", until: null };
  const text = textOf({ ...complete, signIn: { endsAt: "2027-01-02T12:00:00.000Z", isSoon: true }, request: { ...complete.request!, wait, time: { workedMs: 3_600_000, stoodStillMs: 60_000 } } });
  assert.match(text, /\nThe sign-in of the agent ends on 2 January 2027\. Sign in again/);
  assert.match(text, /\n {2}Maket waits, because the usage limit of your plan is reached\. It continues by itself\.\n/);
  assert.match(text, /\n {2}Time: worked for 1 hour, stood still for 1 minute\n/);
});

test("the note about the simulated agent stands with the command that sends a text", () => {
  const waiting = example("notes-waiting.json");
  const note = "This is the simulated agent. Your text is stored, but it does not change the next proposal.";
  const lines = textOf({ ...waiting, decision: { ...waiting.decision!, note } }).split("\n");
  assert.match(lines[lines.indexOf(`  ${note}`) - 1]!, /^ {2}Request changes\./);
  assert.ok(!textOf({ ...waiting, decision: { ...waiting.decision!, note: null } }).includes(note));
});

test("a failed task shows why each attempt failed, the tasks that wait for it and the way out", () => {
  const text = textOf({ ...example("notes-complete.json"), failed: [{ id: "a", title: "Save notes", attempts: [{ attempt: 1, reasons: ["No report"] }, { attempt: 2, reasons: ["A test fails:\n[notes.add/1]"] }], waiting: ["List notes", "Check notes"] }] });
  assert.match(text, /Failed tasks \(1\)\n- Save notes\n {4}Attempt 1 failed:\n {6}No report\n {4}Attempt 2 failed:\n {6}A test fails:\n {6}\[notes\.add\/1\]\n {4}These tasks wait for it: List notes, Check notes\n/);
  assert.match(text, /the only way out is to delete the run data:\n {2}node \S+ delete-run-data /);
});

test("a request that has stopped shows the problems and the command for a new request", () => {
  const steps = waiting.request!.steps.map((s, i) => ({ ...s, state: i === 0 ? "stopped" as const : "next" as const }));
  const text = textOf({ ...waiting, decision: null, request: { ...waiting.request!, steps, problems: ["system.md: The page is missing"] } });
  assert.match(text, /Proposal \(stopped\)/);
  assert.match(text, /Problems of the last attempt:\n {4}system\.md: The page is missing/);
  assert.match(text, /To send a new request, run:\n {2}node /);
});

test("status prints the changed pages, each with its address", () => {
  const page = { kind: "Feature" as const, title: "Add a note", to: "#/feature/notes.add", mark: "Changed" as const, counts: "2 new behaviours", diagram: null, groups: [], notes: ["Not clear: An agent read only the changed pages, and could not answer: Who?"] };
  const pages = [page, { ...page, kind: "Contract" as const, title: "Old API", to: null, mark: "Removed" as const, counts: "3 examples", notes: [] }];
  const unclear = ["Not clear in decisions/0001.md: An agent read only the changed pages, and did not understand this sentence: \"X\" Why"];
  const text = textOf({ ...waiting, decision: { ...waiting.decision!, pages, unclear } });
  assert.ok(text.includes(`
What this proposal changes (2):
- Add a note (feature, changed): 2 new behaviours
    http://127.0.0.1:4747/?token=t#/feature/notes.add
    Not clear: An agent read only the changed pages, and could not answer: Who?
- Old API (contract, removed): 3 examples
${unclear[0]}

To decide,`), text);
  assert.match(text, /Do you approve this proposal\?/);
  assert.doesNotMatch(textOf({ ...waiting, decision: { ...waiting.decision!, pages: [], unclear: [], glossary: null } }), /What this proposal changes|Glossary/);
});

test("status prints the address of the conversation about the request", () => {
  assert.ok(textOf(waiting).includes("  To read the conversation about the request, open:\n    http://127.0.0.1:4747/?token=t#/conversation\n"), textOf(waiting));
  assert.doesNotMatch(textOf({ ...waiting, request: null, decision: null }), /conversation/);
});

test("status prints the decisions with their text, and the glossary", () => {
  const line = (text: string, look: "plain" | "code" = "plain") => ({ text, look, to: null });
  const decisions = [{ title: "One file", mark: "New" as const, origin: "Where it comes from: your request.", subject: null, text: [
    { kind: "paragraph" as const, text: [line("It uses "), line("fs", "code"), line(".")] },
    { kind: "list" as const, isNumbered: true, items: [[line("Open")], [line("Write")]] },
    { kind: "table" as const, head: [[line("A")], [line("B")]], rows: [[[line("1")], [line("2")]]] },
  ] }];
  const glossary = { words: [{ word: "Note", means: "Better.", mark: "Changed" as const, before: "A text." }], preferred: [{ write: "note", insteadOf: ["memo", "text"], mark: "New" as const, before: null }] };
  const text = textOf({ ...waiting, decision: { ...waiting.decision!, glossary, approval: { ...waiting.decision!.approval!, decisions } } });
  assert.ok(text.includes(`
  Decisions in this proposal:
    The agent asks only about choices that are costly to undo, and makes the other decisions itself. Request changes if you disagree with one.
    - One file (new)
        Where it comes from: your request.

        It uses \`fs\`.

        1. Open
        2. Write

        A | B
        1 | 2
`), text);
  assert.ok(text.includes(`
Glossary:
- Note (changed): Better.
    Before: A text.
- Write “note”, and not “memo” or “text” (new)
`), text);
});

test("status prints what agents decided themselves", () => {
  const plain = (text: string) => [{ kind: "paragraph" as const, text: [{ text, look: "plain" as const, to: null }] }];
  const subject = { about: "task:a:1:0", says: "should-have-told" as const, text: "Decision: Ids are numbers", isOn: false };
  const text = textOf({ ...example("notes-complete.json"), decidedAlone: [{ title: "Ids are numbers", why: plain("The examples use them."), who: "Decided by the agent of “Save notes”", subject }] });
  assert.ok(text.includes(`
What agents decided themselves (1)
- Ids are numbers
    The examples use them.
    Decided by the agent of “Save notes”
`), text);
  assert.doesNotMatch(textOf(waiting), /decided themselves/);
});

test("status says where the guide is, and if it was checked", () => {
  const withGuide = (state: "Checked" | "Not checked"): string => textOf({ ...waiting, guide: { title: "Operate Notes", state, file: "maket/description/guide/guide.md" } });
  assert.ok(withGuide("Checked").includes("\n\nGuide: Operate Notes (checked)\n  To read it, open maket/description/guide/guide.md in your project, or this address:\n    http://127.0.0.1:4747/?token=t#/guide"), withGuide("Checked"));
  assert.match(withGuide("Not checked"), /^Guide: Operate Notes \(not checked\)$/m);
  assert.doesNotMatch(textOf({ ...waiting, guide: null }), /^Guide/m);
});

test("status prints what the proposal does with each entry of the source document", () => {
  const entry = (number: number, text: string, status: CoverageRow["status"], o: Partial<CoverageRow>): CoverageRow => ({ number, text, under: [], status, where: [], why: null, ...o });
  const coverage = {
    included: [entry(1, "Add notes.", "Planned", { where: [{ title: "Add a note, behaviour 1", to: "#/feature/notes.add" }, { title: "Overview, rule 1", to: "#/overview" }] })],
    later: [entry(2, "Share notes.", "Later", { why: "It needs accounts." })], dropped: [], notRequired: [entry(3, "We used paper.", "Not a requirement", { why: "It asks for nothing." })],
  };
  const withSource = { ...waiting, request: { ...waiting.request!, source: "needs.md" }, decision: { ...waiting.decision!, approval: { ...waiting.decision!.approval!, coverage } } };
  const text = textOf(withSource);
  assert.ok(text.includes(`
Your source document: 1 of 3 entries is in this proposal
Read the other 2 before you approve. If one is in the wrong group, request changes.
  Later (1):
  - 2. Share notes.
      It needs accounts.
  Not a requirement (1):
  - 3. We used paper.
      It asks for nothing.
  In this proposal (1):
  - 1. Add notes.
      Add a note, behaviour 1; Overview, rule 1
`), text);
  assert.ok(text.includes("  To see what became of your source document, open:\n    http://127.0.0.1:4747/?token=t#/coverage\n"), text);
  assert.doesNotMatch(textOf(waiting), /source document/);
});

test("status prints the questions of the owner with their answers, and a complete command to ask the next one", () => {
  const plain = (text: string) => [{ text, look: "plain" as const, to: null }];
  const asked = [
    { number: 1, text: "Why two parts?\nOne is enough.", state: "answered" as const, answer: [{ kind: "paragraph" as const, text: plain("The request says so.") }, { kind: "paragraph" as const, text: plain("Request changes.") }] },
    { number: 2, text: "Why?", state: "failed" as const, answer: null },
  ];
  const command = "maket ask --request r1 --proposal 1 'Write here what you want to know.'";
  const text = textOf({ ...waiting, decision: { ...waiting.decision!, asked } });
  assert.ok(text.includes(`
Your questions about this proposal (2):
- Why two parts?
  One is enough.
    The request says so.

    Request changes.
- Why?
    No agent could answer this. You can ask again.

To decide,`), text);
  assert.ok(text.includes(`  Ask a question. An agent answers, and the proposal stays the same.\n    ${command}`), text);
  assert.doesNotMatch(textOf(waiting), /Your questions/);
  assert.ok(textOf(waiting).includes(command));

  const open = textOf({ ...waiting, decision: { ...waiting.decision!, asked: [{ number: 1, text: "Why?", state: "open", answer: null }] } });
  assert.ok(open.includes("- Why?\n    An agent writes the answer. You can already decide, or wait for it."), open);
  assert.ok(!open.includes("maket ask") && open.includes("  You can ask the next question when this one is answered."), open);
});

test("problems in the description and parts without an import check are shown", () => {
  const text = textOf({ ...example("notes-complete.json"), problems: ["system.md: The title is missing", "a.md: b"], notChecked: ["Notes service"] });
  assert.match(text, /The description has problems:\n {2}system\.md: The title is missing\n {2}a\.md: b\n/);
  assert.match(text, /\nImports not checked: Notes service\.\n/);
});

test("what the agents do now stands in the request, each with its last report", () => {
  const began = "2026-12-27T10:00:00.000Z";
  const now = new Date("2026-12-27T10:07:00.000Z");
  const row = { id: "build:a:2", title: "Builds “Add notes”", detail: "Attempt 2 of 3", isAgent: true, since: began, reports: [{ at: "2026-12-27T10:06:48.000Z", text: "Runs npm test" }], reasons: ["cli: The test failed\nTwice"] };
  const d = example("notes-complete.json");
  const request = { ...d.request!, tasks: { complete: 0, all: 3, current: [{ title: "Add notes", attempt: 2, attempts: 3, reasons: [] }] } };
  const textWith = (...rows: Dashboard["agents"]["rows"]): string => dashboardText({ ...d, request, agents: { rows, limitMinutes: 45 } }, command, address, now);
  const text = textWith(row, { ...row, id: "review:b:1:1", title: "Reviews “List notes”", detail: "Review 1 of 2", since: began, reports: [], reasons: [] },
    { ...row, id: "verify:c:1", title: "Maket checks “Save notes”", detail: null, isAgent: false, since: "2026-12-27T10:06:30.000Z", reports: [], reasons: [] });
  assert.ok(text.includes(`  0 of 3 tasks complete
  What the agents do now (3):
  - Builds “Add notes”: Attempt 2 of 3, working for 7 minutes
    Runs npm test (12 seconds ago)
    Why the last attempt failed:
      cli: The test failed
      Twice
  - Reviews “List notes”: Review 1 of 2, working for 7 minutes
    No report for 7 minutes. Maket stops an agent after 45 minutes.
  - Maket checks “Save notes”: Working for less than a minute
`), text);
  // Without work that runs, for example during a wait, the tasks that have begun stand there.
  assert.ok(textWith().includes("  0 of 3 tasks complete\n  - Add notes, attempt 2 of 3\n"));
});
