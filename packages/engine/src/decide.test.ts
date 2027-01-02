import assert from "node:assert/strict";
import { test } from "node:test";
import type { Cause, Command, Covered, EventData, NewItem, StandIn, StructuralChange } from "@maket/contracts";
import { apply, decide, pending, snapshot } from "@maket/engine";
import {
  alwaysFail, answer, badly, built, but, checked, decision, effect, ended, extra, failed, guide, happy, interruptOnce, play, playOn, proposal, questionTo, request, requested, start, statesOf, step, tasks, verified,
} from "./run.ts";
import type { Facts, Played } from "./run.ts";

const phase = (p: Played) => snapshot(p.state).change?.phase;
const taskOf = (p: Played, id: string) => snapshot(p.state).tasks.find((t) => t.id === id)!;
const statusOf = (p: Played) => snapshot(p.state).tasks.map((t) => [t.id, t.status]);
const notesOf = (p: Played, id: string): string[] => {
  const e = effect(p.events, id);
  assert.ok(e.kind === "run-session");
  return e.notes;
};
const notifications = (p: Played): string[] => p.events.flatMap((e) => (e.kind === "effect-requested" && e.request.kind === "notify" ? [e.request.text] : []));
const refusals = (p: Played): string[] => p.events.flatMap((e) => (e.kind === "command-refused" ? [e.reason] : []));
const count = (p: Played, kind: EventData["kind"]): number => p.events.filter((e) => e.kind === kind).length;

const question: NewItem = { id: "question:storage", kind: "question", text: "Where should notes be stored?", options: ["In memory", "In a file"], recommendation: "In memory", blocks: true };
const approval: NewItem = { id: "approval:structure", kind: "approval", text: "New part: service", options: ["approve", "change it"], recommendation: null, blocks: true };
const changes: StructuralChange[] = [{ kind: "part-added", id: "service", breaks: false }];
const asks = but({ "check-proposal:1:1": (e) => checked(e, { changes, items: [question, approval] }) });

test("a complete run asks for every effect once, in this order", () => {
  const p = play(happy);
  assert.deepEqual(requested(p.events), [
    "shape:1:1", "check-proposal:1:1", "read:1:1", "commit-proposal:1:1", "plan:1", "check-plan:1",
    "prepare:service-notes:1", "prepare:cli-notes:1", "build:service-notes:1", "build:cli-notes:1",
    "verify:service-notes:1", "verify:cli-notes:1", "merge:service-notes:1", "merge:cli-notes:1",
    "prepare:e2e-notes:1", "build:e2e-notes:1", "verify:e2e-notes:1", "merge:e2e-notes:1", "guide:1", "check-guide:1", "commit-guide:1", "close:1", "notify:closed",
  ]);
  assert.equal(phase(p), "closed");
  assert.deepEqual(pending(p.state), []);
});

test("change-requested, no change is active: the shape session runs", () => {
  const p = step(start, request);
  assert.equal(phase(p), "shaping");
  assert.deepEqual(pending(p.state), [{ id: "shape:1:1", kind: "run-session", role: "shape", task: null, attempt: 1, notes: [] }]);
});

test("change-requested, a change is active: the command is refused and the active change stays", () => {
  const p = step(step(start, request), { ...request, change: "c2" } as EventData);
  assert.deepEqual(refusals(p), ["Another request is active."]);
  assert.equal(snapshot(p.state).change?.id, "c1");
  assert.equal(pending(p.state).length, 1);
});

test("change-requested after a change has closed: a new change starts, and what was proven stays proven", () => {
  const p = step(play(happy), { ...request, change: "c2" } as EventData);
  assert.deepEqual([snapshot(p.state).change?.id, phase(p), snapshot(p.state).tasks], ["c2", "shaping", []]);
  assert.deepEqual(snapshot(p.state).proven, ["notes.add/1@service", "notes.add/3@cli", "notes.add/4"]);
  assert.equal(phase(playOn(p, happy)), "closed");
});

test("the parts whose imports the last merge could not check stay known, also in the next request", () => {
  const checkedBy = (notChecked: (task: string) => string[] | undefined) => play((s, e) => (e.kind === "merge-task"
    ? { kind: "task-merged", effect: e.id, commit: "c1", ...(notChecked(e.task) === undefined ? {} : { notChecked: notChecked(e.task)! }) } : happy(s, e)));
  assert.equal(snapshot(play(happy).state).notChecked, null);
  const p = checkedBy((task) => (task === "e2e-notes" ? ["cli"] : ["service", "cli"]));
  assert.deepEqual([phase(p), snapshot(p.state).notChecked], ["closed", ["cli"]]);
  assert.deepEqual(snapshot(step(p, { ...request, change: "c2" } as EventData).state).notChecked, ["cli"]);
  // A merge that was recorded by an earlier version says nothing.
  assert.deepEqual(snapshot(checkedBy((task) => (task === "e2e-notes" ? undefined : ["service"])).state).notChecked, ["service"]);
});

test("a behaviour that the next change alters is not proven until it is built again", () => {
  const second = step(play(happy), { ...request, change: "c2" } as EventData);
  const p = playOn(second, (s, e) => (e.kind === "commit-proposal" ? { kind: "proposal-committed", effect: e.id, commit: "c9", behaviours: ["notes.add/3"] } : e.kind === "run-session" && e.role === "plan" ? null : happy(s, e)));
  assert.deepEqual(snapshot(p.state).proven, ["notes.add/1@service", "notes.add/4"]);
});

test("the shape session finished: its proposal is checked", () => {
  const p = play(happy);
  assert.deepEqual(effect(p.events, "check-proposal:1:1"), { id: "check-proposal:1:1", kind: "check-proposal", result: proposal });
});

test("[request.propose/1] proposal-checked with problems: shape again with the problems as notes, then stop after 3 attempts", () => {
  const p = play((s, e) => (e.kind === "check-proposal" ? checked(e.id, { problems: [{ where: "system.md", what: "The page is missing" }] }) : happy(s, e)));
  assert.deepEqual(requested(p.events).filter((id) => id.startsWith("shape")), ["shape:1:1", "shape:1:2", "shape:1:3"]);
  assert.deepEqual(notesOf(p, "shape:1:2"), ["system.md: The page is missing"]);
  assert.equal(phase(p), "stopped");
  assert.equal(notifications(p).length, 1);
  assert.match(notifications(p)[0]!, /The page is missing/);
});

test("proposal-checked, no problems, no items: the structural changes are recorded and the proposal is committed", () => {
  const p = play(but({ "check-proposal:1:1": (e) => checked(e, { changes }) }));
  assert.deepEqual(snapshot(p.state).structure.map((s) => s.changes), [changes]);
  assert.deepEqual(effect(p.events, "commit-proposal:1:1"), { id: "commit-proposal:1:1", kind: "commit-proposal", result: proposal });
  assert.equal(count(play(happy), "structure-changed"), 0);
});

test("[request.decide/1] proposal-checked, no problems, with items: the run waits for the owner and says so once", () => {
  const p = play(asks);
  assert.equal(phase(p), "waiting-for-owner");
  assert.deepEqual(snapshot(p.state).items, [question, approval].map((i) => ({ ...i, answer: null, answeredBy: null })));
  assert.equal(notifications(p).length, 1);
  assert.ok(!requested(p.events).includes("commit-proposal:1:1"));
  assert.equal(count(p, "structure-changed"), 0);
});

// The decisions of agents, and the extra answers of the owner

const alone = { id: "local", title: "Use one computer", text: "The request names no other.", from: "agent" as const, question: null };

test("the decisions of a proposal are those of the request after it is saved, until the next request", () => {
  const p = play(but({ "check-proposal:1:1": (e) => checked(e, { items: [question], decisions: [alone] }) }));
  assert.deepEqual([snapshot(p.state).proposal?.decisions, snapshot(p.state).decided], [[alone], []]);
  const end = playOn(step(p, decision(1, { answers: { storage: "In memory" } })), happy);
  assert.deepEqual([phase(end), snapshot(end.state).proposal, snapshot(end.state).decided], ["closed", null, [alone]]);
  assert.deepEqual(snapshot(step(end, { ...request, change: "c2" } as EventData).state).decided, []);
  // A log of milestone 3a does not name them.
  assert.deepEqual(snapshot(play(happy).state).decided, []);
});

test("a task has the decisions of its last build, and none while the next attempt begins", () => {
  const made = (what: string) => (e: string) => ended(e, "finished", { ...built, decisions: [{ what, why: "It is short." }] });
  const fails = (e: string) => verified(e, { problems: badly });
  const builds = { "build:cli-notes:1": made("First"), "verify:cli-notes:1": fails, "build:cli-notes:2": made("Second") };
  assert.deepEqual(taskOf(play(but({ ...builds, "prepare:cli-notes:2": null })), "cli-notes").decisions, []);
  assert.deepEqual(taskOf(play(but(builds)), "cli-notes").decisions, [{ what: "Second", why: "It is short." }]);
  assert.deepEqual(taskOf(play(but({ ...builds, "verify:cli-notes:1": null })), "cli-notes").decisions, [{ what: "First", why: "It is short." }]);
});

test("[request.decide/11] an extra answer changes nothing in the request", () => {
  const waiting = play(asks), sent = step(waiting, extra("proposal:1:approval"));
  const { feedback: _, ...before } = snapshot(waiting.state), { feedback, ...after } = snapshot(sent.state);
  assert.deepEqual(after, before);
  assert.deepEqual(feedback, [{ about: "proposal:1:approval", says: "not-needed", text: "Approval of proposal 1" }]);
  assert.equal(sent.events.length, waiting.events.length + 1);
});

test("an extra answer can be taken back, and pressed again", () => {
  const about = (p: Played) => snapshot(p.state).feedback.map((f) => f.about);
  const both = step(step(play(asks), extra("a")), extra("b"));
  const back = step(both, extra("a", false));
  assert.deepEqual([about(both), about(back), about(step(back, extra("a"))), about(step(both, extra("a")))], [["a", "b"], ["b"], ["b", "a"], ["b", "a"]]);
});

test("an extra answer still counts when the request is complete, and is refused for another request", () => {
  const closed = play(happy);
  assert.equal(snapshot(step(closed, extra("a")).state).feedback.length, 1);
  const next = step(step(closed, extra("a")), { ...request, change: "c2" } as EventData);
  assert.deepEqual(snapshot(next.state).feedback, []);
  const refused = step(next, extra("a"));
  assert.deepEqual([refusals(refused), snapshot(refused.state).feedback], [["This request is not shown any more."], []]);
  assert.deepEqual(refusals(step(start, extra("a"))), ["This request is not shown any more."]);
});

// The reader

const hard = { answers: [{ page: "features/notes/add.md", question: "What happens when something goes wrong?", answer: null }], unclear: [] };
const reads = (result: unknown) => (e: string) => ended(e, "finished", result);
const text = "An agent read only the changed pages, and could not answer: What happens when something goes wrong?";
const shaping = (p: Played) => requested(p.events).filter((id) => /^(shape|check-proposal|read|commit-proposal):/.test(id));
const invalid = (e: string) => checked(e, { problems: [{ where: "system.md", what: "The page is missing" }] });

test("[request.propose/3] what is unclear is rewritten once, and read again", () => {
  const p = play(but({ "read:1:1": reads(hard) }));
  assert.deepEqual(shaping(p), ["shape:1:1", "check-proposal:1:1", "read:1:1", "shape:1:2", "check-proposal:1:2", "read:1:2", "commit-proposal:1:1"]);
  assert.deepEqual(notesOf(p, "shape:1:2"), [`features/notes/add.md: ${text}`]);
});

