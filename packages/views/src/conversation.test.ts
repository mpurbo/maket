import assert from "node:assert/strict";
import { test } from "node:test";
import { ConversationViewSchema } from "@maket/contracts";
import type { Covered, Event, EventData, NewItem, OwnerQuestion, PageChange, Snapshot } from "@maket/contracts";
import { conversation } from "./conversation.ts";
import { answered, approval, coverage, decided, inPhase, log, ownerQuestion, question, requirements, task, waitsFor } from "./fixture.ts";

const REQUEST = "Save notes\n\n- `add` saves a note.\n  It prints an id.";
const request: EventData = { kind: "change-requested", change: "c1", text: REQUEST, by: "owner" };
const phase = (name: NonNullable<Snapshot["change"]>["phase"]): EventData => ({ kind: "phase-changed", phase: name });
const session = (role: "shape" | "read" | "answer", id: string): EventData => ({ kind: "effect-requested", request: { id, kind: "run-session", role, task: null, attempt: 1, notes: [] } });
const page = (path: string, title: string) => ({ path, text: `---\ntitle: ${title}\n---\n\nText\n` });
const files = [page("features/notes/list.md", "'List: all'"), page("system.md", "Notes")];
const checks = (id: string): EventData => ({ kind: "effect-requested", request: { id, kind: "check-proposal", result: { files, questions: [] } } });
const asNew = ({ answer: _answer, answeredBy: _by, ...item }: typeof question): NewItem => item;
const pages: PageChange[] = [{ kind: "Overview", title: "Notes", mark: "Changed" }, { kind: "Part", title: "Notes service", mark: "New" }, { kind: "Part", title: "Command line tool", mark: "New" }];
const checked = (effect: string, o: Partial<Extract<EventData, { kind: "proposal-checked" }>> = {}): EventData => ({ kind: "proposal-checked", effect, problems: [], changes: [], items: [], pages: [], ...o });
const ended = (effect: string, result: unknown): EventData => ({ kind: "session-ended", effect, outcome: "finished", result, reason: null, tokens: 1 });
const commits: EventData = { kind: "effect-requested", request: { id: "commit-proposal:2:1", kind: "commit-proposal", result: { files, questions: [] } } };
const sends = (proposal: number, verdict: "approved" | "changes-requested" | null, text: string | null = null): EventData => ({ kind: "decision-sent", request: "c1", proposal, answers: {}, verdict, text, by: "owner" });
const asks = (text: string): EventData => ({ kind: "question-asked", request: "c1", proposal: 1, text, by: "owner" });

/** One event in each minute. An event with a cause is [data, cause]. */
const minutes = (...events: (EventData | [EventData, number])[]): Event[] =>
  log(...events.map((e, i): [number, number | null, EventData] => (Array.isArray(e) ? [i * 60, e[1], e[0]] : [i * 60, null, e])));
const at = (minute: number): string => new Date(Date.parse("2026-12-24T10:00:00.000Z") + minute * 60_000).toISOString();

const firstProposal = [request, phase("shaping"), session("shape", "shape:1:1"), checks("check-proposal:1:1"), checked("check-proposal:1:1", { pages, items: [asNew(question), asNew(approval)] }), phase("waiting-for-owner")];
const talk = minutes(
  ...firstProposal, asks("Why?"), session("answer", "answer:c1:1:1"), ended("answer:c1:1:1", {}),
  sends(1, "changes-requested", "Use one part."), phase("shaping"), checks("check-proposal:2:1"),
  checked("check-proposal:2:1", { items: [{ ...asNew(question), blocks: false, kept: "In memory" }, asNew(approval)] }), phase("waiting-for-owner"), sends(2, "approved"), commits, phase("planning"), phase("closed"),
);
const decisions = [decided({ answers: [answered("In memory", true)], verdict: "changes-requested", text: "Use one part." }), decided({ proposal: 2, verdict: "approved" })];
const state = inPhase("closed", { change: { id: "c1", text: REQUEST, phase: "closed" }, round: 2, decisions, ownerQuestions: [ownerQuestion()], tasks: [task("a", [], "merged")] });
const waiting = (o: Partial<Snapshot> = {}): Snapshot => waitsFor([question, approval], [], { change: { id: "c1", text: REQUEST, phase: "waiting-for-owner" }, ...o });
/** The entries, with each note as the words that a person reads. */
const entriesOf = (events: Event[], s: Snapshot) => conversation(events, s, "Notes")!.entries.map((e) => ({ ...e, notes: e.notes.map((line) => line.map((piece) => piece.text).join("")) }));
const plain = (text: string) => ({ kind: "paragraph", text: [{ text, look: "plain", to: null }] });

