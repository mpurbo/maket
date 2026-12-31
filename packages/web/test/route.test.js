import assert from "node:assert/strict";
import { test } from "node:test";
import { draftKeys, readDraft, readField, routeOf, sentKeys, writeText } from "../public/route.js";

test("an address leads to the Build Dashboard, a page, the run health or nothing", () => {
  for (const hash of ["", "#", "#/"]) assert.deepEqual(routeOf(hash), { view: "dashboard" }, hash);
  assert.deepEqual(routeOf("#/feature/notes.add"), { view: "page", id: "feature:notes.add" });
  assert.deepEqual(routeOf("#/contract/notes-api"), { view: "page", id: "contract:notes-api" });
  assert.deepEqual(routeOf("#/part/a%20b"), { view: "page", id: "part:a b" });
  assert.deepEqual(routeOf("#/overview"), { view: "page", id: "overview" });
  assert.deepEqual(routeOf("#/health"), { view: "health" });
  assert.deepEqual(routeOf("#/conversation"), { view: "conversation" });
  assert.deepEqual(routeOf("#/coverage"), { view: "coverage" });
  assert.deepEqual(routeOf("#/guide"), { view: "guide" });
  for (const hash of ["#/feature/", "#/feature", "#/x/y", "#/feature/a/b", "#/feature/%zz", "#/overview/x", "#/health/", "#/conversation/x", "#/coverage/x", "#/guide/x", "#title", "#/__proto__/x"]) assert.deepEqual(routeOf(hash), { view: "nothing" }, hash);
});

test("the answers belong to a proposal, and the text to the request", () => {
  const [one, two, other] = [draftKeys("r1", 1), draftKeys("r1", 2), draftKeys("r2", 1)];
  assert.equal(one.text, two.text);
  assert.notEqual(one.answers, two.answers);
  assert.equal(new Set([one.text, one.answers, two.answers, other.text, other.answers]).size, 5);
});

test("a half-typed text is there at the next proposal, with the number of the first one", () => {
  const typed = writeText(readDraft(null, null, 1, {}), "Use one part", 1);
  const later = readDraft(null, JSON.stringify({ text: typed.text, writtenFor: typed.writtenFor, isAsking: true }), 2, { storage: "In memory" });
  assert.deepEqual(later, { answers: { storage: "In memory" }, text: "Use one part", writtenFor: 1, isAsking: true });
  // More words for proposal 2 do not change where the text began. An empty field does.
  assert.equal(writeText(later, "Use one part.", 2).writtenFor, 1);
  assert.equal(writeText(writeText(later, "", 2), "Another text", 2).writtenFor, 2);
});

test("an empty text field does not stay open at the next proposal, and stored values that can't be read are left out", () => {
  const open = JSON.stringify({ text: "", writtenFor: 1, isAsking: true });
  assert.deepEqual([readDraft(null, open, 1, {}).isAsking, readDraft(null, open, 2, {}).isAsking], [true, false]);
  for (const broken of ["{", "null", "1", "[]"]) assert.deepEqual(readDraft(broken, broken, 2, { a: "b" }), { answers: { a: "b" }, text: "", writtenFor: 2, isAsking: false }, broken);
  assert.deepEqual(readDraft('{"a":"c"}', null, 1, { a: "b" }).answers, { a: "c" });
});

test("a question has a draft of its own, which belongs to the request", () => {
  const keys = draftKeys("r1", 2);
  assert.equal(keys.question, "maket:r1:question");
  assert.equal(new Set(Object.values(keys)).size, 3);
});

test("an approval deletes both drafts", () => {
  const keys = draftKeys("r1", 1);
  const sent = (verdict) => sentKeys(keys, { verdict });
  assert.deepEqual(sent("approved"), [keys.answers, keys.text, keys.question]);
  // The agent has received the text of a change. A question that was not sent stays for the next proposal.
  assert.deepEqual(sent("changes-requested"), [keys.answers, keys.text]);
  assert.deepEqual(sent(null), [keys.answers]);
});

test("a half-typed question is kept when the answer to another one arrives", () => {
  const typed = { ...writeText(readField(null, 1), "Why a serv", 1), isAsking: true };
  assert.deepEqual(readField(JSON.stringify(typed), 1), { text: "Why a serv", writtenFor: 1, isAsking: true });
  // Also at the next proposal, with the number of the one that it was written for.
  assert.deepEqual(readField(JSON.stringify(typed), 2), { text: "Why a serv", writtenFor: 1, isAsking: true });
});