test("a sentence that the reader did not understand is unclear, and an answer that it found is not", () => {
  const answers = [{ page: "system.md", question: "What does the system do, and for whom?", answer: "It saves notes." }];
  const p = play(but({ "read:1:1": reads({ answers, unclear: [{ page: "system.md", sentence: "It seals the note.", why: "The page does not say what sealing is." }] }) }));
  assert.deepEqual(notesOf(p, "shape:1:2"), ['system.md: An agent read only the changed pages, and did not understand this sentence: "It seals the note." The page does not say what sealing is.']);
});

test("[request.propose/4] what is still unclear after the rewrite is shown, and does not stop the request", () => {
  const p = play(but({ "check-proposal:1:2": (e) => checked(e, { items: [question] }), "read:1:1": reads(hard), "read:1:2": reads(hard) }));
  assert.equal(phase(p), "waiting-for-owner");
  assert.deepEqual(snapshot(p.state).proposal?.unclear, [{ page: "features/notes/add.md", text }]);
  assert.equal(notifications(p).length, 1);
});

test("[request.propose/5] a reader that fails, or returns something else, is left out", () => {
  for (const fact of [(e: string) => ended(e, "failed", null, "It crashed."), reads({ wrong: true }), (e: string) => failed(e, "No folder.")]) {
    const p = play(but({ "read:1:1": fact }));
    assert.deepEqual([phase(p), shaping(p).at(-1)], ["closed", "commit-proposal:1:1"]);
  }
});

test("[request.propose/6] when the rewrite fails until no attempt is left, the request goes on with the earlier proposal", () => {
  const crash = (e: string) => ended(e, "failed", null, "It crashed.");
  for (const last of [{ "check-proposal:1:3": invalid }, { "shape:1:3": crash }, { "check-proposal:1:3": (e: string) => failed(e, "No folder.") }]) {
    const p = play(but({ "check-proposal:1:1": (e) => checked(e, { items: [question] }), "read:1:1": reads(hard), "check-proposal:1:2": invalid, ...last }));
    assert.equal(phase(p), "waiting-for-owner");
    assert.equal(snapshot(p.state).proposal?.unclear.length, 1);
    assert.equal(snapshot(p.state).items.filter((i) => i.id === "question:storage").length, 1);
  }
});

test("a second try of the rewrite still knows what was unclear", () => {
  const p = play(but({ "read:1:1": reads(hard), "check-proposal:1:2": invalid }));
  assert.deepEqual(notesOf(p, "shape:1:3"), [`features/notes/add.md: ${text}`, "system.md: The page is missing"]);
  assert.deepEqual(shaping(p).slice(-2), ["read:1:3", "commit-proposal:1:1"]);
});

test("a proposal that needed all attempts is not rewritten", () => {
  const p = play(but({ "check-proposal:1:1": invalid, "check-proposal:1:2": invalid, "check-proposal:1:3": (e) => checked(e, { items: [question] }), "read:1:3": reads(hard) }));
  assert.deepEqual([phase(p), shaping(p).at(-1), snapshot(p.state).proposal?.unclear.length], ["waiting-for-owner", "read:1:3", 1]);
});

test("each new proposal of the owner can be rewritten once, and a proposal of an earlier round does not replace it", () => {
  const second = step(play(but({ "check-proposal:1:1": (e) => checked(e, { items: [question] }), "read:1:1": reads(hard), "check-proposal:1:2": (e) => checked(e, { items: [question] }) })), decision(1, { answers: { storage: "In a file" } }));
  const rewritten = playOn(second, but({ "read:2:1": reads(hard) }));
  assert.deepEqual(shaping(rewritten).slice(-7), ["shape:2:1", "check-proposal:2:1", "read:2:1", "shape:2:2", "check-proposal:2:2", "read:2:2", "commit-proposal:2:1"]);
  const bad = playOn(second, (s, e) => (e.kind === "check-proposal" ? invalid(e.id) : happy(s, e)));
  assert.equal(phase(bad), "stopped");
});

test("a reader that is interrupted continues, and no attempt is counted", () => {
  const p = play(interruptOnce("read:1:1"));
  assert.deepEqual(shaping(p), ["shape:1:1", "check-proposal:1:1", "read:1:1", "read:1:1:r1", "commit-proposal:1:1"]);
  assert.equal(phase(p), "closed");
});

test("nothing can be decided while a reader reads", () => {
  const p = step(play(but({ "check-proposal:1:1": (e) => checked(e, { changes, items: [question, approval] }), "read:1:1": null })), decision(1, { answers: { storage: "In memory" }, verdict: "approved" }));
  assert.deepEqual(refusals(p), ["No proposal waits for a decision."]);
  assert.deepEqual([phase(p), snapshot(p.state).items], ["shaping", []]);
});

test("the snapshot says whether a proposal is read, is rewritten or is ready", () => {
  const stepOf = (facts: Facts) => snapshot(play(facts).state).proposal?.step;
  const unclear = { "read:1:1": reads(hard) };
  assert.equal(stepOf(but({ "read:1:1": null })), "reading");
  // It waits for the agent, and is still read.
  assert.equal(stepOf(but({ "read:1:1": (e) => ended(e, "interrupted"), "wait:read:1:1": null })), "reading");
  assert.equal(stepOf(but({ ...unclear, "shape:1:2": null })), "rewriting");
  assert.equal(stepOf(but({ ...unclear, "check-proposal:1:2": null })), "rewriting");
  assert.equal(stepOf(but({ ...unclear, "read:1:2": null })), "reading");
  assert.equal(stepOf(asks), "ready");
  const next = step(play(asks), decision(1, { verdict: "changes-requested", text: "No." }));
  assert.equal(snapshot(next.state).proposal?.step, "ready");
});

test("item-answered for an unknown or already answered item is refused, and the first answer stays", () => {
  const p = step(step(step(play(asks), answer("question:other", "yes")), answer("question:storage", "In memory")), answer("question:storage", "In a file"));
  assert.equal(refusals(p).length, 2);
  assert.match(refusals(p)[0]!, /question:other/);
  assert.equal(snapshot(p.state).items[0]!.answer, "In memory");
  assert.equal(snapshot(p.state).items[0]!.answeredBy, "owner");
});

test("the last blocking item is answered as recommended or approved: the proposal is committed", () => {
  const one = step(play(asks), answer("question:storage", "In memory"));
  assert.deepEqual(pending(one.state), []);
  const both = step(one, answer("approval:structure", "approve"));
  assert.deepEqual(pending(both.state).map((e) => e.id), ["commit-proposal:1:1"]);
  assert.deepEqual(snapshot(both.state).structure.map((s) => s.changes), [changes]);
  assert.equal(phase(playOn(both, happy)), "closed");
});

test("the last blocking item is answered and an answer differs: shape again with the answers to the questions as notes", () => {
  const p = step(step(play(asks), answer("question:storage", "In a file")), answer("approval:structure", "approve"));
  assert.deepEqual(pending(p.state).map((e) => e.id), ["shape:2:1"]);
  assert.equal(phase(p), "shaping");
  assert.equal(count(p, "structure-changed"), 0);
  assert.deepEqual(notesOf(p, "shape:2:1"), ["Proposal 1, question: Where should notes be stored?\nAnswer: In a file"]);
});

test("an answer of an earlier round is kept for later sessions, and does not decide a later round", () => {
  const first = step(step(play(asks), answer("question:storage", "In a file")), answer("approval:structure", "approve"));
  const second = playOn(first, but({
    "check-proposal:2:1": (e) => checked(e, { problems: badly }),
    "check-proposal:2:2": (e) => checked(e, { changes, items: [approval] }),
  }));
  assert.match(notesOf(second, "shape:2:2").join("\n"), /In a file.*The test failed/s);
  assert.equal(phase(second), "waiting-for-owner");
  const approved = step(second, answer("approval:structure", "approve"));
  assert.deepEqual(pending(approved.state).map((e) => e.id), ["commit-proposal:2:1"]);
});

test("proposal-committed: the plan session runs", () => {
  const p = play(but({ "plan:1": null }));
  assert.equal(phase(p), "planning");
  assert.deepEqual(pending(p.state).map((e) => e.id), ["plan:1"]);
});

test("proposal-committed without a new behaviour: the change closes without a plan", () => {
  const p = play(but({ "commit-proposal:1:1": (e) => ({ kind: "proposal-committed", effect: e, commit: "c0", behaviours: [] }) }));
  assert.equal(phase(p), "closed");
  assert.ok(!requested(p.events).includes("plan:1"));
});

test("the plan session finished: its plan is checked", () => {
  assert.deepEqual(effect(play(happy).events, "check-plan:1"), { id: "check-plan:1", kind: "check-plan", result: { tasks } });
});

test("plan-checked with problems: plan again with the problems as notes, then stop after 3 attempts", () => {
  const p = play((s, e) => (e.kind === "check-plan" ? { kind: "plan-checked", effect: e.id, problems: badly, tasks: [] } : happy(s, e)));
  assert.deepEqual(requested(p.events).filter((id) => id.startsWith("plan")), ["plan:1", "plan:2", "plan:3"]);
  assert.deepEqual(notesOf(p, "plan:2"), ["cli-notes: The test failed"]);
  const second = play((s, e) => (e.id === "plan:1" ? ended(e.id, "failed", null, "It crashed") : e.id === "plan:2" ? null : happy(s, e)));
  assert.deepEqual([snapshot(play(but({ "plan:1": null })).state).failures, snapshot(second.state).failures], [[], notesOf(second, "plan:2")]);
  assert.equal(phase(p), "stopped");
  assert.equal(notifications(p).length, 1);
});

const gap = [{ where: "coverage", what: 'Entry 4 is missing: "The list shows the oldest note first."' }];
const emptyWord = [{ where: "words.yaml", what: "The word is empty" }];
const BOTH = ['coverage: Entry 4 is missing: "The list shows the oldest note first."', "words.yaml: The word is empty"];

test("the third attempt of a proposal knows the reasons of the first and the second", () => {
  const p = play(but({ "check-proposal:1:1": (e) => checked(e, { problems: gap }), "check-proposal:1:2": (e) => checked(e, { problems: [...emptyWord, ...gap] }) }));
  assert.deepEqual([notesOf(p, "shape:1:2"), notesOf(p, "shape:1:3")], [BOTH.slice(0, 1), BOTH]);
  // An agent that gave no result, and a check that could not run, are reasons too.
  const crashed = play(but({ "shape:1:1": (e) => ended(e, "failed", null, "It crashed."), "check-proposal:1:2": (e) => failed(e, "No folder.") }));
  assert.deepEqual(notesOf(crashed, "shape:1:3"), ["Proposal, attempt 1: It crashed.", "Proposal, attempt 2: No folder."]);
});

test("the third attempt of a plan knows the reasons of the first and the second, and not those of the proposal", () => {
  const refused = (problems: typeof gap) => (e: string): EventData => ({ kind: "plan-checked", effect: e, problems, tasks: [] });
  const p = play(but({ "check-proposal:1:1": (e) => checked(e, { problems: badly }), "check-plan:1": refused(gap), "check-plan:2": refused(emptyWord) }));
  assert.deepEqual([notesOf(p, "plan:1"), notesOf(p, "plan:3")], [[], BOTH]);
});

test("a request that stops shows only the problems of the last attempt", () => {
  const p = play(but({ "check-proposal:1:1": (e) => checked(e, { problems: gap }), "check-proposal:1:2": (e) => checked(e, { problems: gap }), "check-proposal:1:3": (e) => checked(e, { problems: emptyWord }) }));
  assert.deepEqual(snapshot(p.state).stopped, { step: "proposal", problems: BOTH.slice(1) });
});

test("the reasons of an earlier round are not passed on", () => {
  const waits = play(but({ "check-proposal:1:1": (e) => checked(e, { problems: gap }), "check-proposal:1:2": (e) => checked(e, { changes, items: [approval] }) }));
  const p = step(waits, decision(1, { verdict: "changes-requested", text: "Use one part." }));
  assert.deepEqual(notesOf(p, "shape:2:1"), ["Proposal 1, requested changes: Use one part."]);
});

