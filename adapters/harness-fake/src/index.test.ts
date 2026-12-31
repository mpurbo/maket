import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { harnessConformance } from "@maket/conformance";
import { resultSchemas } from "@maket/contracts";
import type { BuildResult, Harness, SessionEvent, SessionRequest } from "@maket/contracts";
import { createFakeHarness } from "./index.ts";
import type { FakeStep } from "./index.ts";

const root = mkdtempSync(join(tmpdir(), "maket-fake-"));
after(() => rmSync(root, { recursive: true, force: true }));

const result: BuildResult = { summary: "Done", decisions: [], standIns: [] };
const step: FakeStep = { role: "build", task: "a", attempt: 1, files: { "src/a.ts": "1" }, result, tokens: 500 };
const request = (o: Partial<SessionRequest> = {}): SessionRequest => ({
  id: "build:a:1", role: "build", task: "a", attempt: 1, cwd: mkdtempSync(join(root, "cwd-")), prompt: "Build a",
  resultSchema: resultSchemas.build, canWrite: true, timeLimitMs: 10_000, ...o,
});
const play = async (events: AsyncIterable<SessionEvent>): Promise<SessionEvent[]> => {
  const seen: SessionEvent[] = [];
  for await (const e of events) seen.push(e);
  return seen;
};

harnessConformance("fake", async (scenario): Promise<{ harness: Harness; request: SessionRequest }> => {
  switch (scenario) {
    case "uses a tool":
    case "finishes": return { harness: createFakeHarness([step]), request: request() };
    case "fails": return { harness: createFakeHarness([{ ...step, outcome: "failed", reason: "The model gave up." }]), request: request() };
    case "is slow": return { harness: createFakeHarness([{ ...step, delayMs: 60_000 }]), request: request() };
    case "cannot write": return { harness: createFakeHarness([step]), request: request({ canWrite: false }) };
  }
});

test("files are written below the folder of the session", async () => {
  const r = request();
  const events = await play(createFakeHarness([step]).run(r));
  assert.equal(readFileSync(join(r.cwd, "src/a.ts"), "utf8"), "1");
  assert.deepEqual(events.at(-1), { kind: "ended", outcome: "finished", result });
  assert.ok(events.some((e) => e.kind === "usage" && e.tokens === 500));
});

test("a step can say what the session cost", async () => {
  const usage = async (s: FakeStep) => (await play(createFakeHarness([s]).run(request()))).filter((e) => e.kind === "usage");
  assert.deepEqual(await usage({ ...step, costUsd: 1.5 }), [{ kind: "usage", tokens: 500, costUsd: 1.5 }]);
  assert.deepEqual(await usage(step), [{ kind: "usage", tokens: 500 }]);
});

test("a path outside the folder is refused, and no file is written", async () => {
  const r = request();
  const events = await play(createFakeHarness([{ ...step, files: { "b.ts": "1", "../x": "1" } }]).run(r));
  const end = events.at(-1);
  assert.ok(end?.kind === "ended" && end.outcome === "failed");
  assert.match(end.reason!, /\.\.\/x/);
  assert.deepEqual([existsSync(join(r.cwd, "../x")), existsSync(join(r.cwd, "b.ts"))], [false, false]);
});

test("a step that names several texts fits only a prompt with all of them", async () => {
  const both = createFakeHarness([{ ...step, when: ["one", "two"], tokens: 2 }, step]);
  const tokens = async (prompt: string) => (await play(both.run(request({ prompt })))).flatMap((e) => (e.kind === "usage" ? [e.tokens] : []));
  assert.deepEqual([await tokens("two, one"), await tokens("one")], [[2], [500]]);
});

test("a request with no step ends as failed, and the reason names the role, the task and the attempt", async () => {
  const end = (await play(createFakeHarness([step]).run(request({ attempt: 2 })))).at(-1);
  assert.ok(end?.kind === "ended" && end.outcome === "failed");
  assert.match(end.reason!, /build.*\ba\b.*2/);
});

