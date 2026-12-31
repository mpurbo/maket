import assert from "node:assert/strict";
import { test } from "node:test";
import { costText, coverageCounts, coverageText, healthRows, SAYS, signInText, timeText, waitText, whenText } from "../public/words.js";

const NOW = new Date(2026, 11, 27, 10, 0);
const local = (...parts) => new Date(...parts).toISOString();
const minutes = (worked, stoodStill) => ({ workedMs: worked * 60_000, stoodStillMs: stoodStill * 60_000 });
const wait = (until) => ({ text: "Maket waits.", until });

test("a cost is about what list prices say", () => {
  const cost = (limitUsd, isPlan) => costText({ usd: 3.2, limitUsd, isPlan });
  assert.deepEqual([cost(null, false), cost(20, false), cost(20, true), cost(null, true)], [
    "Cost: about 3.20 dollars", "Cost: about 3.20 of 20.00 dollars", "Cost: about 3.20 of 20.00 dollars", "Cost: about 3.20 dollars at list prices, covered by your plan",
  ]);
});

test("a proposal says how much of the source document it includes, and what else must be read", () => {
  const groups = (included, others) => ({ included: Array(included).fill({}), later: Array(others).fill({}), dropped: [], notRequired: [] });
  assert.deepEqual(coverageText({ included: Array(6).fill({}), later: [{}, {}], dropped: [{}], notRequired: [{}] }), {
    title: "Your source document: 6 of 10 entries are in this proposal", hint: "Read the other 4 before you approve. If one is in the wrong group, request changes.",
  });
  assert.deepEqual(coverageText(groups(1, 1)), { title: "Your source document: 1 of 2 entries is in this proposal", hint: "Read the other one before you approve. If it is in the wrong group, request changes." });
  assert.deepEqual(coverageText(groups(1, 0)), { title: "Your source document: 1 of 1 entry is in this proposal", hint: null });
});

test("the coverage page counts what happened to the entries", () => {
  const rows = (...statuses) => statuses.map((status) => ({ status }));
  assert.equal(coverageCounts(rows("Complete", "Rule", "Planned", "Later", "Later", "Dropped", "Not a requirement")), "3 in the description, 2 later, 1 dropped, 1 not a requirement.");
  assert.equal(coverageCounts(rows("Not a requirement", "Not a requirement")), "0 in the description, 2 not requirements.");
});

test("the two extra answers have the words of the run health", () => {
  assert.deepEqual(SAYS, { "not-needed": "You didn't need to tell me", "should-have-told": "You should have told me" });
});

test("a time is given in hours and minutes", () => {
  assert.deepEqual([minutes(0, 0), minutes(1, 0), minutes(59, 1), minutes(61, 120), minutes(1500, 0)].map(timeText), [
    "Time: worked for less than a minute", "Time: worked for 1 minute", "Time: worked for 59 minutes, stood still for 1 minute", "Time: worked for 1 hour 1 minute, stood still for 2 hours", "Time: worked for 25 hours",
  ]);
});

test("the end of a wait is given in the time of this computer, with the day when it is another one", () => {
  assert.equal(waitText(wait(null), NOW), "Maket waits.");
  assert.equal(waitText(wait(local(2026, 11, 27, 14, 5)), NOW), "Maket waits. This is expected at 14:05.");
  assert.equal(waitText(wait(local(2026, 11, 28, 9, 30)), NOW), "Maket waits. This is expected on 28 December at 09:30.");
  // The next try comes soon, so an earlier time says nothing.
  assert.equal(waitText(wait(local(2026, 11, 27, 9, 59)), NOW), "Maket waits.");
});

test("the end of the sign-in is shown only when it is soon", () => {
  const endsAt = local(2027, 0, 2, 9, 0);
  assert.equal(signInText({ endsAt, isSoon: true }), "The sign-in of the agent ends on 2 January 2027. Sign in again in the account where Maket runs.");
  assert.deepEqual([signInText({ endsAt, isSoon: false }), signInText(null)], [null, null]);
});

test("an entry of the conversation has its day only when the entry before it has another one", () => {
  const [first, second, next] = [local(2026, 11, 30, 10, 2), local(2026, 11, 30, 23, 59), local(2026, 11, 31, 9, 5)];
  assert.deepEqual([whenText(first, null), whenText(second, first), whenText(next, second)], ["30 December, 10:02", "23:59", "31 December, 09:05"]);
});

const MINUTE = 60_000;
const health = (o = {}) => ({
  requests: 2, mergedTasks: 3, firstTime: 2, tokensPerMergedTask: 84_000.4, workedMsPerMergedTask: 25 * MINUTE,
  tokensByRole: { shape: 31_000, read: 9_000, plan: 14_000, build: 172_000, review: 26_000, answer: 1_200, guide: 22_000 },
  workedMs: 75 * MINUTE, stoodStillMs: 20 * MINUTE, waitingForOwnerMs: 5 * MINUTE, reviews: { all: 4, refused: 1, findings: [] }, ...o,
});
const valuesOf = (rows) => Object.fromEntries(rows.map((r) => [r.name, r.value]));

test("each number of the run health has a name, a value and a sentence", () => {
  const rows = healthRows(health());
  assert.deepEqual(valuesOf(rows), {
    "Requests": "2", "Merged tasks": "3", "Merged at the first attempt": "2 of 3", "Tokens for each merged task": "84,000", "Time for each merged task": "25 minutes",
    "Maket worked": "1 hour 15 minutes", "Maket stood still": "20 minutes", "Maket waited for you": "5 minutes",
    "Tokens: Proposal": "31,000", "Tokens: Reader check": "9,000", "Tokens: Plan": "14,000", "Tokens: Build": "172,000", "Tokens: Review": "26,000", "Tokens: Answers": "1,200", "Tokens: Guide": "22,000",
    "Reviews": "4", "Reviews that refused a task": "1",
  });
  for (const { name, text } of rows) assert.match(text, /^[A-Z].*\.$/, name);
});

test("a number that needs a merged task is not known before the first one", () => {
  const values = valuesOf(healthRows(health({ mergedTasks: 0, firstTime: 0, tokensPerMergedTask: null, workedMsPerMergedTask: null, stoodStillMs: 0 })));
  assert.deepEqual([values["Merged at the first attempt"], values["Tokens for each merged task"], values["Time for each merged task"], values["Maket stood still"]],
    ["Not known yet", "Not known yet", "Not known yet", "0 minutes"]);
  assert.equal(valuesOf(healthRows(health({ workedMs: 5000 })))["Maket worked"], "Less than a minute");
});