test("the coverage is that of the latest valid proposal, stays when the request is complete, and ends with the next request", () => {
  const source = { name: "a.md", text: "One", entries: [{ number: 1, text: "One", under: [] }] };
  const list = (why: string): Covered[] => [{ entry: 1, status: "later", why }];
  const shapes = (why: string) => (e: string) => ended(e, "finished", { ...proposal, coverage: list(why) });
  const facts = but({ "shape:1:1": shapes("a"), "check-proposal:1:1": (e) => checked(e, { items: [approval] }), "shape:2:1": shapes("b"), "check-proposal:2:1": (e) => checked(e, { problems: badly }), "shape:2:2": shapes("c"), "check-proposal:2:2": (e) => checked(e, { items: [approval] }) });
  const first = playOn(step(start, { ...request, source } as EventData), facts);
  assert.deepEqual(snapshot(first.state).coverage, list("a"));
  const sent = step(first, decision(1, { verdict: "changes-requested", text: "No." }));
  assert.deepEqual(snapshot(playOn(sent, (s, e) => (e.id === "shape:2:2" ? null : facts(s, e))).state).coverage, list("a"));
  const closed = playOn(step(playOn(sent, facts), decision(2, { verdict: "approved" })), facts);
  assert.deepEqual([phase(closed), snapshot(closed.state).coverage], ["closed", list("c")]);
  assert.equal(snapshot(step(closed, { ...request, change: "c2" } as EventData).state).coverage, null);
  // Without a document, a list means nothing.
  assert.equal(snapshot(play(but({ "shape:1:1": shapes("a") })).state).coverage, null);
});

test("plan-checked, no problems: every ready task is prepared", () => {
  const p = play(but({ "prepare:service-notes:1": null, "prepare:cli-notes:1": null }));
  assert.equal(phase(p), "building");
  assert.deepEqual(statusOf(p), [["service-notes", "preparing"], ["cli-notes", "preparing"], ["e2e-notes", "waiting"]]);
  assert.deepEqual(pending(p.state).map((e) => e.id), ["prepare:service-notes:1", "prepare:cli-notes:1"]);
});

test("task-prepared: the build session of the current attempt runs", () => {
  const p = play(but({ "build:cli-notes:1": null }));
  assert.equal(taskOf(p, "cli-notes").status, "building");
  assert.deepEqual(effect(p.events, "build:cli-notes:1"), { id: "build:cli-notes:1", kind: "run-session", role: "build", task: "cli-notes", attempt: 1, notes: [] });
});

test("the build session finished: the task is verified", () => {
  const p = play(but({ "verify:cli-notes:1": null }));
  assert.equal(taskOf(p, "cli-notes").status, "verifying");
  assert.deepEqual(effect(p.events, "verify:cli-notes:1"), { id: "verify:cli-notes:1", kind: "verify-task", task: "cli-notes", result: built });
});

const risky: Facts = but({ "verify:cli-notes:1": (e) => verified(e, { risks: ["personal data"] }) });

test("[request.build/3] task-verified, ok, with risks: two reviews run, and the task is merged after both approve", () => {
  const waits = play((s, e) => (e.id === "review:cli-notes:1:2" ? null : risky(s, e)));
  assert.equal(taskOf(waits, "cli-notes").status, "reviewing");
  assert.ok(!requested(waits.events).includes("merge:cli-notes:1"));
  assert.match(notesOf(waits, "review:cli-notes:1:1").join("\n"), /personal data/);
  assert.equal(taskOf(playOn(waits, happy), "cli-notes").status, "merged");
});

test("[request.build/4] a review does not approve: the task is prepared again with the findings of both reviews", () => {
  const rejects = (what: string) => (e: string) => ended(e, "finished", { approved: false, findings: [{ where: "cli/a.ts", what }] });
  const p = play((s, e) => (e.id === "review:cli-notes:1:1" ? rejects("No test")(e.id) : e.id === "review:cli-notes:1:2" ? rejects("Bad name")(e.id) : risky(s, e)));
  assert.deepEqual(notesOf(p, "build:cli-notes:2"), ["cli/a.ts: No test", "cli/a.ts: Bad name"]);
  assert.equal(requested(p.events).filter((id) => id === "prepare:cli-notes:2").length, 1);
  assert.equal(phase(p), "closed");
});

test("one review approves and the other does not: the task is built again", () => {
  const p = play((s, e) => (e.id === "review:cli-notes:1:1" ? ended(e.id, "finished", { approved: false, findings: badly }) : risky(s, e)));
  assert.equal(taskOf(p, "cli-notes").attempts, 2);
});

test("[request.build/4] verification is not ok, or the merge is refused: a new attempt starts with the problems as notes", () => {
  for (const other of [
    { "verify:cli-notes:1": (e: string) => verified(e, { problems: badly }) },
    { "merge:cli-notes:1": (e: string): EventData => ({ kind: "merge-refused", effect: e, problems: badly }) },
  ]) {
    const p = play(but(other));
    assert.ok(requested(p.events).includes("prepare:cli-notes:2"));
    assert.deepEqual(notesOf(p, "build:cli-notes:2"), ["cli-notes: The test failed"]);
    assert.equal(taskOf(p, "cli-notes").attempts, 2);
    assert.equal(phase(p), "closed");
  }
});

test("[request.build/4] the third attempt gets the reasons of both earlier ones, each reason once", () => {
  const refuses = (...whats: string[]) => (e: string): EventData => ({ kind: "merge-refused", effect: e, problems: whats.map((what) => ({ where: "service", what })) });
  const p = play(but({ "merge:cli-notes:1": refuses("No check", "Slow"), "merge:cli-notes:2": refuses("Slow", "No report"), "build:cli-notes:3": null }));
  assert.deepEqual(notesOf(p, "build:cli-notes:3"), ["service: No check", "service: Slow", "service: No report"]);
  // The owner sees why each attempt failed.
  const { notes, earlierNotes } = taskOf(p, "cli-notes");
  assert.deepEqual([earlierNotes, notes], [[["service: No check", "service: Slow"]], ["service: Slow", "service: No report"]]);
  const last = taskOf(playOn(p, but({ "merge:cli-notes:3": refuses("Late") })), "cli-notes");
  assert.deepEqual([last.status, last.earlierNotes, last.notes], ["set-aside", [["service: No check", "service: Slow"], ["service: Slow", "service: No report"]], ["service: Late"]]);
});

test("[request.build/5] a task that fails three times is set aside, and the independent task is still merged", () => {
  const p = play(alwaysFail("cli-notes"));
  assert.deepEqual(statusOf(p), [["service-notes", "merged"], ["cli-notes", "set-aside"], ["e2e-notes", "waiting"]]);
  assert.equal(taskOf(p, "cli-notes").attempts, 3);
  const item = snapshot(p.state).items[0]!;
  assert.deepEqual([item.id, item.kind, item.blocks], ["set-aside:cli-notes", "set-aside", false]);
  assert.match(item.text, /The test failed/);
  assert.equal(notifications(p).length, 1);
});

test("only one merge is pending at any time, and a task that is ready waits for its turn", () => {
  for (const s of statesOf(play(happy).events)) assert.ok(pending(s).filter((e) => e.kind === "merge-task").length <= 1);
  const p = play(but({ "merge:service-notes:1": null }));
  assert.deepEqual(statusOf(p).slice(0, 2), [["service-notes", "merging"], ["cli-notes", "to-merge"]]);
});

test("a refused merge lets the next task merge", () => {
  const p = play(but({ "merge:service-notes:1": (e) => ({ kind: "merge-refused", effect: e, problems: badly }), "build:service-notes:2": null }));
  assert.equal(taskOf(p, "cli-notes").status, "merged");
});

test("task-merged: its behaviours are proven, and each new stand-in is queued once", () => {
  const standIn: StandIn = { id: "memory-store", behaviours: ["notes.add/1"], insteadOf: "a file store", todo: "Write a file store" };
  const p = play(but({
    "verify:service-notes:1": (e) => verified(e, { standIns: [standIn] }),
    "verify:cli-notes:1": (e) => verified(e, { standIns: [{ ...standIn, behaviours: ["notes.add/3"] }] }),
    "prepare:e2e-notes:1": null,
  }));
  assert.deepEqual(snapshot(p.state).proven, ["notes.add/1@service", "notes.add/3@cli"]);
  assert.deepEqual(snapshot(p.state).standIns, [{ ...standIn, behaviours: ["notes.add/1@service", "notes.add/3@cli"] }]);
  assert.deepEqual(snapshot(p.state).items.map((i) => [i.id, i.kind, i.blocks]), [["stand-in:memory-store", "stand-in", false]]);
  assert.equal(snapshot(p.state).items[0]!.text, "Temporary solution: used instead of a file store. To replace it: Write a file store");
  assert.equal(count(p, "item-queued"), 1);
  assert.equal(taskOf(p, "e2e-notes").status, "preparing");
});

test("a stand-in of a task that was not merged is not in use", () => {
  const standIn: StandIn = { id: "memory-store", behaviours: ["notes.add/1"], insteadOf: "a file store", todo: "Write a file store" };
  const p = play(but({ "verify:service-notes:1": (e) => verified(e, { standIns: [standIn] }), "merge:service-notes:1": (e) => ({ kind: "merge-refused", effect: e, problems: badly }) }));
  assert.deepEqual([snapshot(p.state).standIns, snapshot(p.state).items], [[], []]);
});

test("every task is merged: the change closes", () => {
  const p = play(but({ "close:1": null }));
  assert.equal(phase(p), "closing");
  assert.deepEqual(pending(p.state), [{ id: "close:1", kind: "close-change" }]);
});

// The guide

const guideOf = (p: Played) => p.state.guide;
const noGuide = (e: string): EventData => ended(e, "failed", null, "It crashed");
const wrongGuide = (e: string, step = 3): EventData =>
  ({ kind: "guide-checked", effect: e, problems: [{ where: `Step ${step}, node a.ts`, what: `expected "${e}"` }], failed: { step, saw: `saw ${e}` } });
const failsIn = (...attempts: number[]): Facts => but(Object.fromEntries(attempts.map((n) => [`check-guide:${n}`, (e: string) => wrongGuide(e)])));
const commitOf = (p: Played, id: string) => {
  const e = effect(p.events, id);
  assert.ok(e.kind === "commit-guide");
  return e;
};
const guideItem = (p: Played) => snapshot(p.state).items.find((i) => i.id === "guide");

test("[guide/1] the guide is written after the last merge, and before the request is completed", () => {
  const p = play(happy);
  const ids = requested(p.events);
  assert.deepEqual(ids.slice(ids.indexOf("merge:e2e-notes:1") + 1), ["guide:1", "check-guide:1", "commit-guide:1", "close:1", "notify:closed"]);
  const written = play(but({ "guide:1": null }));
  assert.equal(phase(written), "closing");
  assert.deepEqual(effect(written.events, "guide:1"), { id: "guide:1", kind: "run-session", role: "guide", task: null, attempt: 1, notes: [] });
  assert.deepEqual(commitOf(p, "commit-guide:1"), { id: "commit-guide:1", kind: "commit-guide", result: guide, failed: null });
});

test("a request without tasks has no guide", () => {
  const p = play(but({ "commit-proposal:1:1": (e) => ({ kind: "proposal-committed", effect: e, commit: "c0", behaviours: [] }) }));
  assert.equal(phase(p), "closed");
  assert.deepEqual(requested(p.events).filter((id) => id.includes("guide")), []);
});

