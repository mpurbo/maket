import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description, OwnerDecision, StructuralChange } from "@maket/contracts";
import { answered, approval, contract, decided, inPhase, notes, ownerQuestion, part, question, refusedEnd, waitsFor } from "./fixture.ts";
import { decisionView } from "./decision.ts";

const view = (s: Parameters<typeof decisionView>[0]["snapshot"], shown: Description = notes, main: Description | null = notes) => decisionView({ main, shown, snapshot: s, required: [], warnings: [], isSimulated: false });

test("no proposal waits: there is no decision", () => {
  for (const s of [inPhase("shaping"), inPhase("building"), refusedEnd("a: b"), waitsFor([{ ...approval, answer: "approve" }])]) assert.equal(view(s), null);
});

test("a question brings its choices with their effects, and nothing is selected", () => {
  const d = view(waitsFor([question, approval]))!;
  assert.deepEqual([d.request, d.proposal, d.count, d.reason, d.kept], ["c1", 1, 2, null, []]);
  assert.deepEqual(d.questions, [{
    id: "storage", text: "Where should notes be stored?", again: null, selected: null,
    choices: [{ name: "In memory", effect: "They are lost.", isRecommended: true }, { name: "In a file", effect: "They are kept.", isRecommended: false }],
    subject: { about: "proposal:1:question:storage", says: "not-needed", text: "Question: Where should notes be stored?", isOn: false },
  }]);
});

test("a question of milestone 1 has no effects, and its single answer is selected", () => {
  const { effects: _effects, ...old } = question;
  const [q] = view(waitsFor([{ ...old, answer: "In a file" }, approval]))!.questions;
  assert.deepEqual([q!.selected, q!.choices.map((c) => c.effect)], ["In a file", [null, null]]);
});

test("only questions wait: there is no approval", () => {
  const d = view(waitsFor([question]))!;
  assert.deepEqual([d.count, d.approval], [1, null]);
});

test("a later proposal says why it exists", () => {
  const reason = (...decisions: OwnerDecision[]) => view(waitsFor([approval], [], { round: decisions.length + 1, decisions }))!.reason;
  const color = { question: "color", text: "Which color?", choice: "Blue", isRecommended: false };
  assert.equal(reason(decided({ answers: [answered("In a file", false)] })), "Proposal 2 replaces proposal 1. You answered “In a file”, so the agent wrote a new proposal.");
  assert.equal(reason(decided({ answers: [answered("In a file", false), color] })), "Proposal 2 replaces proposal 1. You answered “In a file” and “Blue”, so the agent wrote a new proposal.");
  assert.equal(reason(decided({ answers: [answered("In memory", true), color] })), "Proposal 2 replaces proposal 1. You answered “Blue”, so the agent wrote a new proposal.");
  assert.equal(reason(decided(), decided({ proposal: 2, answers: [color], verdict: "changes-requested", text: "Use one part." })), "Proposal 3 replaces proposal 2. You requested changes: “Use one part.”");
  assert.equal(reason(decided({ verdict: "changes-requested" })), "Proposal 2 replaces proposal 1. You requested changes.");
});

test("a kept answer is shown and not asked, and a question that is asked again says why", () => {
  const kept = { ...question, blocks: false, kept: "In a file", answer: "In a file" };
  const again = { ...question, id: "question:color", text: "Which color?", again: "You did not answer it for proposal 1." };
  const d = view(waitsFor([kept, again, approval], [], { round: 2, decisions: [decided()] }))!;
  assert.deepEqual([d.count, d.kept, d.questions.map((q) => [q.id, q.again])], [2, [{ question: "Where should notes be stored?", choice: "In a file" }], [["color", "You did not answer it for proposal 1."]]]);
});

