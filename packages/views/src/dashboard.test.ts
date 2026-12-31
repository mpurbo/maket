import assert from "node:assert/strict";
import { test } from "node:test";
import { DashboardSchema, PhaseSchema } from "@maket/contracts";
import type { Description, Snapshot } from "@maket/contracts";
import { approval, buildTask, example, inPhase, inputOf, notes, proposalOf, question, refusedEnd, retry, snapshot, spending, standIn, task, waitsFor } from "./fixture.ts";
import { dashboard } from "./index.ts";

const view = (s: Snapshot, o: Partial<Parameters<typeof dashboard>[0]> = {}) =>
  dashboard(inputOf({ snapshot: s, ...o }));

test("the dashboard passes its schema in each phase", () => {
  for (const s of [snapshot({ change: null }), waitsFor([question, approval]), refusedEnd("a: b"), ...PhaseSchema.options.map((phase) => inPhase(phase))]) {
    assert.deepEqual(DashboardSchema.parse(view(s)), view(s));
  }
  assert.deepEqual([view(snapshot()).title, view(snapshot()).purpose], ["Notes", "Save short notes."]);
});

test("the commands are complete, and work with a space in the path", () => {
  assert.deepEqual(view(snapshot()).commands, {
    request: "node /opt/maket/main.ts request '/tmp/my notes' request.md", deleteRunData: "node /opt/maket/main.ts delete-run-data '/tmp/my notes'",
  });
});

test("the line about the simulated agent is there only with a simulated agent", () => {
  assert.equal(view(snapshot()).simulated, "Simulated agent. A script returns prepared results. It does not react to your comments.");
  assert.equal(view(snapshot(), { isSimulated: false }).simulated, null);
});

test("the note about the simulated agent is shown only with it", () => {
  const s = waitsFor([approval]);
  assert.equal(view(s).decision?.note, "This is the simulated agent. Your text is stored, but it does not change the next proposal.");
  assert.equal(view(s, { isSimulated: false }).decision?.note, null);
});

test("a sign-in that ends in 6 days is shown as soon, one in 8 days is not", () => {
  const signIn = (signInEndsAt: string) => view(snapshot(), { readiness: { ready: true, signInEndsAt } }).signIn;
  for (const [endsAt, isSoon] of [["2027-01-02T10:00:00.000Z", true], ["2027-01-03T10:00:00.000Z", true], ["2027-01-04T10:00:00.000Z", false]] as const) {
    assert.deepEqual(signIn(endsAt), { endsAt, isSoon });
  }
  assert.equal(view(snapshot()).signIn, null);
  assert.equal(view(snapshot(), { readiness: { ready: true } }).signIn, null);
  assert.equal(view(snapshot(), { readiness: { ready: false, reason: "x", until: null } }).signIn, null);
});

test("the notice is shown until the first request", () => {
  assert.equal(view(snapshot({ change: null }), { notice: "Another project" }).notice, "Another project");
  assert.equal(view(snapshot(), { notice: "Another project" }).notice, null);
});

test("a failed task names why each attempt failed and the tasks that wait for it, also indirectly", () => {
  const needs = (id: string, ...ids: string[]) => ({ ...task(id, [], "waiting"), title: `Build ${id}`, needs: ids });
  const s = inPhase("building", { tasks: [{ ...task("a", [], "set-aside"), title: "Build a", attempts: 3, earlierNotes: [["cli: No report"], ["a: No check"]], notes: ["a: The test failed"] }, needs("b", "a"), needs("c", "b", "a"), needs("d")] });
  assert.deepEqual(view(s).failed, [{ id: "a", title: "Build a", attempts: [{ attempt: 1, reasons: ["cli: No report"] }, { attempt: 2, reasons: ["a: No check"] }, { attempt: 3, reasons: ["a: The test failed"] }], waiting: ["Build b", "Build c"] }]);
});

const subjectOf = (item: string, text: string) => ({ about: `retry:${item}`, says: "not-needed", text, isOn: false });

test("a refused end can be tried again, and says what the way out is", () => {
  const main = view(refusedEnd("README.md: It has changes", "main: It has commits"));
  assert.deepEqual([main.decision, main.retries], [null, [{
    item: "close:1", title: "The request could not be finished", text: "The main branch could not be updated.", reasons: ["README.md: It has changes", "main: It has commits"],
    effect: "Maket then runs the tests across all parts again. When they pass, it updates the main branch.", wayOut: null, subject: subjectOf("close:1", "The request could not be finished"),
  }]]);
  const tests = view(refusedEnd("end to end: These tests fail: adds\nThe command was: node --test")).retries[0]!;
  assert.deepEqual([tests.text, tests.reasons], ["The tests across all parts failed.", ["end to end: These tests fail: adds", "The command was: node --test"]]);
  assert.equal(tests.wayOut, "If they fail each time, the only way out in this version is to delete the run data.");
  assert.deepEqual(view(snapshot()).retries, []);
});