test("[guide/5] the third attempt knows the reasons of the first two, and after it the owner is asked", () => {
  const p = play(but({ "guide:1": noGuide, "check-guide:2": (e) => wrongGuide(e), "check-guide:3": (e) => wrongGuide(e) }));
  const [first, second] = ["Guide, attempt 1: It crashed", 'Step 3, node a.ts: expected "check-guide:2"'];
  assert.deepEqual(notesOf(p, "guide:2"), [first]);
  assert.deepEqual(notesOf(p, "guide:3"), [first, second]);
  assert.deepEqual([phase(p), requested(p.events).filter((id) => id.startsWith("close"))], ["closing", []]);
  assert.deepEqual([guideItem(p)?.kind, guideItem(p)?.options, guideItem(p)?.blocks, guideItem(p)?.answer], ["retry", ["try again", "complete without a checked guide"], true, null]);
  assert.match(guideItem(p)!.text, /^An agent tried to write the guide 3 times, and no guide works\.\n- Guide, attempt 1: It crashed\n/);
  assert.equal(notifications(p).filter((t) => t.includes("the guide")).length, 1);
  assert.equal(snapshot(p.state).isWorking, false);
});

test("when a step failed each time, the owner reads that", () => {
  const p = play(failsIn(1, 2, 3));
  assert.match(guideItem(p)!.text, /^An agent wrote the guide 3 times, and each time a step failed on a clean copy of the project\.\n/);
  assert.deepEqual(snapshot(p.state).guide, {
    isDone: false, last: guide, attempt: 3, saw: { step: 3, saw: "saw check-guide:3" }, reasons: [1, 2, 3].map((n) => `Step 3, node a.ts: expected "check-guide:${n}"`),
  });
});

test("try again gives three more attempts, with all reasons", () => {
  const before = play(failsIn(1, 2, 3, 4, 5, 6));
  const p = playOn(step(before, answer("guide", "try again")), failsIn(1, 2, 3, 4, 5, 6));
  assert.deepEqual(notesOf(p, "guide:4"), [1, 2, 3].map((n) => `Step 3, node a.ts: expected "check-guide:${n}"`));
  assert.deepEqual([requested(p.events).includes("guide:6"), requested(p.events).includes("guide:7"), guideItem(p)?.answer], [true, false, null]);
  assert.match(guideItem(p)!.text, /^An agent wrote the guide 6 times/);
  assert.equal(phase(playOn(step(p, answer("guide", "try again")), happy)), "closed");
});

test("complete without a checked guide: the last one is committed with its failed step", () => {
  const p = playOn(step(play(failsIn(1, 2, 3)), answer("guide", "complete without a checked guide")), happy);
  assert.deepEqual(commitOf(p, "commit-guide:3"), { id: "commit-guide:3", kind: "commit-guide", result: guide, failed: { step: 3, saw: "saw check-guide:3" } });
  assert.deepEqual([phase(p), requested(p.events).slice(-3)], ["closed", ["commit-guide:3", "close:1", "notify:closed"]]);
});

test("the last guide that an agent returned is committed, also when later agents returned none", () => {
  const p = playOn(step(play(but({ "check-guide:1": (e) => wrongGuide(e, 1), "guide:2": noGuide, "guide:3": noGuide })), answer("guide", "complete without a checked guide")), happy);
  assert.deepEqual([commitOf(p, "commit-guide:3").result, commitOf(p, "commit-guide:3").failed], [guide, { step: 1, saw: "saw check-guide:1" }]);
});

test("no agent returned a guide: null is committed, and the request is complete", () => {
  const p = playOn(step(play(but({ "guide:1": noGuide, "guide:2": noGuide, "guide:3": noGuide })), answer("guide", "complete without a checked guide")), happy);
  assert.deepEqual(commitOf(p, "commit-guide:3"), { id: "commit-guide:3", kind: "commit-guide", result: null, failed: { step: null, saw: "No agent could write a guide for the last request." } });
  assert.equal(phase(p), "closed");
});

test("a check that can't be carried out, and a problem without a step, are failed attempts", () => {
  const p = play(but({ "check-guide:1": (e) => failed(e, "The disk is full"), "check-guide:2": (e) => ({ kind: "guide-checked", effect: e, problems: [{ where: "guide", what: "No step has a command" }] }), "guide:3": null }));
  assert.deepEqual(notesOf(p, "guide:3"), ["Guide, attempt 1: The disk is full", "guide: No step has a command"]);
  assert.deepEqual(guideOf(p).saw, { step: null, saw: "No step has a command" });
});

test("another answer than the two is refused, and the guide still waits", () => {
  const p = step(play(failsIn(1, 2, 3)), answer("guide", "yes"));
  assert.match(refusals(p)[0]!, /try again, complete without a checked guide$/);
  assert.equal(guideItem(p)?.answer, null);
});

test("a refused end does not write the guide again", () => {
  const p = playOn(step(play(but({ "close:1": (e) => ({ kind: "close-refused", effect: e, problems: badly }) })), answer("close:1", "try again")), happy);
  assert.deepEqual([phase(p), requested(p.events).slice(-3)], ["closed", ["notify:refused:close:1", "close:2", "notify:closed"]]);
});

test("a guide that can't be saved counts as a refused end, and only the saving is repeated", () => {
  const p = play(but({ "commit-guide:1": (e) => failed(e, "The disk is full") }));
  assert.deepEqual([phase(p), snapshot(p.state).items.at(-1)?.id], ["waiting-for-owner", "close:1"]);
  assert.match(snapshot(p.state).items.at(-1)!.text, /Guide: The disk is full/);
  const again = playOn(step(p, answer("close:1", "try again")), happy);
  const ids = requested(again.events);
  assert.deepEqual([phase(again), ids.slice(ids.indexOf("notify:refused:close:1") + 1)], ["closed", ["commit-guide:1:r1", "close:2", "notify:closed"]]);
  assert.deepEqual(commitOf(again, "commit-guide:1:r1").result, guide);
});

test("a log that asked for the end already goes on without a guide", () => {
  const p = step(play(but({ "merge:e2e-notes:1": null })), { kind: "effect-requested", request: { id: "close:1", kind: "close-change" } });
  assert.equal(guideOf(p).isDone, true);
});

test("a session of the guide waits at the spending limit and continues", () => {
  const isGuide: Facts = (s, e) => (e.kind === "run-session" && e.role === "guide" ? null : happy(s, e));
  const p = playOn(step(start, { ...request, limitUsd: 10 } as EventData), (s, e) => {
    const f = isGuide(s, e);
    return e.id === "build:e2e-notes:1" && f?.kind === "session-ended" ? { ...f, costUsd: 9.8 } : f;
  });
  assert.deepEqual([requested(p.events).some((id) => id.startsWith("guide")), snapshot(p.state).items.some((i) => i.id === "spending")], [false, true]);
  const raised = step(p, { kind: "limit-set", usd: 20, by: "owner" });
  const started = effect(raised.events, "guide:1");
  assert.ok(started.kind === "run-session");
  // Nothing runs beside it, so it may use everything that is left.
  assert.ok(Math.abs(started.budgetUsd! - 10.2) < 1e-9, String(started.budgetUsd));
  assert.equal(phase(playOn(raised, happy)), "closed");
});

test("a guide session that is interrupted continues, and no attempt is counted", () => {
  const p = play(interruptOnce("guide:1"));
  assert.ok(requested(p.events).includes("guide:1:r1"));
  assert.deepEqual([phase(p), requested(p.events).includes("guide:2")], ["closed", false]);
});

test("the next request begins with its own guide", () => {
  const p = step(play(failsIn(1)), { ...request, change: "c2" } as EventData);
  assert.deepEqual(guideOf(p), { attempts: 0, failed: 0, reasons: [], isEachByStep: true, last: null, from: null, saw: null, isDone: false });
  assert.equal(snapshot(p.state).guide, null);
});

test("change-closed: the phase is closed and the owner is told", () => {
  const p = play(happy);
  assert.equal(phase(p), "closed");
  assert.equal(notifications(p).length, 1);
});

test("item-answered with an answer that is not one of the options is refused, and the item stays open", () => {
  const p = step(step(play(asks), answer("question:storage", "approve")), answer("approval:structure", "Approve"));
  assert.equal(refusals(p).length, 2);
  assert.match(refusals(p)[0]!, /question:storage can be answered only with one of these: /);
  assert.match(refusals(p)[1]!, /approve, change it/);
  assert.deepEqual(snapshot(p.state).items.map((i) => i.answer), [null, null]);
  assert.equal(phase(p), "waiting-for-owner");
  assert.ok(!requested(p.events).includes("shape:2:1"));
});

test("close-refused: the owner sees the reasons and can try again", () => {
  const refuses = (e: string): EventData => ({ kind: "close-refused", effect: e, problems: [{ where: "README.md", what: "The file has changes that are not committed" }] });
  const p = play(but({ "close:1": refuses }));
  assert.equal(phase(p), "waiting-for-owner");
  const item = snapshot(p.state).items[0]!;
  assert.deepEqual([item.blocks, item.options], [true, ["try again"]]);
  assert.match(item.text, /README\.md.*not committed/);
  assert.equal(notifications(p).length, 1);

  const other = step(p, answer(item.id, "later"));
  assert.match(refusals(other)[0]!, /try again/);
  const again = step(other, answer(item.id, "try again"));
  assert.equal(phase(again), "closing");
  assert.deepEqual(pending(again.state), [{ id: "close:2", kind: "close-change" }]);
  assert.equal(phase(playOn(again, happy)), "closed");
});

test("[request.wait/2] an interrupted session does not use an attempt", () => {
  const { events, state } = play(interruptOnce("build:cli-notes:1"));
  assert.ok(requested(events).includes("build:cli-notes:1:r1"));
  assert.ok(!requested(events).includes("prepare:cli-notes:2"));
  assert.equal(snapshot(state).tasks.find((t) => t.id === "cli-notes")!.attempts, 1);
});

test("a session of every role starts again after an interruption, with the same notes", () => {
  for (const id of ["shape:1:1", "plan:1", "build:e2e-notes:1", "review:cli-notes:1:2"]) {
    const p = play((s, e) => (e.id === id || e.id === `${id}:r1` ? ended(e.id, "interrupted") : risky(s, e)));
    assert.equal(phase(p), "closed");
    assert.deepEqual({ ...effect(p.events, `${id}:r2`), id }, effect(p.events, id));
  }
});

const startedAs = (e: string, session: string): EventData => ({ kind: "session-started", effect: e, session });
const interrupted = (e: string, cause: Cause, until?: string): EventData =>
  ({ ...ended(e, "interrupted", null, "Why"), cause, ...(until === undefined ? {} : { until }) } as EventData);
const building = but({ "build:service-notes:1": null, "build:cli-notes:1": null });

test("after a restart a session continues at once, with the same attempt", () => {
  const p = step(step(play(building), startedAs("build:service-notes:1", "s-1")), interrupted("build:service-notes:1", "restart"));
  const next = effect(p.events, "build:service-notes:1:r1");
  assert.deepEqual(next.kind === "run-session" && [next.attempt, next.resume], [1, { session: "s-1", because: "interrupted" }]);
  assert.ok(!requested(p.events).some((id) => id.startsWith("wait:")));
});

test("a session that can't be continued starts again from a clean folder, and no attempt is counted", () => {
  const first = step(step(play(building), startedAs("build:service-notes:1", "s-1")), interrupted("build:service-notes:1", "restart"));
  const p = step(first, interrupted("build:service-notes:1:r1", "lost"));
  assert.ok(requested(p.events).includes("prepare:service-notes:1:r2"));
  assert.equal(taskOf(p, "service-notes").attempts, 1);
  const q = step(p, { kind: "task-prepared", effect: "prepare:service-notes:1:r2" });
  const next = effect(q.events, "build:service-notes:1:r3");
  assert.deepEqual(next.kind === "run-session" && [next.attempt, next.resume], [1, undefined]);
});

test("a session without a folder of its own that can't be continued starts again at once", () => {
  const first = step(step(play(but({ "plan:1": null })), startedAs("plan:1", "s-1")), interrupted("plan:1", "restart"));
  const p = step(first, interrupted("plan:1:r1", "lost"));
  assert.deepEqual(pending(p.state), [{ id: "plan:1:r2", kind: "run-session", role: "plan", task: null, attempt: 1, notes: [] }]);
});