test("[request.ask/6] the whole conversation, in order", () => {
  const view = conversation(talk, state, "Notes")!;
  assert.deepEqual(view.entries.map((e) => [e.who, e.title]), [
    ["You", "Request"], ["Agent", "Proposal 1"], ["You", "Question about proposal 1"], ["Agent", "Answer"], ["You", "Changes requested"],
    ["Agent", "Proposal 2"], ["You", "Approved"], ["Maket", "Complete"],
  ]);
  assert.deepEqual(view.entries.map((e) => e.at), [0, 5, 6, 8, 9, 13, 14, 17].map(at));
  assert.deepEqual([view.kind, view.project, view.request, view.canDecide], ["Conversation", "Notes", { id: "c1", title: "Save notes" }, false]);
  assert.deepEqual(ConversationViewSchema.parse(view), view);
});

test("each entry says what was sent, changed or asked", () => {
  const [sent, first, asked, reply, changes, second, approved, complete] = entriesOf(talk, state);
  const nothing = { items: [], notes: [], more: null };
  assert.deepEqual(sent, { at: at(0), who: "You", title: "Request", ...nothing, text: [plain("Save notes")], more: { label: "Show the full request", text: REQUEST } });
  assert.deepEqual([first!.items, first!.notes], [["1 changed overview: Notes", "2 new parts: Notes service, Command line tool", "The agent asks: Where should notes be stored?"], []]);
  assert.deepEqual([asked!.text, reply!.text, reply!.notes], [[plain("Why two parts?")], [plain("The request asks for it.")], ["Proposal 1 stayed the same."]]);
  assert.deepEqual([changes!.items, changes!.text], [["Where should notes be stored? In memory"], [plain("Use one part.")]]);
  assert.deepEqual([second!.text, second!.items], [[plain("It replaces proposal 1. Your answer “In memory” is kept.")], []]);
  assert.deepEqual([approved!.items, approved!.text], [["You approved proposal 2."], []]);
  assert.deepEqual(complete!.text, [plain("All tasks are built and tested, and the result is in the main branch.")]);
});

test("the request names its source document", () => {
  const source = (n: number) => ({ name: "a.md", text: "", entries: Array.from({ length: n }, (_, i) => ({ number: i + 1, text: "x", under: [] })) });
  const noted = (n: number) => entriesOf(minutes(request), inPhase("shaping", { source: source(n) }))[0]!.notes;
  assert.deepEqual([noted(1), noted(10)], [["With the source document a.md, which has 1 entry."], ["With the source document a.md, which has 10 entries."]]);
  const [line] = conversation(minutes(request), inPhase("shaping", { source: source(1) }), "Notes")!.entries[0]!.notes;
  assert.deepEqual(line!.filter((piece) => piece.to !== null), [{ text: "a.md", look: "plain", to: "#/coverage" }]);
});

test("a proposal for a document says what it does with the entries", () => {
  const items = (coverage: Covered[]) => entriesOf(minutes(request, phase("shaping"), { kind: "effect-requested", request: { id: "check-proposal:1:1", kind: "check-proposal", result: { files, questions: [], coverage } } },
    checked("check-proposal:1:1", { pages: pages.slice(0, 1), items: [asNew(question)] }), phase("waiting-for-owner")), waiting({ source: requirements, coverage }))[1]!.items;
  assert.deepEqual(items(coverage), ["1 changed overview: Notes", "Your source document: 6 entries in the proposal, 2 later, 1 dropped, 1 not a requirement", "The agent asks: Where should notes be stored?"]);
  assert.equal(items([coverage[0]!, coverage[9]!, coverage[9]!])[1], "Your source document: 1 entry in the proposal, 2 not requirements");
  assert.equal(items([coverage[8]!])[1], "Your source document: no entry in the proposal, 1 dropped");
});

test("answers without an approval are an entry too", () => {
  const events = minutes(...firstProposal, sends(1, null), phase("shaping"));
  const s = inPhase("shaping", { round: 2, decisions: [decided({ answers: [answered("In a file", false)] })] });
  assert.deepEqual(entriesOf(events, s).at(-1), { at: at(6), who: "You", title: "Answers", text: [], items: ["Where should notes be stored? In a file"], notes: [], more: null });
});

test("a proposal that is not shown yet is no entry, and one that needs no decision is one when it is accepted", () => {
  const events = [request, phase("shaping"), checks("check-proposal:1:1"), checked("check-proposal:1:1", { pages }), session("read", "read:1:1")];
  assert.deepEqual(entriesOf(minutes(...events), inPhase("shaping")).map((e) => e.title), ["Request"]);
  assert.deepEqual(entriesOf(minutes(...events, commits), inPhase("shaping")).map((e) => [e.title, e.at]), [["Request", at(0)], ["Proposal 1", at(5)]]);
});

