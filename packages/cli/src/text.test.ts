import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { commandLine, DashboardSchema } from "@maket/contracts";
import type { Dashboard } from "@maket/contracts";
import { dashboardText } from "./text.ts";

const example = (name: string): Dashboard =>
  DashboardSchema.parse(JSON.parse(readFileSync(join(import.meta.dirname, "../../../maket/description/contracts/local-api/examples", name), "utf8")));
const command = (...words: string[]): string => commandLine("maket", ...words);
const address = (to: string): string => `http://127.0.0.1:4747/?token=t${to}`;
const textOf = (d: Dashboard): string => dashboardText(d, command, address);
const decides = (text: string): string[] => text.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("maket decide"));

const recorded = example("notes-waiting.json");
const waiting = { ...recorded, decision: { ...recorded.decision!, request: "r1" } };
const [question] = waiting.decision!.questions;
const other = { id: "size", text: "How long may a note be?", again: "Its text changed.", selected: null, choices: [
  { name: "80", effect: null, isRecommended: false }, { name: "200", effect: null, isRecommended: true },
] };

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
  const retry = (item: string, text: string, wayOut: string | null) => ({ item, title: "The agent is missing something", text, reasons: ["The program ffmpeg: It converts sound"], effect: "The agent continues.", wayOut });
  const text = textOf({ ...example("notes-complete.json"), retries: [retry("missing:a", "The task A can't continue.", null), retry("close:1", "The tests failed.", "The only way out:")] });
  assert.match(text, /Action required \(2\)\n\nThe agent is missing something\nThe task A can't continue\.\n {2}The program ffmpeg: It converts sound\nTo try again, run:\n {2}maket retry --item missing:a\nThe agent continues\.\n\n/);
  assert.match(text, /The tests failed\.[^]*maket retry --item close:1\nThe agent continues\.\nThe only way out:\n {2}node \S+ delete-run-data /);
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

test("a failed task shows its reasons, the tasks that wait for it and the way out", () => {
  const text = textOf({ ...example("notes-complete.json"), failed: [{ id: "a", title: "Save notes", reasons: ["A test fails:\n[notes.add/1]"], waiting: ["List notes", "Check notes"] }] });
  assert.match(text, /Failed tasks \(1\)\n- Save notes\n {4}A test fails:\n {4}\[notes\.add\/1\]\n {4}These tasks wait for it: List notes, Check notes\n/);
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
  const pages = [page, { ...page, kind: "Contract" as const, title: "Old API", to: null, mark: "Removed" as const, counts: "Removed page", notes: [] }];
  const unclear = ["Not clear in decisions/0001.md: An agent read only the changed pages, and did not understand this sentence: \"X\" Why"];
  const text = textOf({ ...waiting, decision: { ...waiting.decision!, pages, unclear } });
  assert.ok(text.includes(`
Changed pages (2):
- Add a note (feature): 2 new behaviours
    http://127.0.0.1:4747/?token=t#/feature/notes.add
    Not clear: An agent read only the changed pages, and could not answer: Who?
- Old API (contract): Removed page
${unclear[0]}

To decide,`), text);
  assert.match(text, /Do you approve this proposal\?/);
  assert.doesNotMatch(textOf({ ...waiting, decision: { ...waiting.decision!, pages: [], unclear: [] } }), /Changed pages/);
});

test("problems in the description and parts without an import check are shown", () => {
  const text = textOf({ ...example("notes-complete.json"), problems: ["system.md: The title is missing", "a.md: b"], notChecked: ["Notes service"] });
  assert.match(text, /The description has problems:\n {2}system\.md: The title is missing\n {2}a\.md: b\n/);
  assert.match(text, /\nImports not checked: Notes service\.\n/);
});
