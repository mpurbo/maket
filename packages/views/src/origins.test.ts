import assert from "node:assert/strict";
import { test } from "node:test";
import { DashboardSchema } from "@maket/contracts";
import type { ProposedDecision, Snapshot, StructuralChange, TextBlock } from "@maket/contracts";
import { dashboard } from "./dashboard.ts";
import { answered, approval, decided, example, inPhase, inputOf, notes, proposalOf, proposedDecision, question, retry, task, waitsFor } from "./fixture.ts";
import { subjects } from "./origins.ts";

const text = (words: string): TextBlock[] => [{ kind: "paragraph", text: [{ text: words, look: "plain", to: null }] }];
const page = (id: string, title = id) => ({ id, title, body: "Because." });

/** The approval of a proposal with one decision of this origin. */
const shownAs = (d: Partial<ProposedDecision>, o: Partial<Snapshot> = {}, items = [question, approval]) => {
  const decision = proposedDecision(d);
  const changes: StructuralChange[] = [{ kind: "decision-changed", id: decision.id, breaks: false }];
  const s = waitsFor(items, changes, o);
  const snapshot = { ...s, proposal: { ...s.proposal!, decisions: [decision] } };
  return dashboard(inputOf({ main: null, shown: { ...notes, decisions: [page(decision.id, decision.title)] }, snapshot })).decision!.approval!.decisions[0]!;
};

const AGENT = "Where it comes from: the agent decided this itself.";

test("[request.decide/10] each origin as a sentence", () => {
  const fromAnswer: Partial<ProposedDecision> = { from: "answer", question: "storage" };
  assert.equal(shownAs({ from: "request" }).origin, "Where it comes from: your request.");
  assert.equal(shownAs(fromAnswer).origin, "Where it comes from: the recommended answer to “Where should notes be stored?”.");
  const kept = { ...question, blocks: false, kept: "In a file", answer: "In a file" };
  const o = { round: 2, decisions: [decided({ answers: [answered("In a file", false)] })] };
  assert.equal(shownAs(fromAnswer, o, [kept, approval]).origin, "Where it comes from: your answer “In a file” to “Where should notes be stored?”.");
  // The next proposal does not ask the question again.
  assert.equal(shownAs(fromAnswer, o, [approval]).origin, "Where it comes from: your answer “In a file” to “Where should notes be stored?”.");
  assert.equal(shownAs({}).origin, AGENT);
});

test("a decision without an origin, or from an answer to a question that nobody asked, counts as one of the agent", () => {
  for (const d of [{ from: "answer" as const, question: "colour" }, { from: "answer" as const, question: null }]) assert.equal(shownAs(d).origin, AGENT);
  const changes: StructuralChange[] = [{ kind: "decision-changed", id: "local", breaks: false }];
  // A log of milestone 3a does not say where a decision comes from.
  const old = dashboard(inputOf({ main: null, shown: { ...notes, decisions: [page("local")] }, snapshot: waitsFor([approval], changes) })).decision!.approval!.decisions[0]!;
  assert.equal(old.origin, AGENT);
  assert.equal(old.subject?.about, "proposal:1:decision:local");
});

test("only a decision that the agent made itself can be one that the owner should have been told, and a removed one has no origin", () => {
  assert.deepEqual(shownAs({}).subject, { about: "proposal:1:decision:local", says: "should-have-told", text: "Decision: Use one computer", isOn: false });
  assert.equal(shownAs({ from: "request" }).subject, null);
  assert.equal(shownAs({ from: "answer", question: "storage" }).subject, null);
  const removes = waitsFor([approval], [{ kind: "decision-changed", id: "old", breaks: false }]);
  const [removed] = dashboard(inputOf({ main: { ...notes, decisions: [page("old")] }, snapshot: removes })).decision!.approval!.decisions;
  assert.deepEqual([removed!.mark, removed!.origin, removed!.subject], ["Removed", null, null]);
});

