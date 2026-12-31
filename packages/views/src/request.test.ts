import assert from "node:assert/strict";
import { test } from "node:test";
import type { Cause, Readiness, Snapshot } from "@maket/contracts";
import { answered, approval, decided, guideOf, inPhase, log, ownerQuestion, proposalOf, question, refusedEnd, retry, snapshot, spending, task, waitsFor } from "./fixture.ts";
import { requestView } from "./request.ts";

const view = (s: Snapshot, o: Partial<Parameters<typeof requestView>[1]> = {}) => requestView(s, { now: "2026-12-27T10:00:00.000Z", events: [], readiness: null, ...o })!;
/** The states of the five steps, each with its first letter: done, current, next, stopped, failed, or - for "not needed". */
const steps = (s: Snapshot): string => view(s).steps.map((x) => (x.state === "not needed" ? "-" : x.state[0]!)).join("");
const approved = [decided({ verdict: "approved" })];
const saved = { proposal: proposalOf() };
const merged = [task("a", [], "merged")];

const rows: [string, Snapshot, RegExp | string, RegExp | string, string][] = [   // what, snapshot, now, action, steps
  ["the first proposal is written", inPhase("shaping"), "The agent writes proposal 1.", "No action is required. Maket asks for your decision when the proposal is ready.", "cnnnn"],
  ["a later proposal is written", inPhase("shaping", { round: 2, ...saved, decisions: [decided({ answers: [answered("In a file", false)] })] }),
    "The agent writes proposal 2.", "No action is required. Maket asks for your decision when the proposal is ready. Reason for the new proposal: you answered “In a file”.", "cnnnn"],
  ["another agent reads the proposal", inPhase("shaping", { proposal: proposalOf({ step: "reading" }) }), "Another agent checks if proposal 1 is clear.", "No action is required. Maket asks for your decision when the proposal is ready.", "cnnnn"],
  ["what was not clear is rewritten", inPhase("shaping", { proposal: proposalOf({ step: "rewriting" }) }), "The agent rewrites what was not clear in proposal 1.", "No action is required. Maket asks for your decision when the proposal is ready.", "cnnnn"],
  ["a later proposal is read", inPhase("shaping", { round: 2, proposal: proposalOf({ number: 2, step: "reading" }), decisions: [decided({ answers: [answered("In a file", false)] })] }),
    "Another agent checks if proposal 2 is clear.", "No action is required. Maket asks for your decision when the proposal is ready. Reason for the new proposal: you answered “In a file”.", "cnnnn"],
  ["a proposal waits", waitsFor([question, approval]), "Maket waits for your decision.", "Action is required. Nothing is built before you decide.", "dcnnn"],
  ["an agent answers a question about the proposal", waitsFor([question, approval], [], { ownerQuestions: [ownerQuestion({ state: "open", answer: null })] }),
    "Maket waits for your decision.", "Action is required. An agent answers your question, and proposal 1 stays the same.", "dcnnn"],
  ["the approved proposal is saved", inPhase("waiting-for-owner", { proposal: proposalOf({ items: ["approval:structure"] }), items: [{ ...approval, answer: "approve" }], decisions: approved }),
    "Maket saves the proposal in the description.", "No action is required.", "ddcnn"],
  ["a proposal is saved that needed no decision", inPhase("shaping", saved), "Maket saves the proposal in the description.", "No action is required.", "d-cnn"],
  ["the end was refused", refusedEnd("README.md: It has changes"), "Maket waits, because it could not finish the request.", "Action is required.", "d-ddc"],
  ["planning", inPhase("planning", { decisions: approved }), "The agent divides the proposal into tasks.", "No action is required.", "ddcnn"],
  ["building", inPhase("building", { decisions: approved, tasks: [task("a", [], "building"), task("b", [], "building")] }), "Agents build the tasks. Maket runs the tests, and merges a task when all tests pass.", "No action is required.", "dddcn"],
  ["a task failed, and another one is in work", inPhase("building", { decisions: approved, tasks: [task("a", [], "building"), task("b", [], "set-aside")] }),
    "A task failed. Agents continue with the tasks that do not need it.", 'See "Failed tasks".', "dddfn"],
  ["the build stands still", inPhase("building", { decisions: approved, tasks: [task("a", [], "waiting"), task("b", [], "set-aside")] }), "The build stands still, because a task failed.", 'See "Failed tasks".', "dddfn"],
  ["an agent is missing something, and nothing else is in work", inPhase("building", { decisions: approved, tasks: [task("a", [], "blocked"), task("b", [], "set-aside")], items: [retry("missing:a", "x")] }),
    "Maket waits, because an agent is missing something.", "Action is required.", "dddfn"],
  ["an agent is missing something, and another task is in work", inPhase("building", { decisions: approved, tasks: [task("a", [], "blocked"), task("b", [], "building")], items: [retry("missing:a", "x")] }),
    "Agents build the tasks. Maket runs the tests, and merges a task when all tests pass.", "Action is required.", "dddcn"],
  ["a review failed too often, and nothing else is in work", inPhase("building", { decisions: approved, tasks: [task("a", [], "reviewing")], items: [retry("review:a:1", "x")] }),
    "Maket waits, because a review could not be completed.", "Action is required.", "dddcn"],
  ["the agent can't be started", inPhase("planning", { decisions: approved, items: [retry("harness", "x")] }), "Maket waits, because the agent can't be started.", "Action is required.", "ddcnn"],
  ["the agent can't be started during the build", inPhase("building", { decisions: approved, tasks: [task("a", [], "building")], items: [retry("harness", "x")] }), "Maket waits, because the agent can't be started.", "Action is required.", "dddcn"],
  ["the spending limit is reached", inPhase("building", { decisions: approved, tasks: [task("a", [], "building")], items: [spending()], cost: { usd: 16, limitUsd: 16 } }), "Maket waits, because the spending limit of the request is reached.", "Action is required.", "dddcn"],
  ["closing", inPhase("closing", { decisions: approved, tasks: merged }), "Maket runs the tests across all parts, and updates the main branch.", "No action is required.", "ddddc"],
  ["an agent writes the guide", inPhase("closing", { decisions: approved, tasks: merged, guide: guideOf({ last: null, attempt: null }) }), "An agent writes the guide for operating the product.", "No action is required.", "ddddc"],
  ["an agent writes the guide again", inPhase("closing", { decisions: approved, tasks: merged, guide: guideOf({ reasons: ["x"] }) }), "An agent writes the guide for operating the product.", "No action is required.", "ddddc"],
  ["the guide is checked", inPhase("closing", { decisions: approved, tasks: merged, guide: guideOf() }), "Maket runs the steps of the guide on a clean copy of the project.", "No action is required.", "ddddc"],
  ["the guide does not work", inPhase("closing", { decisions: approved, tasks: merged, guide: guideOf({ reasons: ["x"] }), items: [retry("guide", "x")] }), "Maket waits, because the guide does not work.", "Action is required. All tasks are built and tested.", "ddddc"],
  ["the guide is saved", inPhase("closing", { decisions: approved, tasks: merged, guide: guideOf({ isDone: true }) }), "Maket runs the tests across all parts, and updates the main branch.", "No action is required.", "ddddc"],
  ["complete", inPhase("closed", { decisions: approved, tasks: merged }), "Complete. All tasks are built and tested, and the result is in the main branch.", "No action is required.", "ddddd"],
  ["complete without a decision and without tasks", inPhase("closed"), "Complete. The proposal added no new behaviour, so nothing was built.", "No action is required.", "d---d"],
  ["no valid proposal", inPhase("stopped", { stopped: { step: "proposal", problems: ["a: b"] } }), "Stopped. The agent could not write a valid proposal in 3 attempts.", "To try again, send a new request.", "snnnn"],
  ["no valid plan", inPhase("stopped", { decisions: approved, stopped: { step: "plan", problems: [] } }), "Stopped. The agent could not write a valid plan in 3 attempts.", "To try again, send a new request.", "ddsnn"],
  ["the description was not saved", inPhase("stopped", { stopped: { step: "description", problems: [] } }), "Stopped. Maket could not save the description in 3 attempts.", "To try again, send a new request.", "d-snn"],
  ["stopped in a log of milestone 1", inPhase("stopped"), "Stopped after 3 failed attempts.", "To try again, send a new request.", "snnnn"],
  ["stopped while planning, in a log of milestone 1", inPhase("stopped", { decisions: approved, tokens: [{ role: "plan", task: null, tokens: 1 }] }), "Stopped after 3 failed attempts.", "To try again, send a new request.", "ddsnn"],
];