test("after a wait the session continues, also when it was interrupted before it said that it started", () => {
  const first = step(step(play(but({ "plan:1": null })), startedAs("plan:1", "s-1")), interrupted("plan:1", "network"));
  assert.deepEqual(pending(first.state), [{ id: "wait:plan:1", kind: "wait-for-harness", role: "plan", cause: "network" }]);
  const second = step(first, { kind: "harness-ready", effect: "wait:plan:1" });
  // The second start is interrupted before the harness says anything.
  const p = step(step(second, interrupted("plan:1:r1", "network")), { kind: "harness-ready", effect: "wait:plan:1:r1" });
  const next = effect(p.events, "plan:1:r2");
  assert.deepEqual(next.kind === "run-session" && next.resume, { session: "s-1", because: "interrupted" });
});

test("a new session that the harness does not know waits for the harness", () => {
  const p = step(step(play(but({ "plan:1": null })), startedAs("plan:1", "s-1")), interrupted("plan:1", "lost"));
  assert.deepEqual(pending(p.state).map((e) => e.id), ["wait:plan:1"]);
});

// Reviews that fail, and things that are missing

const riskyService = { "verify:service-notes:1": (e: string) => verified(e, { risks: ["money"] }) };
const openRetries = (p: Played) => snapshot(p.state).items.filter((i) => i.kind === "retry" && i.answer === null);

test("a review that fails is repeated, and is no failed attempt", () => {
  for (const fact of [(e: string) => ended(e, "failed", null, "It crashed"), (e: string) => ended(e, "stopped"), (e: string) => ended(e, "finished", { approved: "yes" }), (e: string) => failed(e, "It crashed")]) {
    const p = play(but({ ...riskyService, "review:service-notes:1:1": fact }));
    const [first, again] = [effect(p.events, "review:service-notes:1:1"), effect(p.events, "review:service-notes:1:1:r1")];
    assert.deepEqual({ ...again, id: first.id }, first);
    assert.deepEqual([phase(p), taskOf(p, "service-notes").attempts], ["closed", 1]);
  }
});

test("a review that fails three times waits for the owner, and continues after 'try again'", () => {
  const fails: Facts = (s, e) => (e.id.startsWith("review:service-notes:1:1") ? ended(e.id, "failed", null, "It crashed") : but(riskyService)(s, e));
  const p = play(fails);
  assert.deepEqual(openRetries(p).map((i) => i.id), ["review:service-notes:1"]);
  assert.match(openRetries(p)[0]!.text, /^Review 1 of the task "service-notes" failed 3 times\.\n- It crashed$/);
  assert.deepEqual(notifications(p), [openRetries(p)[0]!.text]);
  assert.equal(taskOf(p, "service-notes").status, "reviewing");
  assert.equal(phase(playOn(step(p, answer("review:service-notes:1", "try again")), happy)), "closed");
  // The count begins again, so the same review gets three more starts.
  const q = playOn(step(p, answer("review:service-notes:1", "try again")), fails);
  assert.equal(requested(q.events).filter((id) => id.startsWith("review:service-notes:1:1")).length, 6);
  assert.deepEqual(openRetries(q).map((i) => i.id), ["review:service-notes:1"]);
  assert.equal(notifications(q).length, 2);
});

const missing = { ...built, missing: [{ what: "The program ffmpeg", why: "The task converts sound" }] };
const blocked = (): Played => playOn(step(play(building), startedAs("build:service-notes:1", "s-1")), but({ "build:service-notes:1": (e) => ended(e, "finished", missing) }));

test("[request.wait/5] a missing program blocks only its task, and the task continues its session afterwards", () => {
  const p = blocked();
  assert.deepEqual(statusOf(p), [["service-notes", "blocked"], ["cli-notes", "merged"], ["e2e-notes", "waiting"]]);
  assert.match(snapshot(p.state).items.find((i) => i.id === "missing:service-notes")!.text, /\n- The program ffmpeg: The task converts sound$/);
  assert.deepEqual(notifications(p), [openRetries(p)[0]!.text]);
  assert.ok(!requested(p.events).includes("verify:service-notes:1"));
  const q = playOn(step(p, answer("missing:service-notes", "try again")), happy);
  const next = effect(q.events, "build:service-notes:1:r1");
  assert.deepEqual(next.kind === "run-session" && next.resume, { session: "s-1", because: "missing" });
  assert.deepEqual([phase(q), taskOf(q, "service-notes").attempts], ["closed", 1]);
});

test("a task that still misses something asks again", () => {
  const p = playOn(step(blocked(), answer("missing:service-notes", "try again")), but({ "build:service-notes:1:r1": (e) => ended(e, "finished", missing) }));
  assert.deepEqual([openRetries(p).map((i) => i.id), notifications(p).length], [["missing:service-notes"], 2]);
  assert.equal(phase(playOn(step(p, answer("missing:service-notes", "try again")), happy)), "closed");
});

test("a task that continues comes before a task that has not started, and never runs beside two others", () => {
  const web = { ...tasks[0]!, id: "web-notes", behaviours: ["notes.web/1"] };
  const docs = { ...tasks[0]!, id: "docs-notes", behaviours: ["notes.docs/1"] };
  const plan = { tasks: [...tasks, web, docs] };
  const facts = (other: Facts): Facts => (s, e) => (e.id === "plan:1" ? ended(e.id, "finished", plan) : other(s, e));
  const p = play(facts(but({ "build:service-notes:1": (e) => ended(e, "finished", missing), "build:cli-notes:1": null, "build:web-notes:1": null })));
  assert.deepEqual(statusOf(p).map(([, s]) => s), ["blocked", "building", "waiting", "building", "waiting"]);
  const q = step(p, answer("missing:service-notes", "try again"));
  assert.equal(taskOf(q, "service-notes").status, "waiting");
  const r = step(q, ended("build:cli-notes:1", "failed"));
  assert.equal(taskOf(r, "service-notes").status, "waiting");
  const merges = playOn(q, facts(but({ "build:web-notes:1": null, "build:service-notes:1:r1": null })));
  assert.deepEqual([taskOf(merges, "service-notes").status, taskOf(merges, "docs-notes").status], ["building", "waiting"]);
});

test("an attempt that failed tells the next one what was refused, once for each action", () => {
  const denies = (e: string, ...denied: string[]): EventData => ({ ...ended(e, "failed", null, "It gave up"), denied } as EventData);
  const p = play(but({ "build:cli-notes:1": (e) => denies(e, "Write /etc/hosts", "Bash rm") }));
  assert.deepEqual(notesOf(p, "build:cli-notes:2"), ["Task cli-notes, attempt 1: It gave up", "Refused: Write /etc/hosts", "Refused: Bash rm"]);
  // What was refused before an interruption still counts.
  const q = play(but({ "build:cli-notes:1": (e) => ({ ...denies(e, "Bash rm"), outcome: "interrupted" } as EventData), "build:cli-notes:1:r1": (e) => denies(e, "Bash rm", "Bash mv") }));
  assert.deepEqual(notesOf(q, "build:cli-notes:2").slice(1), ["Refused: Bash rm", "Refused: Bash mv"]);
  assert.deepEqual(notesOf(playOn(q, happy), "build:e2e-notes:1"), []);
});

test("a session failed, was stopped or gave no usable result: this counts as a failed attempt", () => {
  for (const fact of [
    (e: string) => ended(e, "failed", null, "It crashed"),
    (e: string) => ended(e, "stopped", null, "It crashed"),
    (e: string) => failed(e, "It crashed"),
  ]) {
    const p = play(but({ "shape:1:1": fact, "plan:1": fact, "build:cli-notes:1": fact }));
    for (const id of ["shape:1:2", "plan:2", "build:cli-notes:2"]) assert.match(notesOf(p, id).join("\n"), /It crashed/);
    assert.equal(phase(p), "closed");
  }
  const p = play(but({ "build:cli-notes:1": (e) => ended(e, "finished", { summary: 1 }) }));
  assert.equal(taskOf(p, "cli-notes").attempts, 2);
});

test("effect-failed counts as a failed attempt of its step", () => {
  const fails = (e: string) => failed(e, "The disk is full");
  const cases: [string, string][] = [
    ["check-proposal:1:1", "shape:1:2"], ["commit-proposal:1:1", "commit-proposal:1:2"], ["check-plan:1", "plan:2"],
    ["prepare:cli-notes:1", "prepare:cli-notes:2"], ["verify:cli-notes:1", "prepare:cli-notes:2"], ["merge:cli-notes:1", "prepare:cli-notes:2"],
    ["review:cli-notes:1:1", "review:cli-notes:1:1:r1"],
  ];
  for (const [id, next] of cases) {
    const p = play((s, e) => (e.id === id ? fails(e.id) : risky(s, e)));
    assert.ok(requested(p.events).includes(next), `${id} -> ${next}`);
    assert.equal(phase(p), "closed", id);
  }
  const close = play(but({ "close:1": fails }));
  assert.equal(phase(close), "waiting-for-owner");
  assert.match(snapshot(close.state).items[0]!.text, /The disk is full/);
});

test("a proposal that can't be committed three times stops the run", () => {
  const p = play((s, e) => (e.kind === "commit-proposal" ? failed(e.id, "The disk is full") : happy(s, e)));
  assert.equal(requested(p.events).filter((id) => id.startsWith("commit-proposal")).length, 3);
  assert.equal(phase(p), "stopped");
  assert.match(notifications(p)[0]!, /The disk is full/);
});

// Waiting for the harness

const until = "2026-12-27T15:00:00.000Z";
const twoRun = step(step(play(building), startedAs("build:service-notes:1", "s-1")), startedAs("build:cli-notes:1", "s-2"));
const waitsOf = (p: Played) => pending(p.state).flatMap((e) => (e.kind === "wait-for-harness" ? [e] : []));

test("[request.wait/1] two agents reach the plan limit: one wait, and both continue their own session afterwards", () => {
  const p = step(step(twoRun, interrupted("build:service-notes:1", "limit", until)), interrupted("build:cli-notes:1", "limit", until));
  assert.deepEqual(waitsOf(p).map((e) => [e.cause, e.until]), [["limit", until]]);
  assert.deepEqual(snapshot(p.state).wait, { cause: "limit", reason: "Why", until });
  const q = step(p, { kind: "harness-ready", effect: waitsOf(p)[0]!.id });
  assert.deepEqual(pending(q.state).map((e) => e.kind === "run-session" && [e.task, e.resume?.session]), [["service-notes", "s-1"], ["cli-notes", "s-2"]]);
  assert.ok(snapshot(q.state).tasks.slice(0, 2).every((t) => t.attempts === 1));
  assert.equal(snapshot(q.state).wait, null);
});

test("[request.wait/3] no agent starts while Maket waits, and local work continues", () => {
  const p = step(step(twoRun, interrupted("build:service-notes:1", "network")), ended("build:cli-notes:1", "finished", built));
  assert.ok(pending(p.state).some((e) => e.id === "verify:cli-notes:1"));
  const q = step(p, verified("verify:cli-notes:1", { risks: ["money"] }));
  assert.ok(!pending(q.state).some((e) => e.kind === "run-session"));
  assert.equal(phase(playOn(q, happy)), "closed");
  // The sessions that never started keep their ids, and come after the one that was interrupted.
  const ready = step(q, { kind: "harness-ready", effect: waitsOf(q)[0]!.id });
  assert.deepEqual(pending(ready.state).map((e) => e.id), ["build:service-notes:1:r1", "review:cli-notes:1:1", "review:cli-notes:1:2"]);
});

test("of two times the later one counts, also when it comes while Maket waits already", () => {
  const later = "2026-12-27T20:00:00.000Z";
  for (const [first, second] of [[until, later], [later, until]] as const) {
    const p = step(step(twoRun, interrupted("build:service-notes:1", "limit", first)), interrupted("build:cli-notes:1", "limit", second));
    assert.deepEqual([waitsOf(p).length, snapshot(p.state).wait?.until], [1, later]);
  }
});

