import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import type { Checks } from "@maket/contracts";
import { inTurns } from "./turns.ts";

const input = (command: string) => ({ dir: "/", command, timeLimitMs: 1000 });

test("two checks never run at the same time, also when the first one fails", async () => {
  let [running, most] = [0, 0];
  const order: string[] = [];
  const job = async <T>(command: string, value: T): Promise<T> => {
    running += 1;
    most = Math.max(most, running);
    order.push(command);
    await pause(5);
    running -= 1;
    if (command === "broken") throw new Error("The command can't be started");
    return value;
  };
  const checks = inTurns({
    run: ({ command }) => job(command, { ok: true, output: "" }),
    tests: ({ command }) => job(command, { finished: true, tests: [], output: "" }),
    follow: ({ steps }) => job(steps[0]!.run, { ok: true }),
    stopAll: async () => {},
  });
  const ends = await Promise.allSettled([checks.tests(input("broken")), checks.run(input("a")), checks.tests(input("b")), checks.run(input("c"))]);
  assert.deepEqual([most, order], [1, ["broken", "a", "b", "c"]]);
  assert.deepEqual(ends.map((e) => e.status), ["rejected", "fulfilled", "fulfilled", "fulfilled"]);
});

test("stopping ends the check that runs, and refuses those that wait and every later one", async () => {
  const started: string[] = [];
  let end = (): void => {};
  const slow: Checks = {
    run: async ({ command }) => {
      started.push(command);
      await new Promise<void>((done) => (end = done));
      return { ok: false, output: "stopped" };
    },
    tests: async () => assert.fail("This check waited, so it must not run"),
    follow: async () => assert.fail("This check waited, so it must not run"),
    stopAll: async () => end(),
  };
  const checks = inTurns(slow);
  const [first, second] = [checks.run(input("a")), checks.tests(input("b"))];
  const refused = assert.rejects(second, /stopping/);
  await pause(5);
  await checks.stopAll();
  assert.deepEqual(await first, { ok: false, output: "stopped" });
  await refused;
  await assert.rejects(checks.run(input("c")), /stopping/);
  assert.deepEqual(started, ["a"]);
});

test("no test command starts between two steps of a guide", async () => {
  const order: string[] = [];
  const note = async <T>(what: string, value: T): Promise<T> => {
    order.push(what);
    return value;
  };
  const checks = inTurns({
    run: ({ command }) => note(command, { ok: true, output: "" }),
    tests: ({ command }) => note(command, { finished: true, tests: [], output: "" }),
    follow: async ({ steps }) => {
      for (const { run } of steps) {
        order.push(run);
        await pause(5);
      }
      return { ok: true };
    },
    stopAll: async () => {},
  });
  const step = (run: string) => ({ run, expect: null, stays: false });
  await Promise.all([checks.tests(input("tests of a task")), checks.follow({ dir: "/", steps: [step("one"), step("two")], timeLimitMs: 1000 }), checks.tests(input("tests of a merge"))]);
  assert.deepEqual(order, ["tests of a task", "one", "two", "tests of a merge"]);
});
