import assert from "node:assert/strict";
import { basename } from "node:path";
import { test } from "node:test";
import type { Checks, Command, Description, Effect, Event, Followed, GuideResult, StandIn } from "@maket/contracts";
import { WITHOUT_GUIDE } from "@maket/contracts";
import { GUIDE, parseDescription } from "@maket/description";
import { notesFiles } from "../../description/src/fixture.ts";
import { guidePrompt } from "./guide.ts";
import type { Options, Runner } from "./index.ts";
import { answers, built, memory, operates, runnerFor, withGuide } from "./memory.ts";
import type { Memory } from "./memory.ts";

const standIn: StandIn = {
  id: "notes-in-memory", title: "Notes are stored in memory", behaviours: ["notes.add/1"], insteadOf: "A database", effect: "Notes are lost when the service stops", todo: "Store the notes in a file",
};
const answer = (item: string, text: string): Command => ({ kind: "item-answered", item, answer: text, by: "owner" });

const run = async (m: Memory, options: Partial<Options> = {}): Promise<Runner> => {
  const runner = runnerFor(m, {}, undefined, options);
  await runner.start();
  await runner.send({ kind: "change-requested", change: "c1", text: "Save notes", by: "owner" });
  await runner.idle();
  if (runner.snapshot().items.some((i) => i.id === "approval:structure")) await runner.send(answer("approval:structure", "approve"));
  await runner.idle();
  return runner;
};
const phase = (runner: Runner): string | undefined => runner.snapshot().change?.phase;
const factOf = (events: Event[], effect: string) => events.map((e) => e.data).find((d) => "effect" in d && d.effect === effect && d.kind !== "session-started");
const requests = (events: Event[], kind: Effect["kind"]) => events.flatMap(({ data: d }) => (d.kind === "effect-requested" && d.request.kind === kind ? [d.request] : []));
const guideIn = (m: Memory) => {
  const parsed = parseDescription(m.main);
  assert.ok(parsed.ok);
  return parsed.value.guide;
};
/** The guide with a step that nobody can carry out. */
const wrong: GuideResult = { ...operates, test: [{ text: "List all notes." }] };
const nothing = { "guide:1": null, "guide:2": null, "guide:3": null };