test("a session that is interrupted by a restart does not start while another one waits", () => {
  const p = step(step(twoRun, interrupted("build:service-notes:1", "limit", until)), interrupted("build:cli-notes:1", "restart"));
  assert.deepEqual(pending(p.state).map((e) => e.kind), ["wait-for-harness"]);
  const q = step(p, { kind: "harness-ready", effect: waitsOf(p)[0]!.id });
  assert.deepEqual(pending(q.state).map((e) => e.kind === "run-session" && e.resume?.session), ["s-1", "s-2"]);
});

test("a harness that fails three times in a row is paused, and the owner is told", () => {
  const p = play((s, e) => (e.kind === "run-session" && e.role === "plan" ? interrupted(e.id, "harness") : happy(s, e)));
  assert.deepEqual(pending(p.state), []);
  assert.deepEqual(notifications(p), ["The agent can't be started. Reason: Why"]);
  assert.deepEqual(openRetries(p).map((i) => [i.id, i.text]), [["harness", "The agent can't be started. Reason: Why"]]);
  assert.equal(requested(p.events).filter((id) => id.startsWith("plan:")).length, 3);
  assert.equal(phase(playOn(step(p, answer("harness", "try again")), happy)), "closed");
});

test("a session that ends in another way begins the count of failures again", () => {
  const harness = (e: string) => interrupted(e, "harness");
  const p = play(but({ "plan:1": harness, "plan:1:r1": harness, "build:cli-notes:1": harness, "build:e2e-notes:1": harness }));
  assert.deepEqual([phase(p), openRetries(p)], ["closed", []]);
});

test("a harness that crashes before its session is saved is paused too, and not started again for ever", () => {
  // The service of notes crashes at each start, and the harness never knows its session afterwards.
  let starts = 0;
  const named = new Set<string>();
  const p = playOn(play(building), (s, e) => {
    if (e.kind !== "run-session" || e.task !== "service-notes") return e.kind === "run-session" ? null : happy(s, e);
    if (e.resume !== undefined) return interrupted(e.id, "lost");
    if (named.has(e.id)) return interrupted(e.id, "harness");
    named.add(e.id);
    starts += 1;
    return startedAs(e.id, `s-${starts}`);
  });
  assert.deepEqual([starts, openRetries(p).map((i) => i.id), taskOf(p, "service-notes").attempts], [3, ["harness"], 1]);
  assert.equal(notifications(p).length, 1);
});

test("each wait for the service that follows another one without a result in between begins with a longer delay", () => {
  const triesOf = (p: Played) => waitsOf(p).map((e) => e.tries);
  const again = (p: Played, id: string, cause: Cause): Played => step(step(p, { kind: "harness-ready", effect: waitsOf(p)[0]!.id }), interrupted(id, cause));
  const first = step(twoRun, interrupted("build:service-notes:1", "network"));
  // The other agent loses the network at the same moment. This is the same wait.
  const both = step(first, interrupted("build:cli-notes:1", "network"));
  const second = again(both, "build:service-notes:1:r1", "network");
  const third = again(second, "build:service-notes:1:r3", "network");
  assert.deepEqual([first, both, second, third].map(triesOf), [[undefined], [undefined], [1], [2]]);
  const works = step(step(third, { kind: "harness-ready", effect: waitsOf(third)[0]!.id }), ended("build:cli-notes:1:r2", "failed"));
  const later = pending(works.state).find((e) => e.kind === "run-session" && e.task === "service-notes")!;
  assert.deepEqual(triesOf(step(works, interrupted(later.id, "network"))), [undefined]);
});

test("a harness that can't be waited for is paused at once, and no attempt is counted", () => {
  const p = play((s, e) => (e.id === "build:cli-notes:1" ? interrupted(e.id, "network") : e.kind === "wait-for-harness" ? failed(e.id, "Not installed") : happy(s, e)));
  assert.deepEqual(openRetries(p).map((i) => i.text), ["The agent can't be started. Reason: Not installed"]);
  const q = playOn(step(p, answer("harness", "try again")), happy);
  assert.deepEqual([phase(q), taskOf(q, "cli-notes").attempts], ["closed", 1]);
});

test("two agents whose harness fails lead to one question, and both continue after the answer", () => {
  const failures = play(but({ "build:service-notes:1": null, "build:cli-notes:1": null, "plan:1": (e) => interrupted(e, "network") }));
  const twice = { "build:service-notes:1:r2": null, "build:cli-notes:1:r3": null };
  const first = playOn(step(failures, interrupted("build:service-notes:1", "harness")), but({ "build:cli-notes:1": null, ...twice }));
  const p = playOn(step(step(first, interrupted("build:cli-notes:1", "harness")), interrupted("build:service-notes:1:r2", "harness")), but({}));
  assert.deepEqual([openRetries(p).map((i) => i.id), notifications(p).length, pending(p.state)], [["harness"], 1, []]);
  const q = step(p, answer("harness", "try again"));
  assert.deepEqual(pending(q.state).map((e) => e.kind === "run-session" && e.task), ["cli-notes", "service-notes"]);
});

const waitsBecause = (p: Played, cause: Cause, reason: string, isConfirmed = true): EventData =>
  ({ kind: "harness-waits", effect: waitsOf(p)[0]!.id, cause, reason, until: null, ...(isConfirmed ? { isConfirmed: true } : {}) } as EventData);
const crashed = step(twoRun, interrupted("build:service-notes:1", "harness"));

test("the owner is told once that the agent can't be started, however often the reason is given", () => {
  const p = step(crashed, waitsBecause(crashed, "harness", "Nobody is signed in."));
  assert.deepEqual(notifications(p), ["Maket waits, because the agent can't be started. It continues by itself when this is solved. Reason: Nobody is signed in."]);
  const q = step(step(p, { kind: "notified", effect: requested(p.events).at(-1)! }), waitsBecause(p, "harness", "It is not installed."));
  // The other agent fails for the same reason, and only joins the wait.
  const r = step(step(q, interrupted("build:cli-notes:1", "harness")), waitsBecause(q, "harness", "Nobody is signed in."));
  assert.equal(notifications(r).length, 1);

  // It is solved. When it happens again later, it is news.
  const ready = step(r, { kind: "harness-ready", effect: waitsOf(r)[0]!.id });
  const again = step(step(ready, ended("build:service-notes:1:r1", "failed")), interrupted("build:cli-notes:1:r2", "harness"));
  assert.equal(notifications(step(again, waitsBecause(again, "harness", "Nobody is signed in."))).length, 2);
});

test("a crash that solves itself, and a wait that ends by itself, are not told", () => {
  // Before the harness was asked, nobody knows whether it can start again.
  const p = step(crashed, waitsBecause(crashed, "harness", "It crashed.", false));
  assert.deepEqual(notifications(step(p, { kind: "harness-ready", effect: waitsOf(p)[0]!.id })), []);
  for (const cause of ["network", "limit", "battery"] as const) assert.deepEqual(notifications(step(crashed, waitsBecause(crashed, cause, "Why"))), [], cause);
});

test("a wait that began for another reason is told when the agent then can't be started", () => {
  const p = step(twoRun, interrupted("build:service-notes:1", "limit", until));
  assert.equal(notifications(step(p, waitsBecause(p, "harness", "Nobody is signed in."))).length, 1);
});

test("nothing is told twice when the owner is asked to try again already", () => {
  // The third failure in a row comes while Maket waits for the second one.
  const one = step(step(crashed, { kind: "harness-ready", effect: waitsOf(crashed)[0]!.id }), interrupted("build:service-notes:1:r1", "harness"));
  const p = step(one, interrupted("build:cli-notes:1", "harness"));
  assert.deepEqual([openRetries(p).map((i) => i.id), waitsOf(p).length, notifications(p).length], [["harness"], 1, 1]);
  assert.equal(notifications(step(p, waitsBecause(p, "harness", "Nobody is signed in."))).length, 1);
});

// The spending limit

const limited: Command = { ...request, limitUsd: 16 } as Command;
const limit = (usd: number | null): Command => ({ kind: "limit-set", usd, by: "owner" });
const budgets = (p: Played) => pending(p.state).map((e) => e.kind === "run-session" && e.budgetUsd);
const cost = (e: string, usd: number, more: object = {}): EventData => ({ ...ended(e, "finished", built), costUsd: usd, ...more } as EventData);
const overBudget = { outcome: "interrupted", result: null, cause: "budget" };
/** One agent used 8 of 16 dollars, and the other one has reached its share of 8. */
const usedUp = (): Played => {
  const both = playOn(step(start, limited), but({ "build:service-notes:1": null, "build:cli-notes:1": (e) => cost(e, 8) }));
  return playOn(step(step(both, startedAs("build:service-notes:1", "s-1")), cost("build:service-notes:1", 8, overBudget)), happy);
};
const spending = (p: Played) => snapshot(p.state).items.filter((i) => i.id === "spending");

test("two agents at once can't pass the limit together", () => {
  const p = playOn(step(start, limited), building);
  assert.deepEqual(budgets(p), [8, 4]);
});

test("without a limit there is no budget", () => assert.deepEqual(budgets(play(building)), [undefined, undefined]));

test("a proposal and a plan may use everything that is left", () => {
  const p = step(start, limited);
  assert.deepEqual(budgets(p), [16]);
  const q = playOn(p, but({ "shape:1:1": (e) => ({ ...happy(snapshot(p.state), pending(p.state)[0]!)!, effect: e, costUsd: 3 } as EventData), "plan:1": null }));
  assert.deepEqual(budgets(q), [13]);
});

test("[request.wait/6] at the limit nothing starts, no attempt is counted, and a higher limit continues the session", () => {
  const p = usedUp();
  assert.deepEqual(spending(p).map((i) => i.answer), [null]);
  assert.deepEqual(snapshot(p.state).cost, { usd: 16, limitUsd: 16 });
  assert.deepEqual(notifications(p), [spending(p)[0]!.text]);
  assert.match(refusals(step(p, limit(10)))[0]!, /already used 16\.00 dollars/);
  assert.match(refusals(step(p, limit(16)))[0]!, /Choose a higher limit/);
  const q = step(p, limit(40));
  const next = pending(q.state).find((e) => e.kind === "run-session" && e.task === "service-notes");
  assert.deepEqual(next?.kind === "run-session" && [next.attempt, next.resume?.session, next.budgetUsd], [1, "s-1", 12]);
  assert.deepEqual(spending(q).map((i) => [i.answer, i.answeredBy]), [["40", "owner"]]);
  assert.equal(phase(playOn(q, happy)), "closed");
});

test("without a limit from now on, the session continues without a budget", () => {
  const q = step(usedUp(), limit(null));
  assert.deepEqual(budgets(q), [undefined]);
  assert.deepEqual([snapshot(q.state).cost, spending(q)[0]!.answer], [{ usd: 16, limitUsd: null }, "none"]);
});

test("a limit that is used up again asks again, and tells the owner again", () => {
  const next = usedUp();
  const q = step(next, limit(40));
  const [session] = pending(q.state);
  const p = playOn(step(q, cost(session!.id, 24, overBudget)), happy);
  assert.deepEqual([spending(p).map((i) => i.answer), notifications(p).length], [[null], 2]);
});

test("the question about the limit is answered only by a limit", () => {
  const p = step(usedUp(), answer("spending", "try again"));
  assert.match(refusals(p)[0]!, /only a new limit/);
  assert.equal(spending(p)[0]!.answer, null);
});

test("a reader may use all that is free, because nothing runs beside it", () => {
  const p = playOn(step(start, limited), but({ "read:1:1": null }));
  assert.deepEqual(budgets(p), [16]);
});