test("each moment of a request says who acts, whether the owner must act, and which step it is", () => {
  for (const [what, s, now, action, expected] of rows) {
    assert.deepEqual([view(s).now, view(s).action, steps(s)], [now, action, expected], what);
  }
});

test("the cost is there only when a session reported one", () => {
  assert.equal(view(inPhase("building", { cost: { usd: 0, limitUsd: 20 } })).cost, null);
  assert.deepEqual(view(inPhase("building", { cost: { usd: 3.2, limitUsd: null } })).cost, { usd: 3.2, limitUsd: null, isPlan: false });
});

test("the cost says when a plan covers it", () => {
  const s = inPhase("building", { cost: { usd: 3.2, limitUsd: null } });
  const isPlan = (readiness: Readiness): boolean | undefined => view(s, { readiness }).cost?.isPlan;
  assert.deepEqual([isPlan({ ready: true, isPlan: true }), isPlan({ ready: true }), isPlan({ ready: false, reason: "x", until: null })], [true, false, false]);
});

const waits = (cause: Cause, o: Partial<Snapshot> = {}): Snapshot =>
  inPhase("building", { tasks: [task("a", [], "building")], wait: { cause, reason: "Nobody is signed in.", until: null }, isWorking: false, ...o });

const texts: [Cause, string, string][] = [   // cause, text, action
  ["limit", "Maket waits, because the usage limit of your plan is reached. It continues by itself.", "No action is required."],
  ["network", "Maket waits, because the service of the agent can't be reached. It continues by itself.", "No action is required."],
  ["battery", "Maket waits, because the battery is low. It continues when the Mac has power.", "No action is required."],
  ["harness", "Maket waits, because the agent can't be started. Reason: Nobody is signed in.", "Action is required."],
];
for (const [cause, text, action] of texts) {
  test(`a wait with the cause ${cause} is explained`, () => {
    const { wait, now, action: asks } = view(waits(cause));
    assert.deepEqual([wait, now, asks], [{ text, until: null }, "No agent works now.", action]);
  });
}