const memory = proposedDecision({ id: "notes-in-memory", title: "Keep the notes in the memory of the service", from: "answer", question: "storage" });
const local = proposedDecision({ id: "one-computer", title: "Use the service on one computer only", text: "The request names no other computer." });
const service = { ...task("service-notes", [], "merged"), title: "Save and list notes in the service", decisions: [{ what: "The ids of notes are 1, 2, 3 and so on.", why: "The examples of the contract use these ids." }] };

test("the example: what agents decided themselves is listed, and a decision from an answer is not", () => {
  for (const phase of ["building", "closed"] as const) {
    const d = dashboard(inputOf({ main: example, shown: example, snapshot: inPhase(phase, { decided: [memory, local], decisions: [decided({ answers: [answered("In memory", true)] })], tasks: [service, task("cli-notes", [], "merged")] }) }));
    assert.deepEqual(d.decidedAlone, [
      {
        title: "Use the service on one computer only", why: text("The request names no other computer."), who: "Decided in proposal 1",
        subject: { about: "proposal:1:decision:one-computer", says: "should-have-told", text: "Decision: Use the service on one computer only", isOn: false },
      },
      {
        title: "The ids of notes are 1, 2, 3 and so on.", why: text("The examples of the contract use these ids."), who: "Decided by the agent of “Save and list notes in the service”",
        subject: { about: "task:service-notes:1:0", says: "should-have-told", text: "Decision: The ids of notes are 1, 2, 3 and so on.", isOn: false },
      },
    ]);
    assert.deepEqual(DashboardSchema.parse(d), d);
  }
});

test("the decisions of a proposal that waits stand in the approval only", () => {
  const s = waitsFor([approval]);
  assert.deepEqual(dashboard(inputOf({ snapshot: { ...s, proposal: proposalOf({ items: [approval.id], decisions: [local] }) } })).decidedAlone, []);
});

test("a decision of a failed attempt is not shown after the next one, and one of a task that failed is not shown at all", () => {
  const titles = (t: Snapshot["tasks"][number]) => dashboard(inputOf({ snapshot: inPhase("building", { tasks: [t] }) })).decidedAlone.map((d) => [d.title, d.subject.about]);
  assert.deepEqual(titles({ ...service, attempts: 2, decisions: [{ what: "Second", why: "" }] }), [["Second", "task:service-notes:2:0"]]);
  assert.deepEqual(titles({ ...service, status: "set-aside" }), []);
});

test("everything that has an extra answer is a subject, and knows whether it was given", () => {
  const s = waitsFor([question, approval], [{ kind: "decision-changed", id: "local", breaks: false }], { feedback: [{ about: "proposal:1:question:storage", says: "not-needed", text: "Question: Where should notes be stored?" }] });
  const waiting = dashboard(inputOf({ main: null, shown: { ...notes, decisions: [page("local", "Use one computer")] }, snapshot: s }));
  assert.deepEqual(subjects(waiting), [
    { about: "proposal:1:question:storage", says: "not-needed", text: "Question: Where should notes be stored?", isOn: true },
    { about: "proposal:1:approval", says: "not-needed", text: "Approval of proposal 1", isOn: false },
    { about: "proposal:1:decision:local", says: "should-have-told", text: "Decision: Use one computer", isOn: false },
  ]);
  assert.deepEqual(waiting.decision!.questions[0]!.subject, subjects(waiting)[0]);

  const stuck = dashboard(inputOf({ snapshot: inPhase("building", { tasks: [service], items: [retry("harness", "The agent can't be started.")] }) }));
  assert.deepEqual(subjects(stuck).map((x) => [x.about, x.says, x.text]), [
    ["retry:harness", "not-needed", "The agent can't be started"], ["task:service-notes:1:0", "should-have-told", "Decision: The ids of notes are 1, 2, 3 and so on."],
  ]);
  assert.deepEqual(subjects(dashboard(inputOf({ snapshot: inPhase("shaping") }))), []);
});
