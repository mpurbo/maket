import assert from "node:assert/strict";
import { test } from "node:test";
import { memory, milestone1Log, runnerFor } from "./memory.ts";

// Logs that milestone 1 wrote. They must stay readable, and a run that waits must be able to continue.

test("the recorded logs of milestone 1 open", async () => {
  for (const [name, phase, answers] of [["complete", "closed", null], ["waiting", "waiting-for-owner", [null, null]], ["one-answer", "waiting-for-owner", ["In memory for now", null]]] as const) {
    const runner = runnerFor(memory({ log: milestone1Log(name) }));
    await runner.start();
    await runner.idle();
    assert.equal(runner.snapshot().change?.phase, phase, name);
    if (answers !== null) assert.deepEqual(runner.snapshot().items.map((i) => i.answer), answers, name);
    await runner.stop();
  }
});

test("a waiting run of milestone 1 continues after its answers", async () => {
  const m = memory({ log: milestone1Log("one-answer") });
  const runner = runnerFor(m);
  await runner.start();
  assert.deepEqual(await runner.send({ kind: "item-answered", item: "approval:structure", answer: "approve", by: "owner" }), { ok: true });
  await runner.idle();
  assert.equal(runner.snapshot().change?.phase, "closed");
});