test("a wait says until when, and tasks that still work are shown too", () => {
  const until = "2026-12-27T12:00:00.000Z";
  const { wait, now } = view(waits("limit", { isWorking: true, wait: { cause: "limit", reason: "x", until } }));
  assert.deepEqual([wait?.until, now], [until, "Agents build the tasks. Maket runs the tests, and merges a task when all tests pass."]);
  assert.equal(view(inPhase("building")).wait, null);
});

test("the time of the request counts full minutes, so that the page changes only when a person can see it", () => {
  const events = log([0, null, { kind: "change-requested", change: "c1", text: "x", by: "owner" }]);
  assert.deepEqual(view(inPhase("shaping"), { events, now: "2026-12-24T10:02:59.000Z" }).time, { workedMs: 120_000, stoodStillMs: 0 });
  assert.equal(view(inPhase("shaping")).time, null);
});

test("no request gives nothing", () => assert.equal(view(snapshot({ change: null })), null));

test("the title is the first line of the request, and the text is complete", () => {
  assert.deepEqual([view(inPhase("shaping")).id, view(inPhase("shaping")).title, view(inPhase("shaping")).text], ["c1", "Save notes", "Save notes\n\nMore words"]);
  assert.equal(view(snapshot({ change: { id: "c1", text: "\n\n  First\r\nSecond", phase: "shaping" } })).title, "First");
});

test("the progress names the tasks in work, their attempt and why the last attempt failed", () => {
  const tasks = [task("a", [], "merged"), { ...task("b", [], "verifying"), title: "Build b", attempts: 2, notes: ["b: The test failed"] }, task("c", [], "waiting"), task("d", [], "set-aside"), task("e", [], "blocked")];
  assert.deepEqual(view(inPhase("building", { tasks })).tasks, { complete: 1, all: 5, current: [{ title: "Build b", attempt: 2, attempts: 3, reasons: ["b: The test failed"] }] });
  assert.equal(view(inPhase("planning")).tasks, null);
});

test("what was decided stays visible, in words", () => {
  const decisions = [decided({ answers: [answered("In a file", false)] }), decided({ proposal: 2, verdict: "changes-requested", text: "Use one part." }), decided({ proposal: 3, verdict: "approved" })];
  assert.deepEqual(view(inPhase("planning", { decisions })).decided, [
    { proposal: 1, answers: [{ question: "Where should notes be stored?", choice: "In a file" }], verdict: null, text: null },
    { proposal: 2, answers: [], verdict: "Changes requested", text: "Use one part." },
    { proposal: 3, answers: [], verdict: "Approved", text: null },
  ]);
});

test("a request that has stopped holds the problems of the last attempt", () => {
  assert.deepEqual(view(inPhase("stopped", { stopped: { step: "plan", problems: ["a: b"] } })).problems, ["a: b"]);
  assert.deepEqual(view(inPhase("stopped")).problems, []);
});

test("a complete request says where the copy is, or why there is none", () => {
  const s = inPhase("closed", { tasks: merged });
  const now = (copy: { folder: string } | { problem: string }): string =>
    view(s, { events: log([0, null, { kind: "change-requested", change: "c1", text: "Save notes", by: "owner" }], [1, 1, { kind: "change-closed", effect: "close:1", commit: "abc", copy }]) }).now;
  const complete = "Complete. All tasks are built and tested, and the result is in the main branch.";
  assert.equal(now({ folder: "/shared/notes" }), `${complete} A copy is in /shared/notes.`);
  assert.equal(now({ problem: "The shared folder /shared does not exist." }), `${complete} It was not copied to the shared folder. The shared folder /shared does not exist.`);
});