test("the unused share of an agent opens the way for a session that was held", () => {
  // 15.5 of 16 dollars are used or reserved, so the review can't start.
  const p = playOn(step(start, limited), but({
    "build:service-notes:1": null, "build:cli-notes:1": (e) => cost(e, 7.5), "verify:cli-notes:1": (e) => verified(e, { risks: ["money"] }), "review:cli-notes:1:1": null, "review:cli-notes:1:2": null,
  }));
  assert.deepEqual(pending(p.state).map((e) => e.id), ["build:service-notes:1"]);
  assert.deepEqual([count(p, "session-held"), spending(p)], [2, []]);
  const q = step(p, cost("build:service-notes:1", 0.5));
  assert.deepEqual(pending(q.state).flatMap((e) => (e.kind === "run-session" ? [[e.id, e.budgetUsd]] : [])), [["review:cli-notes:1:1", 4], ["review:cli-notes:1:2", 2]]);
});

test("a session that reached its share counts with all of it when the harness gives no cost", () => {
  const p = step(step(step(start, limited), startedAs("shape:1:1", "s-1")), { ...ended("shape:1:1", "interrupted"), cause: "budget" } as EventData);
  assert.deepEqual([snapshot(p.state).cost.usd, spending(p).length], [16, 1]);
});

test("what a stopped agent cost is estimated from its tokens, and is never more than its share", () => {
  const end = (e: string, more: object): EventData => ({ ...ended(e, "stopped"), ...more } as EventData);
  const usd = (p: Played): number => snapshot(p.state).cost.usd;
  // 100 tokens cost 2 dollars so far.
  const p = playOn(step(start, limited), but({ "shape:1:1": (e) => ({ ...ended(e, "finished", proposal), costUsd: 2 } as EventData), "plan:1": null }));
  assert.equal(usd(step(p, end("plan:1", { tokens: 200 }))), 6);
  assert.equal(usd(step(p, end("plan:1", { tokens: 100_000 }))), 16);
  assert.equal(usd(step(p, end("plan:1", { tokens: 200, costUsd: 1 }))), 3, "What the harness says counts");
  // Nobody knows what it used.
  assert.equal(usd(step(p, end("plan:1", { tokens: 0 }))), 16);
  // It could not even start, or Maket was stopped.
  for (const cause of ["harness", "network", "restart"]) assert.equal(usd(step(p, end("plan:1", { tokens: 0, outcome: "interrupted", cause }))), 2, cause);
  assert.equal(usd(step(p, end("plan:1", { tokens: 200, outcome: "interrupted", cause: "limit" }))), 6);
});

test("nothing is estimated without a spending limit, and all of the share counts when no price is known", () => {
  const stopped = (p: Played): number => snapshot(step(p, ended("shape:1:1", "stopped")).state).cost.usd;
  assert.deepEqual([stopped(step(start, request)), stopped(step(start, limited))], [0, 16]);
});

test("a limit is refused when no request is active, and the next request begins at zero", () => {
  assert.match(refusals(step(start, limit(5)))[0]!, /No request is active/);
  const p = playOn(step(start, limited), but({ "plan:1": (e) => ({ ...ended(e, "finished", { tasks }), costUsd: 2 } as EventData) }));
  assert.equal(phase(p), "closed");
  assert.match(refusals(step(p, limit(50)))[0]!, /No request is active/);
  assert.deepEqual(snapshot(step(p, { ...request, change: "c2" } as EventData).state).cost, { usd: 0, limitUsd: null });
});

// Questions of the owner

const sessions = (p: Played): string[] => pending(p.state).flatMap((e) => (e.kind === "run-session" ? [e.id] : []));
const questions = (p: Played) => snapshot(p.state).ownerQuestions;
/** The owner asked about proposal 1, and one agent answers. */
const asked = (text = "Why two parts?"): Played => step(play(asks), questionTo(1, text));
const says = (e: string, text = "Because of the request."): EventData => ended(e, "finished", { answer: text });
const approves = decision(1, { answers: { storage: "In memory" }, verdict: "approved" });
const wantsLess = decision(1, { answers: { storage: "In memory" }, verdict: "changes-requested", text: "Use one part." });

test("[request.ask/1] a question starts one agent, and the proposal still waits", () => {
  const p = asked();
  assert.deepEqual(sessions(p), ["answer:c1:1:1"]);
  assert.deepEqual(effect(p.events, "answer:c1:1:1"), { id: "answer:c1:1:1", kind: "run-session", role: "answer", task: null, attempt: 1, notes: [] });
  assert.deepEqual([phase(p), snapshot(p.state).proposal!.number, snapshot(p.state).proposal!.step], ["waiting-for-owner", 1, "ready"]);
  assert.deepEqual(questions(p), [{ number: 1, proposal: 1, text: "Why two parts?", state: "open", answer: null }]);
  const q = step(p, says("answer:c1:1:1"));
  assert.deepEqual(questions(q), [{ number: 1, proposal: 1, text: "Why two parts?", state: "answered", answer: "Because of the request." }]);
  assert.deepEqual([phase(q), pending(q.state), snapshot(q.state).items], ["waiting-for-owner", [], snapshot(play(asks).state).items]);
  assert.deepEqual(sessions(step(q, questionTo(1, "And why not one?"))), ["answer:c1:2:1"]);
});

test("[request.ask/2] the owner decides while an agent answers: the request goes on, and the late answer is kept", () => {
  const p = playOn(step(asked(), approves), but({ "answer:c1:1:1": null, "plan:1": null }));
  assert.deepEqual([phase(p), sessions(p), questions(p)[0]!.state], ["planning", ["answer:c1:1:1", "plan:1"], "open"]);
  const q = step(p, says("answer:c1:1:1"));
  assert.deepEqual([phase(q), sessions(q), questions(q)[0]!.state, questions(q)[0]!.answer], ["planning", ["plan:1"], "answered", "Because of the request."]);
  assert.equal(phase(playOn(q, happy)), "closed");
});

test("a held answer is dropped when the owner decides", () => {
  for (const [decides, next] of [[approves, "commit-proposal:1:1"], [wantsLess, "shape:2:1"]] as const) {
    const held = step(asked(), interrupted("answer:c1:1:1", "network"));
    assert.deepEqual([held.state.held.length, questions(held)[0]!.state], [1, "open"]);
    const ready = step(step(held, decides), { kind: "harness-ready", effect: "wait:answer:c1:1:1" });
    assert.deepEqual([ready.state.held, questions(ready)[0]!.state, pending(ready.state).map((e) => e.id).filter((id) => !id.startsWith("notify"))[0]?.replace(/:r\d+$/, "")], [[], "failed", next]);
  }
});

test("an interrupted answer waits, and continues while the proposal waits", () => {
  const p = step(step(step(asked(), startedAs("answer:c1:1:1", "s-1")), interrupted("answer:c1:1:1", "network")), { kind: "harness-ready", effect: "wait:answer:c1:1:1" });
  const [next] = pending(p.state).filter((e) => e.kind === "run-session");
  assert.deepEqual([next!.id, next!.kind === "run-session" && next!.resume], ["answer:c1:1:1:r1", { session: "s-1", because: "interrupted" }]);
  assert.equal(questions(step(p, says("answer:c1:1:1:r1")))[0]!.state, "answered");
});

test("an answer that is interrupted after the decision does not start again", () => {
  const p = step(playOn(step(asked(), approves), but({ "answer:c1:1:1": null, "plan:1": null })), interrupted("answer:c1:1:1", "network"));
  assert.deepEqual([p.state.held, sessions(p), waitsOf(p), questions(p)[0]!.state], [[], ["plan:1"], [], "failed"]);
  const q = step(playOn(step(asked(), approves), but({ "answer:c1:1:1": null, "plan:1": null })), ended("answer:c1:1:1", "failed"));
  assert.deepEqual([sessions(q), questions(q)[0]!.state], [["plan:1"], "failed"]);
});

test("an answer that arrives during the next request changes nothing there", () => {
  const closed = playOn(step(asked(), approves), but({ "answer:c1:1:1": null }));
  assert.deepEqual([phase(closed), sessions(closed)], ["closed", ["answer:c1:1:1"]]);
  const next = step(closed, { ...request, change: "c2", limitUsd: 16 } as EventData);
  assert.deepEqual(questions(next), []);
  for (const fact of [{ ...says("answer:c1:1:1"), costUsd: 3 } as EventData, ended("answer:c1:1:1", "failed"), interrupted("answer:c1:1:1", "network"), failed("answer:c1:1:1", "x")]) {
    const p = step(next, fact);
    assert.deepEqual(sessions(p), ["shape:1:1"]);
    assert.deepEqual({ ...snapshot(p.state) }, { ...snapshot(next.state) });
    assert.deepEqual([p.state.held, waitsOf(p)], [[], []]);
  }
});

test("[request.ask/3] after 3 sessions without a result the question has failed, and the proposal waits", () => {
  const p = playOn(asked(), (s, e) => (e.kind === "run-session" && e.role === "answer" ? ended(e.id, "failed") : happy(s, e)));
  assert.deepEqual(requested(p.events).filter((id) => id.startsWith("answer")), ["answer:c1:1:1", "answer:c1:1:2", "answer:c1:1:3"]);
  assert.deepEqual([phase(p), questions(p)[0]!.state, questions(p)[0]!.answer], ["waiting-for-owner", "failed", null]);
  // The owner can ask again.
  assert.deepEqual(sessions(step(p, questionTo(1, "Why two parts?"))), ["answer:c1:2:1"]);
  const other = playOn(asked(), (_, e) => (e.kind === "run-session" ? ended(e.id, "finished", { answer: " " }) : null));
  assert.equal(questions(other)[0]!.state, "failed", "An empty answer is no answer");
});

test("each reason for which a question is refused", () => {
  const waiting = play(asks);
  const rows: [Played, Command, string][] = [
    [step(start, request), questionTo(1, "Why?"), "No proposal waits for a decision."],
    [step(waiting, approves), questionTo(1, "Why?"), "No proposal waits for a decision."],
    [waiting, questionTo(1, "Why?", "c0"), "This question is for another request."],
    [waiting, questionTo(2, "Why?"), "Proposal 2 does not wait for a decision. Proposal 1 does."],
    [waiting, questionTo(1, " \n"), "Write what you want to know."],
    [asked(), questionTo(1, "Why?"), "An agent still answers your last question."],
  ];
  for (const [p, question, reason] of rows) {
    const q = step(p, question);
    assert.deepEqual(refusals(q), [reason]);
    assert.deepEqual([questions(q), sessions(q)], [questions(p), sessions(p)], reason);
  }
});

test("the next proposal is written with the questions and answers in view", () => {
  const p = step(step(step(asked(), says("answer:c1:1:1")), questionTo(1, "Can it be one?")), wantsLess);
  assert.deepEqual(notesOf(p, "shape:2:1"), [
    "Proposal 1, question: Where should notes be stored?\nAnswer: In memory", "Proposal 1, requested changes: Use one part.",
    "The owner asked about proposal 1: Why two parts?\nAnswer: Because of the request.\nThis was only a question, and no request for a change.",
  ]);
});

test("a question gets half of what is left", () => {
  const p = playOn(step(start, { ...request, limitUsd: 10 } as EventData), but({
    "shape:1:1": (e) => ({ ...ended(e, "finished", proposal), costUsd: 2 } as EventData), "check-proposal:1:1": (e) => checked(e, { changes, items: [question, approval] }),
  }));
  assert.deepEqual(budgets(step(p, questionTo(1, "Why?"))), [4]);
});

test("a notification that fails changes nothing", () => {
  const p = play((s, e) => (e.kind === "notify" ? failed(e.id, "No browser") : happy(s, e)));
  assert.deepEqual([phase(p), pending(p.state)], ["closed", []]);
});

test("a repeated fact changes nothing", () => {
  const before = play(but({ "prepare:e2e-notes:1": null }));
  const merged = before.events.find((e) => e.kind === "task-merged")!;
  const state = apply(before.state, 999, merged);
  assert.deepEqual(decide(state, merged), { events: [], effects: [] });
  assert.deepEqual(snapshot(state), snapshot(before.state));
});