const unclear = { answers: [{ page: "system.md", question: "What?", answer: null }, { page: "system.md", question: "Who?", answer: "A person." }], unclear: [{ page: "features/notes/list.md", sentence: "It seals.", why: "What?" }] };
const read = [...firstProposal.slice(0, 5), session("read", "read:1:1"), ended("read:1:1", unclear), session("shape", "shape:1:2")];

test("a rewrite that failed is told, and the version before it is shown", () => {
  const events = minutes(...read, checks("check-proposal:1:2"), checked("check-proposal:1:2", { problems: [{ where: "a", what: "b" }], pages: [] }), session("shape", "shape:1:3"), ended("shape:1:3", null), phase("waiting-for-owner"));
  const [, first, ...others] = entriesOf(events, waiting());
  assert.deepEqual(others, []);
  assert.equal(first!.items.length, 3);
  assert.deepEqual(first!.notes, ["Maket asked for a clearer text of “Notes” and “List: all”, but the new text had problems, so you see the text from before."]);
});

test("a rewrite that worked is told, and only its version is shown", () => {
  const events = minutes(...read, checks("check-proposal:1:2"), checked("check-proposal:1:2", { pages: pages.slice(1, 2) }), session("read", "read:1:2"), ended("read:1:2", unclear), phase("waiting-for-owner"));
  const [, first, ...others] = entriesOf(events, waiting());
  assert.deepEqual([first!.items, first!.notes, others], [["1 new part: Notes service"], ["An agent read the pages, and Maket asked for a clearer text."], []]);
});

test("a question without an answer has the text of its state", () => {
  const events = minutes(...firstProposal, asks("Why?"), session("answer", "answer:c1:1:1"));
  const answerIn = (q: Partial<OwnerQuestion>, s: (o: Partial<Snapshot>) => Snapshot = waiting) => entriesOf(events, s({ ownerQuestions: [ownerQuestion({ answer: null, ...q })] })).at(-1)!;
  assert.deepEqual([answerIn({ state: "open" }).title, answerIn({ state: "open" }).notes], ["Answer", ["An agent writes the answer. You can already decide, or wait for it."]]);
  assert.deepEqual(answerIn({ state: "failed" }).notes, ["No agent could answer this. You can ask again."]);
  // After the decision, the person can neither decide nor ask about this proposal.
  const later = (o: Partial<Snapshot>): Snapshot => inPhase("planning", o);
  assert.deepEqual([answerIn({ state: "open" }, later).notes, answerIn({ state: "failed" }, later).notes], [["An agent writes the answer."], ["No agent could answer this."]]);
});

test("the conversation begins with the last request that was accepted", () => {
  assert.equal(conversation([], inPhase("closed", { change: null }), "Notes"), null);
  const other: EventData = { kind: "change-requested", change: "c2", text: "Another one", by: "owner" };
  const refused: EventData = { kind: "command-refused", reason: "Another request is active." };
  const events = minutes(request, phase("closed"), { ...request, change: "c3", text: "One line" } as EventData, other, [refused, 4], phase("shaping"));
  assert.deepEqual(entriesOf(events, inPhase("shaping", { change: { id: "c3", text: "One line", phase: "shaping" } })), [{ at: at(2), who: "You", title: "Request", text: [plain("One line")], items: [], notes: [], more: null }]);
});

test("refused commands are left out", () => {
  const events = minutes(...firstProposal, asks("Why?"), [{ kind: "command-refused", reason: "x" }, 7], sends(2, "approved"), [{ kind: "command-refused", reason: "x" }, 9], asks("And now?"));
  const s = waiting({ ownerQuestions: [ownerQuestion({ text: "And now?", state: "open", answer: null })] });
  const entries = entriesOf(events, s);
  assert.deepEqual([entries.map((e) => e.title), entries[2]!.at], [["Request", "Proposal 1", "Question about proposal 1", "Answer"], at(10)]);
  assert.equal(conversation(events, s, "Notes")!.canDecide, true);
});

test("text of the owner that looks like a link or HTML stays as it is", () => {
  const text = "[x](javascript:alert(1)) <b>\n\n  # Title";
  const events = minutes(...firstProposal, asks(text));
  const entry = entriesOf(events, waiting({ ownerQuestions: [ownerQuestion({ text })] }))[2]!;
  assert.deepEqual(entry.text, [plain("[x](javascript:alert(1)) <b>"), plain("  # Title")]);
});

test("a request that stopped says where, with the problems of the last attempt", () => {
  const events = minutes(request, phase("shaping"), phase("stopped"));
  const last = entriesOf(events, inPhase("stopped", { stopped: { step: "proposal", problems: ["a: b"] } })).at(-1)!;
  assert.deepEqual([last.who, last.title, last.text, last.items], ["Maket", "Stopped", [plain("The agent could not write a valid proposal in 3 attempts.")], ["a: b"]]);
});
