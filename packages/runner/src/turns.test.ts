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
