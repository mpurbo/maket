import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { createAwake } from "./awake.ts";

test("time asleep does not count", async () => {
  let clock = 0;
  const slept: number[][] = [];
  const awake = createAwake({ now: () => clock, tickMs: 1, gapMs: 100, onSleep: (from, until) => slept.push([from, until]) });
  let isOver = false;
  const over = awake.wait(50, new AbortController().signal).then(() => { isOver = true; });
  clock += 10_000; // The lid was closed.
  await pause(20);
  assert.equal(isOver, false);
  assert.deepEqual(slept, [[0, 10_000]]);
  const move = setInterval(() => { clock += 10; }, 1);
  await over;
  clearInterval(move);
  awake.stop();
});

test("a wait ends with its signal, and a clock that is set back does no harm", async () => {
  let clock = 1000;
  const awake = createAwake({ now: () => clock, tickMs: 1, onSleep: () => assert.fail("Nobody slept") });
  const end = new AbortController();
  const aborted = assert.rejects(awake.wait(50, end.signal), { name: "AbortError" });
  end.abort();
  await aborted;
  await assert.rejects(awake.wait(50, end.signal), { name: "AbortError" });
  clock = 0;
  const over = awake.wait(5, new AbortController().signal);
  await pause(10);
  const move = setInterval(() => { clock += 1; }, 1);
  await over;
  clearInterval(move);
  awake.stop();
});
