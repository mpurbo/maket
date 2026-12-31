import assert from "node:assert/strict";
import { test } from "node:test";
import { actionsOf, changesBody, feedbackBody, firstButton, limitBody, questionBody, situationOf } from "../public/decision.js";

// The button is not active yet, but the person must know what it will do.
const FIRST = "Answer the question above first. With the recommended answer, this button sends it and starts the plan and the build. With another answer, the agent writes a new proposal.";
const OR_CHANGES = FIRST.replace("With another answer,", "With another answer, it changes to “Send answer”, and");
const FIRST_ALL = "Answer all questions above first. With the recommended answers, this button sends them and starts the plan and the build. With other answers, the agent writes a new proposal.";
const OR_ALL_CHANGES = FIRST_ALL.replace("With other answers,", "With other answers, it changes to “Send answers”, and");

const storage = { id: "storage", choices: [{ name: "In memory", isRecommended: true }, { name: "In a file", isRecommended: false }] };
const size = { id: "size", choices: [{ name: "80", isRecommended: false }, { name: "200", isRecommended: true }] };
const decision = (questions, hasApproval = true) => ({ request: "r7", proposal: 3, questions, approval: hasApproval ? { counts: "1 new part" } : null });

const BUILD = "Maket then plans, builds and tests, and merges the result into the main branch.";
const NEXT = "The agent writes a new proposal. Nothing is built before you approve it.";
const NEXT_QUESTIONS = "The agent writes a new proposal. Maket asks you again only if it changes the structure or has a new question.";

// what waits, the selected answers -> label, effect, and the verdict that is sent. A button that is not active sends nothing.
const rows = [
  ["a question without an answer", decision([storage]), {}, "Approve", OR_CHANGES, undefined],
  ["two questions, one without an answer", decision([storage, size]), { storage: "In a file" }, "Approve", OR_ALL_CHANGES, undefined],
  ["only a question, without an answer", decision([storage], false), {}, "Send answer", FIRST, undefined],
  ["only two questions, one without an answer", decision([storage, size], false), { size: "200" }, "Send answers", FIRST_ALL, undefined],
  ["an approval without a question", decision([]), {}, "Approve", `Sends your approval. ${BUILD}`, "approved"],
  ["an approval and the recommended answer", decision([storage]), { storage: "In memory" }, "Approve", `Sends your answer and your approval. ${BUILD}`, "approved"],
  ["an approval and two recommended answers", decision([storage, size]), { storage: "In memory", size: "200" }, "Approve", `Sends your answers and your approval. ${BUILD}`, "approved"],
  ["an approval and another answer", decision([storage]), { storage: "In a file" }, "Send answer", NEXT, null],
  ["an approval, one of two answers is another", decision([storage, size]), { storage: "In memory", size: "80" }, "Send answers", NEXT, null],
  ["only a question, with the recommended answer", decision([storage], false), { storage: "In memory" }, "Send answer", `Sends your answer. ${BUILD}`, null],
  ["only two questions, with the recommended answers", decision([storage, size], false), { storage: "In memory", size: "200" }, "Send answers", `Sends your answers. ${BUILD}`, null],
  ["only a question, with another answer", decision([storage], false), { storage: "In a file" }, "Send answer", NEXT_QUESTIONS, null],
  ["only two questions, one with another answer", decision([storage, size], false), { storage: "In a file", size: "200" }, "Send answers", NEXT_QUESTIONS, null],
];

for (const [name, waits, answers, label, effect, verdict] of rows) {
  test(`the first button for ${name}`, () => {
    const { notice, ...button } = firstButton(waits, answers);
    const isActive = verdict !== undefined;
    assert.deepEqual(button, { label, isActive, effect, body: isActive ? { request: "r7", proposal: 3, answers, verdict, text: null } : null });
    assert.equal(notice !== null, effect === NEXT);
  });
}

test("an approval with another answer says for which answer the structure was proposed", () => {
  assert.equal(
    firstButton(decision([storage]), { storage: "In a file" }).notice,
    "This structure was proposed for the answer “In memory”. With “In a file”, the agent writes a new proposal, and you approve that one.",
  );
  assert.equal(
    firstButton(decision([storage, size]), { storage: "In a file", size: "200" }).notice,
    "This structure was proposed for the answers “In memory” and “200”. With “In a file” and “200”, the agent writes a new proposal, and you approve that one.",
  );
});