test("what waits to be tried again is shown in the order in which it was queued, without what was answered", () => {
  const items = [retry("review:a:2", 'Review 2 of the task "Build a" failed 3 times.\n- It crashed'), retry("missing:c", "Old", "try again"), retry("missing:b", 'The task "Build b" can\'t continue.\n- The program ffmpeg: It converts sound')];
  assert.deepEqual(view(inPhase("building", { items })).retries, [
    { item: "review:a:2", title: "A review could not be completed", text: 'Review 2 of the task "Build a" failed 3 times.', reasons: ["It crashed"], effect: "A new agent then reviews the task. This does not count as an attempt of the task.", wayOut: null, subject: subjectOf("review:a:2", "A review could not be completed") },
    { item: "missing:b", title: "The agent is missing something", text: 'The task "Build b" can\'t continue. Install or allow it in the account where Maket runs, and then try again. README.md says how. Until then, the task waits.', reasons: ["The program ffmpeg: It converts sound"], effect: "The agent then continues where it stopped. This does not count as an attempt of the task.", wayOut: null, subject: subjectOf("missing:b", "The agent is missing something") },
  ]);
});

test("an agent that can't be started can be tried again", () => {
  const [harness] = view(inPhase("planning", { items: [retry("harness", "The agent can't be started. Reason: Nobody is signed in")] })).retries;
  assert.deepEqual(harness, {
    item: "harness", title: "The agent can't be started", text: "The agent can't be started. Reason: Nobody is signed in", reasons: [],
    effect: "Maket then starts the agent again. This does not count as an attempt of a task.", wayOut: null, subject: subjectOf("harness", "The agent can't be started"),
  });
});

test("a spending limit that is reached can be raised, and the proposed one is twice as high", () => {
  const cost = { usd: 15.8, limitUsd: 16 };
  assert.deepEqual(view(inPhase("building", { items: [spending()], cost })).raise, { usedUsd: 15.8, limitUsd: 16, proposedUsd: 32 });
  assert.equal(view(inPhase("building", { items: [spending("40")], cost })).raise, null);
  assert.equal(view(inPhase("building", { cost })).raise, null);
  assert.deepEqual(view(inPhase("building", { items: [spending()], cost })).retries, []);
});

test("the proposed limit is always above what was used", () => {
  const p = view(inPhase("building", { items: [spending()], cost: { usd: 40.3, limitUsd: 16 } })).raise;
  assert.equal(p?.proposedUsd, 81);
});

test("a temporary solution names its parts, and an old one says what it is used for", () => {
  const { title: _title, effect: _effect, ...old } = standIn;
  assert.deepEqual(view(snapshot({ standIns: [{ ...standIn, behaviours: ["notes.add/1", "notes.add/4", "gone/1"] }, { ...old, id: "old" }] })).temporary, [
    { id: "memory-store", title: "Notes are stored in memory", effect: "Notes are lost when the service stops.", parts: ["The service"], todo: "Write the file" },
    { id: "old", title: "Used instead of a file store", effect: null, parts: ["The service"], todo: "Write the file" },
  ]);
});

test("HTML in a text stays unchanged", () => {
  const title = "<b>Notes</b> & more";
  const shown: Description = { ...notes, system: { ...notes.system, title }, parts: notes.parts.map((p) => ({ ...p, title })) };
  const d = view(waitsFor([{ ...question, text: title }, approval]), { shown });
  assert.deepEqual([d.title, d.structure.boxes[0]!.title, d.decision!.questions[0]!.text], [title, title, title]);
});

test("the features and contracts are listed, without the features that only lead to detail pages", () => {
  const d = view(snapshot({ proven: ["notes.list/1", "notes.list/2"] }), { main: example, shown: example, required: ["notes.add/1"] });
  const [cli, service] = [{ title: "Command line tool", to: "#/part/cli" }, { title: "Notes service", to: "#/part/service" }];
  assert.deepEqual(d.features, [
    { title: "Add a note", to: "#/feature/notes.add", parts: [cli, service], status: "Planned" }, { title: "List all notes", to: "#/feature/notes.list", parts: [cli, service], status: "Complete" },
  ]);
  assert.deepEqual(d.contracts, [{ title: "Notes API", to: "#/contract/notes-api", provider: service, users: [cli] }]);
  const withSteps = { ...example, features: example.features.map((f) => (f.id === "notes" ? { ...f, steps: buildTask } : f)) };
  assert.deepEqual(view(snapshot(), { shown: withSteps }).features.map((f) => f.title), ["Notes", "Add a note", "List all notes"]);
});

test("the features say of which proposal they are, while it is not ready or will be replaced", () => {
  const versionIn = (o: Parameters<typeof inPhase>[1]) => view(inPhase("shaping", o)).version;
  assert.equal(versionIn({ proposal: proposalOf({ step: "reading" }) }), "The features and contracts are those of proposal 1, which is not ready yet.");
  assert.equal(versionIn({ round: 2, proposal: proposalOf() }), "The features and contracts are those of proposal 1, which will be replaced.");
  assert.deepEqual([versionIn({ proposal: proposalOf() }), versionIn({}), view(waitsFor([approval])).version], [null, null, null]);
});

test("a description that can't be read gives problems, and not a purpose with problems in it", () => {
  const d = view(snapshot(), { problems: ["system.md: The title is missing"] });
  assert.deepEqual([d.problems, d.purpose], [["system.md: The title is missing"], "Save short notes."]);
  assert.deepEqual(view(snapshot()).problems, []);
});

test("parts whose imports are not checked are named", () => {
  assert.deepEqual(view(snapshot({ notChecked: ["service", "gone"] })).notChecked, ["The service"]);
  assert.deepEqual([view(snapshot({ notChecked: [] })).notChecked, view(snapshot()).notChecked], [[], []]);
});