test("the counts name each kind of change once", () => {
  const change = (kind: StructuralChange["kind"], id: string): StructuralChange => ({ kind, id, breaks: false });
  const counts = (...changes: StructuralChange[]) => view(waitsFor([approval], changes))!.approval!.counts;
  assert.equal(counts(change("part-added", "cli"), change("part-added", "service"), change("contract-added", "notes-api")), "2 new parts, 1 new contract");
  assert.equal(counts(change("decision-changed", "0001"), change("contract-removed", "a"), change("part-removed", "b"), change("contract-changed", "c"), change("contract-changed", "d")),
    "2 changed contracts, 1 removed part, 1 removed contract, 1 changed decision");
  assert.equal(counts(), "The structure does not change. An approval is needed, because you sent an earlier proposal back.");
});

test("[request.decide/9] a decision is shown with its title, what happens to it, and its text with links and code", () => {
  const page = (id: string, body: string) => ({ id, title: `Decision ${id}`, body });
  const plain = (text: string) => ({ text, look: "plain" as const, to: null });
  const paragraph = (...text: object[]) => ({ kind: "paragraph", text });
  const main: Description = { ...notes, decisions: [page("1", "Old"), page("2", "Gone")] };
  const shown: Description = { ...notes, decisions: [page("1", "\nThe [service](../parts/service/part.md) uses `fs`.\n"), page("3", "Added")] };
  const changes: StructuralChange[] = ["1", "2", "3"].map((id) => ({ kind: "decision-changed", id, breaks: false }));
  const { decisions, counts } = view(waitsFor([approval], changes), shown, main)!.approval!;
  assert.deepEqual(decisions.map(({ title, mark, text }) => ({ title, mark, text })), [
    { title: "Decision 1", mark: "Changed", text: [paragraph(plain("The "), { text: "service", look: "plain", to: "#/part/service" }, plain(" uses "), { text: "fs", look: "code", to: null }, plain("."))] },
    { title: "Decision 2", mark: "Removed", text: [paragraph(plain("The proposal removes this decision. It says now:")), paragraph(plain("Gone"))] },
    { title: "Decision 3", mark: "New", text: [paragraph(plain("Added"))] },
  ]);
  assert.equal(counts, "1 new decision, 1 changed decision, 1 removed decision");
  assert.equal(view(waitsFor([approval], changes.slice(2)), shown, null)!.approval!.counts, "1 new decision");
});

test("a contract that breaks its users is named with the titles of its users in main", () => {
  const main: Description = { ...notes, parts: [part("cli"), part("web"), part("backend"), part("service", "backend")], contracts: [contract({ consumers: ["cli", "web"] }), contract({ id: "public", title: "Public API", consumers: [] })] };
  const changes: StructuralChange[] = [
    { kind: "contract-changed", id: "notes-api", breaks: true }, { kind: "contract-removed", id: "public", breaks: true }, { kind: "part-removed", id: "web", breaks: true }, { kind: "contract-changed", id: "other", breaks: false },
  ];
  assert.deepEqual(view(waitsFor([approval], changes), notes, main)!.approval!.breaks, [
    { contract: "Notes API", users: ["The cli", "The web"] }, { contract: "Public API", users: ["External system"] },
  ]);
});

test("the questions of the owner are there for this proposal only, the oldest first", () => {
  const ownerQuestions = [
    ownerQuestion(), ownerQuestion({ number: 2, proposal: 2, text: "Why a service?", answer: "The request says so.\n\nSee `system.md`." }),
    ownerQuestion({ number: 3, proposal: 2, text: "Why?", state: "failed", answer: null }), ownerQuestion({ number: 4, proposal: 2, text: "And now?", state: "open", answer: null }),
  ];
  const plain = (text: string) => ({ text, look: "plain", to: null });
  assert.deepEqual(view(waitsFor([approval], [], { round: 2, decisions: [decided()], ownerQuestions }))!.asked, [
    { number: 2, text: "Why a service?", state: "answered", answer: [{ kind: "paragraph", text: [plain("The request says so.")] }, { kind: "paragraph", text: [plain("See "), { text: "system.md", look: "code", to: null }, plain(".")] }] },
    { number: 3, text: "Why?", state: "failed", answer: null }, { number: 4, text: "And now?", state: "open", answer: null },
  ]);
  assert.deepEqual(view(waitsFor([approval]))!.asked, []);
});