test("an answer that is not one of the choices, or belongs to no question, does not count", () => {
  assert.equal(firstButton(decision([storage]), { storage: "On paper" }).isActive, false);
  assert.deepEqual(firstButton(decision([storage]), { storage: "In memory", color: "Blue" }).body.answers, { storage: "In memory" });
});

test("requested changes hold the text unchanged and only the questions that have an answer", () => {
  const text = "  Use \"SQLite\", not $HOME.\n<b>Please</b> ";
  assert.deepEqual(changesBody(decision([storage, size]), { size: "80", color: "Blue" }, text), { request: "r7", proposal: 3, answers: { size: "80" }, verdict: "changes-requested", text });
});

test("requested changes without a text can't be sent", () => {
  for (const text of ["", "  \n\t "]) assert.equal(changesBody(decision([storage]), { storage: "In memory" }, text), null);
});

test("a refusal belongs to one situation: another request, proposal or need for action is another situation", () => {
  const dashboard = (o) => ({ request: { id: "r7", now: "Maket waits." }, decision: { proposal: 2 }, retries: [], ...o });
  const now = situationOf(dashboard({}));
  assert.equal(situationOf(dashboard({ request: { id: "r7", now: "Other words." } })), now);
  for (const other of [{ request: { id: "r8" } }, { request: null }, { decision: { proposal: 3 } }, { decision: null }, { retries: [{ item: "close:1" }] }]) {
    assert.notEqual(situationOf(dashboard(other)), now, JSON.stringify(other));
  }
  const [one, two] = [["missing:a"], ["missing:a", "missing:b"]].map((items) => situationOf(dashboard({ retries: items.map((item) => ({ item })) })));
  assert.notEqual(one, two);
});

test("a proposal keeps its buttons while an agent that answers a question waits for the owner", () => {
  const waits = decision([storage]);
  const raise = { usedUsd: 0.96, limitUsd: 1, proposedUsd: 2 };
  const retry = { item: "harness" };
  assert.deepEqual(actionsOf({ decision: waits, retries: [], raise }), { decides: true, repairs: true });
  assert.deepEqual(actionsOf({ decision: waits, retries: [retry], raise: null }), { decides: true, repairs: true });
  assert.deepEqual(actionsOf({ decision: waits, retries: [], raise: null }), { decides: true, repairs: false });
  assert.deepEqual(actionsOf({ decision: null, retries: [retry], raise: null }), { decides: false, repairs: true });
  assert.deepEqual(actionsOf({ decision: null, retries: [], raise: null }), { decides: false, repairs: false });
});

test("a new limit is a number above what was used", () => {
  const raise = { usedUsd: 15.8, limitUsd: 16, proposedUsd: 32 };
  assert.deepEqual([limitBody(raise, "32"), limitBody(raise, " 20.5 ")], [{ usd: 32 }, { usd: 20.5 }]);
  for (const text of ["", "  ", "ten", "-3", "15.8", "0", "1e999"]) assert.equal(limitBody(raise, text), null, text);
});

test("a question is sent as it was typed, and not while an agent still answers the last one", () => {
  const waits = { ...decision([storage]), asked: [{ number: 1, state: "answered" }] };
  assert.deepEqual(questionBody(waits, " Why?\n"), { request: "r7", proposal: 3, text: " Why?\n" });
  assert.equal(questionBody(waits, " \n"), null);
  assert.equal(questionBody({ ...waits, asked: [...waits.asked, { number: 2, state: "open" }] }, "Why?"), null);
});

test("a refusal of a question is out of date when the answer to the last one arrives", () => {
  const at = (state) => situationOf({ request: { id: "r7" }, decision: { proposal: 3, asked: [{ number: 1, state }] }, retries: [], raise: null });
  assert.notEqual(at("open"), at("answered"));
});

test("an extra answer sends what it is about, and the same button takes it back", () => {
  const subject = { about: "proposal:1:approval", says: "not-needed", text: "Approval of proposal 1", isOn: false };
  assert.deepEqual(feedbackBody("r1", subject), { request: "r1", about: "proposal:1:approval", says: "not-needed", isOn: true });
  assert.deepEqual(feedbackBody("r1", { ...subject, isOn: true }), { request: "r1", about: "proposal:1:approval", says: "not-needed", isOn: false });
});
