import assert from "node:assert/strict";
import { test } from "node:test";
import { decide, memory, milestone1bLog, milestone1Log, milestone2Log, milestone3aLog, milestone3bLog, runnerFor } from "./memory.ts";

// Logs that milestones 1, 1b, 2, 3a and 3b wrote. They must stay readable, and a run that waits must be able to continue.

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

test("a waiting run of milestone 1 continues after one decision, which replaces an earlier single answer", async () => {
  for (const name of ["waiting", "one-answer"] as const) {
    const runner = runnerFor(memory({ log: milestone1Log(name) }));
    await runner.start();
    const request = runner.snapshot().change!.id;
    const incomplete = await runner.send(decide(1, { request, verdict: "approved" }));
    assert.ok(!incomplete.ok, name);
    assert.match(incomplete.reason, /question storage has no answer/);
    assert.deepEqual(await runner.send(decide(1, { request, answers: { storage: "In memory for now" }, verdict: "approved" })), { ok: true }, name);
    await runner.idle();
    assert.equal(runner.snapshot().change?.phase, "closed", name);
  }
});

for (const [milestone, logOf] of [["1b", milestone1bLog], ["2", milestone2Log], ["3a", milestone3aLog], ["3b", milestone3bLog]] as const) test(`the recorded logs of milestone ${milestone} open, and the unfinished ones can be completed`, async () => {
  for (const name of ["complete", "waiting", "building"] as const) {
    const log = logOf(name);
    const runner = runnerFor(memory({ log }));
    await runner.start();
    await runner.idle();
    if (name === "waiting") {
      const { change, proposal } = runner.snapshot();
      await runner.send(decide(proposal!.number, { request: change!.id, answers: { storage: "In memory" }, verdict: "approved" }));
      await runner.idle();
    }
    assert.equal(runner.snapshot().change?.phase, "closed", name);
    await runner.stop();
  }
});

test("a log of an earlier milestone that asked for the end already is completed without a guide", async () => {
  for (const logOf of [milestone1Log, milestone1bLog, milestone2Log, milestone3aLog]) {
    const all = logOf("complete");
    const end = all.findIndex(({ data: d }) => d.kind === "effect-requested" && d.request.kind === "close-change");
    const runner = runnerFor(memory({ log: all.slice(0, end + 1) }));
    await runner.start();
    await runner.idle();
    assert.equal(runner.snapshot().change?.phase, "closed");
    assert.ok(!runner.events(0).some(({ data: d }) => d.kind === "effect-requested" && d.request.id.startsWith("guide:")));
    await runner.stop();
  }
});