test("two review sessions with the same task and attempt use the same step", async () => {
  const review = { approved: true, findings: [] };
  const harness = createFakeHarness([{ role: "review", task: "a", attempt: 1, result: review }]);
  const ends = await Promise.all([1, 2].map(async (n) =>
    (await play(harness.run(request({ id: `review:a:1:${n}`, role: "review", canWrite: false })))).at(-1)));
  assert.deepEqual(ends, [1, 2].map(() => ({ kind: "ended", outcome: "finished", result: review })));
});

test("a session that is resumed gives the same answer again", async () => {
  const harness = createFakeHarness([step]);
  const r = request();
  const started = (await play(harness.run(r)))[0];
  assert.ok(started?.kind === "started");
  assert.deepEqual((await play(harness.resume(r, started.session, "Repair"))).at(-1), { kind: "ended", outcome: "finished", result });
});

test("a step that counts once is played once", async () => {
  const harness = createFakeHarness([{ ...step, once: true, outcome: "failed", reason: "It crashed" }, step]);
  const outcomes = [];
  for (const events of [harness.run(request()), harness.run(request())]) outcomes.push((await play(events)).at(-1));
  assert.deepEqual(outcomes, [{ kind: "ended", outcome: "failed", reason: "It crashed" }, { kind: "ended", outcome: "finished", result }]);
});

test("an interrupted step says why and until when, and the session can continue", async () => {
  const until = "2026-12-27T15:00:00.000Z";
  const harness = createFakeHarness([{ ...step, once: true, outcome: "interrupted", reason: "The limit is reached", cause: "limit", until }, step]);
  const r = request();
  const first = await play(harness.run(r));
  assert.deepEqual(first.at(-1), { kind: "ended", outcome: "interrupted", reason: "The limit is reached", cause: "limit", until });
  assert.ok(first[0]?.kind === "started");
  const second = await play(harness.resume(r, first[0].session, "Continue"));
  assert.deepEqual([second[0], second.at(-1)], [first[0], { kind: "ended", outcome: "finished", result }]);
});

test("a step can depend on the prompt, and the first step that fits is played", async () => {
  const plain: FakeStep = { role: "shape", task: null, attempt: 1, result: 2 };
  const harness = createFakeHarness([{ ...plain, when: "Answer: In a file", result: 1 }, plain]);
  const resultFor = async (prompt: string): Promise<unknown> => {
    const end = (await play(harness.run(request({ role: "shape", task: null, prompt })))).at(-1);
    return end?.kind === "ended" ? end.result : end;
  };
  assert.deepEqual([await resultFor("Request: x\nAnswer: In a file\n"), await resultFor("Request: x")], [1, 2]);
});

test("a missing step for a proposal is named with the word that the owner knows", async () => {
  const end = (await play(createFakeHarness([]).run(request({ role: "shape", task: null })))).at(-1);
  assert.ok(end?.kind === "ended");
  assert.match(end.reason!, /proposal, attempt 1/);
  assert.doesNotMatch(end.reason!, /shape/);
});

test("a step reports what the agent does during its wait, and then each file", async () => {
  const seen: [string, number][] = [];
  const began = Date.now();
  const harness = createFakeHarness([{ ...step, reports: ["Reads a.ts", "Runs npm test"], delayMs: 200, files: { "a.ts": "1", "b.ts": "2" } }]);
  for await (const e of harness.run(request())) if (e.kind === "activity") seen.push([e.summary, Date.now() - began]);
  assert.deepEqual(seen.map(([text]) => text), ["Reads a.ts", "Runs npm test", "Changes a.ts", "Changes b.ts"]);
  assert.ok(seen[0]![1] < 90 && seen[1]![1] >= 90 && seen[2]![1] >= 190, JSON.stringify(seen));
});
