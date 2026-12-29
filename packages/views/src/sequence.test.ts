import assert from "node:assert/strict";
import { test } from "node:test";
import { SequenceViewSchema } from "@maket/contracts";
import type { SequenceStep } from "@maket/contracts";
import { getProposal, titleOfPart } from "./fixture.ts";
import { sequence } from "./sequence.ts";

const page = "features/requests/proposal.md";
const view = sequence(getProposal, null, titleOfPart, page);

test("the columns have the order with the shortest arrows", () =>
  assert.deepEqual(view.lanes.map((l) => l.title), ["You", "Build Dashboard", "Server", "Runner", "Agent", "Description"]));

test("who is not a part of the project is marked", () =>
  assert.deepEqual(view.lanes.filter((l) => l.isOutside).map((l) => l.title), ["You", "Agent"]));

test("a row that goes back has no number, and names the number of its target", () =>
  assert.deepEqual(view.rows.filter((r) => r.back !== null).map((r) => [r.number, r.back]), [[null, 3]]));

test("the numbers count only the rows with an arrow", () => {
  assert.deepEqual(view.rows.map((r) => r.number), [1, 2, 3, 4, 5, 6, null, 7, 8, 9]);
  assert.deepEqual([view.rows[0]!.from, view.rows[0]!.to, view.rows[6]!.from], [0, 2, null]);
  assert.deepEqual(SequenceViewSchema.parse(view), view);
});

test("the text is read as Markdown, also the earlier one, and removed steps are named", () => {
  const now = { ...getProposal, list: getProposal.list.filter((s) => s.id !== "give").map((s) => (s.id === "send" ? { ...s, text: "You send it." } : s)) };
  const { rows, removed } = sequence(now, getProposal, titleOfPart, page);
  assert.deepEqual(view.rows[0]!.text, [{ text: "You send the request, with the command ", look: "plain", to: null }, { text: "request", look: "code", to: null }, { text: ".", look: "plain", to: null }]);
  assert.deepEqual([rows[0]!.mark, rows[0]!.before], ["Changed", view.rows[0]!.text]);
  assert.deepEqual(rows.slice(1).map((r) => r.mark), rows.slice(1).map(() => null));
  assert.deepEqual(removed, [[{ text: "The server gives the request to the runner.", look: "plain", to: null }]]);
});

test("30 steps between 9 names are placed in less than 100 milliseconds, in the order of their first appearance", () => {
  const names = Array.from({ length: 9 }, (_, i) => `p${i}`);
  const list = Array.from({ length: 30 }, (_, i): SequenceStep => ({ id: `s${i}`, from: names[i % 9]!, to: names[(i * 4 + 1) % 9]!, text: "It acts." }));
  const from = performance.now();
  const { lanes } = sequence({ diagram: "sequence", outside: [], list }, null, (id) => id, page);
  assert.ok(performance.now() - from < 100);
  assert.deepEqual(lanes.map((l) => l.title), [...new Set(list.flatMap((s) => [s.from!, s.to!]))]);
});

test("steps that can't be drawn give no error", () => {
  const { rows, lanes } = sequence({ diagram: "sequence", outside: [], list: [{ id: "a", back: "nothing", text: "A" }, { id: "b", from: "cli", text: "B" }] }, null, (id) => id, page);
  assert.deepEqual([lanes, rows.map((r) => [r.from, r.to, r.back])], [[{ title: "cli", isOutside: false }], [[null, null, null], [0, null, null]]]);
});
