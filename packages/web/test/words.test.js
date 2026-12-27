import assert from "node:assert/strict";
import { test } from "node:test";
import { costText, signInText, timeText, waitText } from "../public/words.js";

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