test("a fact that does not fit its effect is ignored, and the effect stays pending", () => {
  const p = step(step(start, request), { kind: "task-merged", effect: "shape:1:1", commit: "x" });
  assert.deepEqual(pending(p.state).map((e) => e.id), ["shape:1:1"]);
});

test("the snapshot adds up tokens for each role and task", () => {
  const { tokens } = snapshot(play(interruptOnce("build:cli-notes:1")).state);
  assert.deepEqual(tokens.find((t) => t.role === "build" && t.task === "cli-notes"), { role: "build", task: "cli-notes", tokens: 200 });
  assert.deepEqual(tokens.find((t) => t.role === "shape"), { role: "shape", task: null, tokens: 100 });
});

test("the snapshot remembers when somebody last looked", () => {
  const p = step(play(but({ "check-proposal:1:1": (e) => checked(e, { changes }) })), { kind: "viewer-looked", by: "owner" });
  assert.equal(snapshot(p.state).lookedAt, p.events.length);
  assert.ok(snapshot(p.state).structure[0]!.seq < p.events.length);
  assert.equal(p.events[snapshot(p.state).structure[0]!.seq - 1]!.kind, "structure-changed");
});

// One decision with all answers

const decided = (o: Parameters<typeof decision>[1], n = 1): Played => step(play(asks), decision(n, o));

test("[request.decide/3] a decision that approves with the recommended answer commits the proposal, and is kept", () => {
  const p = decided({ answers: { storage: "In memory" }, verdict: "approved" });
  assert.deepEqual(pending(p.state).map((e) => e.id), ["commit-proposal:1:1"]);
  assert.deepEqual(snapshot(p.state).decisions, [{
    proposal: 1, open: [], verdict: "approved", text: null, hadApproval: true,
    answers: [{ question: "storage", text: "Where should notes be stored?", choice: "In memory", isRecommended: true }],
  }]);
});
test("[request.decide/4] another answer starts the next proposal and tells the agent", () => {
  const p = decided({ answers: { storage: "In a file" } });
  assert.deepEqual(pending(p.state).map((e) => e.id), ["shape:2:1"]);
  assert.deepEqual(notesOf(p, "shape:2:1"), ["Proposal 1, question: Where should notes be stored?\nAnswer: In a file"]);
  assert.equal(snapshot(p.state).round, 2);
  assert.deepEqual(snapshot(p.state).items, []);
});
test("[request.decide/5] requested changes start the next proposal, also with an open question", () => {
  const p = decided({ verdict: "changes-requested", text: "Use one part." });
  assert.deepEqual(notesOf(p, "shape:2:1"), ["Proposal 1, requested changes: Use one part."]);
  assert.deepEqual(snapshot(p.state).decisions[0]!.open, ["storage"]);
});
test("a wrong decision is refused with a reason, and changes nothing", () => {
  const memoryAnswer = { storage: "In memory" };
  const cases: [number, Parameters<typeof decision>[1], RegExp][] = [
    [2, { answers: memoryAnswer, verdict: "approved" }, /Proposal 2 does not wait for a decision\. Proposal 1 does\./],
    [1, { answers: { ...memoryAnswer, other: "yes" }, verdict: "approved" }, /asks no question other/],
    [1, { answers: { storage: "On paper" } }, /"On paper".*In memory, In a file/],
    [1, { verdict: "approved" }, /question storage has no answer/],
    [1, { answers: { storage: "In a file" }, verdict: "approved" }, /written for the answer "In memory"/],
    [1, { answers: memoryAnswer, verdict: "changes-requested", text: " \n" }, /what should change/],
    [1, { answers: memoryAnswer }, /approve the proposal, or request changes/],
  ];
  for (const [n, o, reason] of cases) {
    const p = decided(o, n);
    assert.match(refusals(p)[0] ?? "", reason);
    assert.deepEqual([phase(p), snapshot(p.state).decisions, pending(p.state)], ["waiting-for-owner", [], []]);
  }
});
test("a decision about another request is refused, also when the number of the proposal fits", () => {
  const p = decided({ request: "c0", answers: { storage: "In memory" }, verdict: "approved" });
  assert.match(refusals(p)[0] ?? "", /^This decision is for another request/);
  assert.deepEqual([phase(p), snapshot(p.state).decisions, pending(p.state)], ["waiting-for-owner", [], []]);
});
test("no proposal waits: a decision is refused", () => {
  for (const p of [start, step(start, request), play(happy)]) assert.match(refusals(step(p, decision(1, { verdict: "approved" })))[0]!, /No proposal waits for a decision/);
});
test("single answers of an old log lead to a decision too", () => {
  const p = step(step(play(asks), answer("question:storage", "In memory")), answer("approval:structure", "change it"));
  assert.deepEqual(snapshot(p.state).decisions, [{
    proposal: 1, open: [], verdict: "changes-requested", text: null, hadApproval: true,
    answers: [{ question: "storage", text: "Where should notes be stored?", choice: "In memory", isRecommended: true }],
  }]);
  assert.deepEqual(notesOf(p, "shape:2:1"), [
    "Proposal 1, question: Where should notes be stored?\nAnswer: In memory", "Proposal 1, requested changes: The owner did not write what should change.",
  ]);
});
test("a decision replaces a single answer that was given before", () => {
  const p = step(step(play(asks), answer("question:storage", "In a file")), decision(1, { answers: { storage: "In memory" }, verdict: "approved" }));
  assert.deepEqual(snapshot(p.state).decisions[0]!.answers.map((a) => a.choice), ["In memory"]);
  assert.deepEqual(pending(p.state).map((e) => e.id), ["commit-proposal:1:1"]);
});
test("each decision stays in the notes of all later proposals, before the problems of the last attempt", () => {
  const p = playOn(decided({ answers: { storage: "In a file" } }), but({ "check-proposal:2:1": (e) => checked(e, { changes, items: [approval] }) }));
  assert.deepEqual(snapshot(p.state).proposal, { number: 2, changes, items: ["approval:structure"], unclear: [], step: "ready", decisions: [] });
  const third = playOn(step(p, decision(2, { verdict: "changes-requested", text: "Use one part." })), but({ "check-proposal:3:1": (e) => checked(e, { problems: badly }), "shape:3:2": null }));
  assert.deepEqual(notesOf(third, "shape:3:2"), [
    "Proposal 1, question: Where should notes be stored?\nAnswer: In a file", "Proposal 2, requested changes: Use one part.", "cli-notes: The test failed",
  ]);
});
test("a question with a kept answer does not wait, and can't be answered again", () => {
  const kept: NewItem = { ...question, blocks: false, kept: "In a file" };
  const p = playOn(decided({ answers: { storage: "In a file" } }), but({ "check-proposal:2:1": (e) => checked(e, { changes, items: [kept, approval] }) }));
  assert.deepEqual(snapshot(p.state).items.map((i) => i.answer), ["In a file", null]);
  assert.match(refusals(step(p, decision(2, { answers: { storage: "In memory" }, verdict: "approved" })))[0]!, /asks no question storage/);
  assert.deepEqual(pending(step(p, decision(2, { verdict: "approved" })).state).map((e) => e.id), ["commit-proposal:2:1"]);
});
test("the next request starts without the decisions of the one before", () => {
  const p = step(playOn(decided({ answers: { storage: "In memory" }, verdict: "approved" }), happy), { ...request, change: "c2" } as EventData);
  assert.deepEqual([snapshot(p.state).decisions, snapshot(p.state).round, snapshot(p.state).proposal], [[], 1, null]);
});

// What the owner reads

test("a temporary solution leaves the list when a later request replaces it", () => {
  const standIn: StandIn = { id: "memory-store", title: "Notes are stored in memory", effect: "They are lost.", behaviours: ["notes.add/1"], insteadOf: "a file store", todo: "Write a file store" };
  const first = play(but({ "verify:service-notes:1": (e) => verified(e, { standIns: [standIn] }) }));
  assert.deepEqual(snapshot(first.state).items.map((i) => i.text), ["Temporary solution: Notes are stored in memory. To replace it: Write a file store"]);
  const replaces = (e: string): EventData => ({ ...(verified(e, {}) as Extract<EventData, { kind: "task-verified" }>), replaced: ["memory-store"] });
  const second = step(first, { ...request, change: "c2" } as EventData);
  const listOf = (p: Played) => [snapshot(p.state).standIns.map((s) => s.id), snapshot(p.state).items.filter((i) => i.kind === "stand-in").map((i) => i.id)];

  const waits = playOn(second, but({ "verify:service-notes:1": replaces, "merge:service-notes:1": null }));
  assert.deepEqual(listOf(waits), [["memory-store"], ["stand-in:memory-store"]]);
  assert.deepEqual(listOf(playOn(waits, happy)), [[], []]);
  // The attempt that would replace it is not merged, and the next one replaces nothing.
  const refused = playOn(waits, but({ "merge:service-notes:1": (e) => ({ kind: "merge-refused", effect: e, problems: badly }) }));
  assert.deepEqual([phase(refused), ...listOf(refused)], ["closed", ["memory-store"], ["stand-in:memory-store"]]);
});

test("a request that stops says where and why", () => {
  const fails = (kind: string): Facts => (s, e) => (e.kind === kind || (e.kind === "run-session" && e.role === kind) ? failed(e.id, "The disk is full") : happy(s, e));
  for (const [kind, where, problem, text] of [
    ["shape", "proposal", "Proposal, attempt 3: The disk is full", /because the agent could not write a valid proposal in 3 attempts\./],
    ["check-proposal", "proposal", "Proposal, attempt 3: The disk is full", /a valid proposal/],
    ["commit-proposal", "description", "Description, attempt 3: The disk is full", /because Maket could not save the description in 3 attempts\./],
    ["plan", "plan", "Plan, attempt 3: The disk is full", /because the agent could not write a valid plan in 3 attempts\./],
  ] as const) {
    const p = play(fails(kind));
    assert.deepEqual([phase(p), snapshot(p.state).stopped], ["stopped", { step: where, problems: [problem] }], kind);
    assert.match(notifications(p).at(-1)!, text);
    assert.doesNotMatch(notifications(p).join("\n") + problem, /shape|:\d/);
    assert.equal(snapshot(step(p, { ...request, change: "c2" } as EventData).state).stopped, null);
  }
});

test("a failure of an effect is named in words, and never with the id of the effect", () => {
  const crash = (e: string) => failed(e, "It crashed");
  const cases: [string, string, string][] = [
    ["shape:1:1", "shape:1:2", "Proposal, attempt 1"], ["check-plan:1", "plan:2", "Plan, attempt 1"],
    ["prepare:cli-notes:1", "build:cli-notes:2", "Task cli-notes, attempt 1"], ["build:cli-notes:1", "build:cli-notes:2", "Task cli-notes, attempt 1"],
    ["verify:cli-notes:1", "build:cli-notes:2", "Task cli-notes, attempt 1"], ["merge:cli-notes:1", "build:cli-notes:2", "Task cli-notes, attempt 1"],
  ];
  for (const [id, next, name] of cases) assert.deepEqual(notesOf(play((s, e) => (e.id === id ? crash(id) : risky(s, e))), next), [`${name}: It crashed`]);
});

test("the notifications use the terms of the Build Dashboard", () => {
  assert.deepEqual(notifications(play(asks)), ["Maket waits for your decision on proposal 1."]);
  assert.deepEqual(notifications(play(happy)), ["The request is complete. The result is in the main branch."]);
  assert.deepEqual(notifications(play(alwaysFail("cli-notes"))), ['The task "cli-notes" failed 3 times. Maket does not try it again.\n- cli-notes: The test failed']);
});

test("the snapshot says which tasks a task needs", () => {
  assert.deepEqual(taskOf(play(happy), "e2e-notes").needs, ["service-notes", "cli-notes"]);
});