test("[guide/8] the guide in the branch has the temporary solutions in use, the time and no warning", async () => {
  const m = memory({ answer: answers({ "build:service-notes:1": { ...built, standIns: [standIn] } }) });
  const runner = await run(m, { hasWarning: false });
  assert.equal(phase(runner), "closed");
  const guide = guideIn(m)!;
  const { checked, temporary, warning, ...written } = guide;
  assert.deepEqual(written, operates);
  assert.ok(checked?.passed === true);
  assert.match(checked.at, /^2026-12-24T10:\d\d:\d\d\.000Z$/);
  assert.deepEqual([temporary, warning], [[{ title: standIn.title, effect: standIn.effect, todo: standIn.todo }], false]);
  assert.match(m.main[GUIDE]!, /# Operate Notes\n[^]*Notes are stored in memory/);
  assert.ok(m.messages.includes("Guide: how to operate Notes"), m.messages.join("\n"));
});

test("the guide has a warning, unless Maket is told that it needs none", async () => {
  const m = memory();
  await run(m);
  assert.equal(guideIn(m)!.warning, true);
});

test("an agent that writes the guide reads the folder of the request, and changes nothing", async () => {
  const m = memory();
  await run(m);
  const [r] = m.requests.filter((x) => x.role === "guide");
  assert.deepEqual([r!.id, r!.cwd, r!.canWrite, r!.task], ["guide:1", m.changeDir, false, null]);
  assert.match(r!.prompt, /## The overview/);
});

test("a step without a command is a failed attempt, and the next agent reads why", async () => {
  const m = memory({ answer: answers({ "guide:1": wrong }) });
  const runner = await run(m);
  const fact = factOf(runner.events(0), "check-guide:1");
  assert.ok(fact?.kind === "guide-checked");
  assert.deepEqual([fact.problems.length, fact.failed], [1, { step: 2, saw: fact.problems[0]!.what }]);
  const second = m.requests.find((r) => r.id === "guide:2")!;
  assert.match(second.prompt, /## Why earlier attempts failed\n\n- guide, step 2: The step has no command/);
  assert.equal(phase(runner), "closed");
});

/** The guide fails once in this way, and works the next time. */
const failsWith = async (failed: Followed, guide: GuideResult = operates): Promise<{ runner: Runner; m: Memory; followed: Parameters<Checks["follow"]>[0][] }> => {
  const followed: Parameters<Checks["follow"]>[0][] = [];
  const m = memory({
    answer: answers({ "guide:1": guide }),
    ports: ({ ports: { checks } }) => ({ checks: { ...checks, follow: async (i) => (followed.push(i) === 1 ? failed : { ok: true }) } }),
  });
  return { m, followed, runner: await run(m) };
};

test("[guide/2] the commands of the guide run on a clean copy, without the steps for a person", async () => {
  const { m, followed, runner } = await failsWith({ ok: true });
  assert.deepEqual(followed.map(({ dir, steps }) => [basename(dir), steps]), [["copy", [
    { run: "node service/src/main.ts", expect: "listens", stays: true }, { run: "node cli/src/main.ts list", expect: null, stays: false },
  ]]]);
  assert.equal(m.calls.filter((c) => c === "cleanCopy").length, 1);
  assert.deepEqual([phase(runner), guideIn(m)!.checked!.passed], ["closed", true]);
});

test("each way in which a step fails has its own reason", async () => {
  const rows: [Extract<Followed, { ok: false }>, string, string][] = [
    [{ ok: false, index: 0, why: "ended", output: "bye\n" }, "`node service/src/main.ts` ended, but it must keep running. It printed:\nbye", "The command ended, but it must keep running. It printed:\nbye"],
    [{ ok: false, index: 0, why: "late", output: "" }, "`node service/src/main.ts` was not ready in time. It printed nothing.", "The command was not ready in time. It printed nothing."],
    [{ ok: false, index: 1, why: "failed", output: "no\n" }, "`node cli/src/main.ts list` ended with an error. It printed:\nno", "The command ended with an error. It printed:\nno"],
    [{ ok: false, index: 0, why: "other text", output: "Listens\n" }, '`node service/src/main.ts` did not print "listens". It printed:\nListens', "Listens"],
    [{ ok: false, index: 0, why: "other text", output: " \n" }, '`node service/src/main.ts` did not print "listens". It printed nothing.', "The command printed nothing."],
  ];
  for (const [failed, what, saw] of rows) {
    const { runner, m } = await failsWith(failed);
    const fact = factOf(runner.events(0), "check-guide:1");
    assert.ok(fact?.kind === "guide-checked");
    assert.deepEqual([fact.problems, fact.failed], [[{ where: `guide, step ${failed.index + 1}`, what }], { step: failed.index + 1, saw }]);
    assert.ok(m.requests.find((r) => r.id === "guide:2")!.prompt.includes(what.split("\n")[0]!));
    assert.equal(phase(runner), "closed");
  }
});

test("a step for a person is not run but counted, so the number of the failed step is that of the page", async () => {
  const guide: GuideResult = { ...operates, start: [{ text: "Allow it.", run: "sudo true", person: true }, ...operates.start] };
  const { runner, followed } = await failsWith({ ok: false, index: 1, why: "failed", output: "x" }, guide);
  assert.deepEqual(followed[0]!.steps.map((s) => s.run), ["node service/src/main.ts", "node cli/src/main.ts list"]);
  const fact = factOf(runner.events(0), "check-guide:1");
  assert.deepEqual(fact?.kind === "guide-checked" && fact.failed?.step, 3);
});

test("only the end of a long output is kept", async () => {
  const { runner } = await failsWith({ ok: false, index: 1, why: "failed", output: `begin${"x".repeat(3000)}end` });
  const fact = factOf(runner.events(0), "check-guide:1");
  assert.ok(fact?.kind === "guide-checked");
  assert.ok(fact.problems[0]!.what.length < 2200 && fact.problems[0]!.what.endsWith("xend") && !fact.problems[0]!.what.includes("begin"));
});

test("[guide/6] without a checked guide, the last one is saved with the step that failed", async () => {
  const m = memory({ answer: answers({ "guide:1": wrong, "guide:2": wrong, "guide:3": wrong }) });
  const runner = await run(m);
  assert.equal(phase(runner), "closing");
  assert.equal(m.main[GUIDE], undefined);
  assert.deepEqual(await runner.send(answer("guide", WITHOUT_GUIDE)), { ok: true });
  await runner.idle();
  const { checked } = guideIn(m)!;
  assert.ok(checked?.passed === false);
  assert.deepEqual([phase(runner), checked.step], ["closed", 2]);
  assert.match(m.main[GUIDE]!, /This guide was not checked\. Step 2 failed: The step has no command/);
});

test("[guide/7] when no agent returned a guide, the one of the project says that it was not checked", async () => {
  const m = memory({ main: { [GUIDE]: withGuide[GUIDE]!, "system.md": notesFiles["system.md"]! }, answer: answers(nothing) });
  const runner = await run(m);
  await runner.send(answer("guide", WITHOUT_GUIDE));
  await runner.idle();
  assert.equal(phase(runner), "closed", JSON.stringify(runner.snapshot().items.at(-1)));
  const { checked, start } = guideIn(m)!;
  assert.deepEqual(start, operates.start);
  assert.ok(checked?.passed === false);
  assert.deepEqual([checked.step, checked.saw], [null, "No agent could write a guide for the last request."]);
});

test("when there is no guide at all, nothing is saved, and the request is complete", async () => {
  const m = memory({ answer: answers(nothing) });
  const runner = await run(m);
  await runner.send(answer("guide", WITHOUT_GUIDE));
  await runner.idle();
  assert.deepEqual([phase(runner), GUIDE in m.main], ["closed", false]);
  assert.equal(requests(runner.events(0), "commit-guide").length, 1);
});

test("the prompt has the overview, what is temporary, and why each earlier attempt failed", () => {
  const parsed = parseDescription(notesFiles);
  assert.ok(parsed.ok);
  const prompt = guidePrompt({ description: parsed.value, standIns: [standIn], notes: ["Step 1, node a.ts: no such file"] });
  assert.match(prompt, /Read the code, and do not guess\./);
  assert.ok(prompt.includes(parsed.value.system.title) && prompt.includes(parsed.value.system.purpose));
  assert.match(prompt, /## Temporary solutions in use\n\n- Notes are stored in memory\. Effect: Notes are lost when the service stops/);
  assert.match(prompt, /## Why earlier attempts failed\n\n- Step 1, node a\.ts: no such file/);
  const first = guidePrompt({ description: parsed.value, standIns: [], notes: [] });
  assert.doesNotMatch(first, /Temporary solutions|earlier attempts/);
  // The data of the product can stand outside the clean copy, for example in the home folder.
  assert.match(first, /`expect` must also be right when the product already has data/);
});

test("the prompt names the guide of an earlier request, so that the agent corrects it", () => {
  const parsed = parseDescription(notesFiles);
  assert.ok(parsed.ok);
  const promptWith = (description: Description): string => guidePrompt({ description, standIns: [], notes: [] });
  assert.doesNotMatch(promptWith(parsed.value), /guide\.md/);
  assert.match(promptWith({ ...parsed.value, guide: { ...operates, temporary: [], warning: false, checked: { at: "2026-12-31T10:00:00.000Z", passed: true } } }), /maket\/description\/guide\/guide\.md[^]*Keep what is still right/);
});
