import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { EventDataSchema } from "@maket/contracts";
import type { Effect, EventData, NewItem, Snapshot } from "@maket/contracts";
import { apply, initial, MAX_PARALLEL, pending, snapshot } from "@maket/engine";
import { answer, badly, checked, ended, failed, happy, request, start, statesOf, step, tasks, verified } from "./run.ts";
import type { Played } from "./run.ts";

type Choice = { which: number; how: "works" | "is refused" | "fails" | "is interrupted" | "needs more" };

const item: NewItem = { id: "question:storage", kind: "question", text: "Where?", options: ["memory", "file"], recommendation: "memory", blocks: true };

// Two more tasks that need nothing, so that more tasks are ready than may run.
const plan = { tasks: [...tasks, { ...tasks[0]!, id: "web-notes", behaviours: ["notes.web/1"] }, { ...tasks[0]!, id: "docs-notes", behaviours: ["notes.docs/1"] }] };

const factFor = (s: Snapshot, e: Effect, how: Choice["how"]): EventData => {
  const works = happy(s, e)!;
  if (how === "works") return e.kind === "run-session" && e.role === "plan" ? ended(e.id, "finished", plan) : works;
  if (how === "fails") return failed(e.id, "It crashed");
  switch (e.kind) {
    case "run-session": return how === "is interrupted" ? ended(e.id, "interrupted") : e.role === "review" ? ended(e.id, "finished", { approved: false, findings: badly }) : ended(e.id, "failed");
    case "check-proposal": return how === "needs more" ? checked(e.id, { items: [item] }) : checked(e.id, { problems: badly });
    case "check-plan": return { kind: "plan-checked", effect: e.id, problems: badly, tasks: [] };
    case "verify-task": return how === "needs more" ? verified(e.id, { risks: ["money"] }) : verified(e.id, { problems: badly });
    case "merge-task": return { kind: "merge-refused", effect: e.id, problems: badly };
    case "close-change": return { kind: "close-refused", effect: e.id, problems: badly };
    default: return works;
  }
};

/** The choices decide which pending effect gets an answer, and how it went. After them, everything works. */
const playChoices = (choices: Choice[]): Played => {
  let p = step(start, request);
  for (let i = 0; ; i += 1) {
    const { which, how } = choices[i] ?? { which: 0, how: "works" };
    const waiting = pending(p.state);
    if (waiting.length > 0) {
      p = step(p, factFor(snapshot(p.state), waiting[which % waiting.length]!, how));
      continue;
    }
    const open = snapshot(p.state).items.find((x) => x.blocks && x.answer === null);
    if (open === undefined || i > 1000) return p;
    p = step(p, answer(open.id, how === "works" || open.kind !== "question" ? open.options[0]! : open.options.at(-1)!));
  }
};

const choice = fc.record({
  which: fc.nat(5),
  how: fc.constantFrom<Choice["how"]>("works", "works", "works", "is refused", "fails", "is interrupted", "needs more"),
});
// Shaping and planning take 5 good steps. Half of the runs skip them, because most other runs stop there.
const calm = fc.constantFrom<Choice[]>([], Array.from({ length: 5 }, () => ({ which: 0, how: "works" })));
const choices = fc.tuple(calm, fc.array(choice, { maxLength: 60, size: "max" })).map(([first, rest]) => [...first, ...rest]);
// fast-check 5 runs properties asynchronously, so each test must return this promise.
const always = (check: (p: Played) => void): Promise<void> => fc.assert(fc.property(choices, (c) => check(playChoices(c))), { numRuns: 300 });

test("the state is the same when it is rebuilt from the stored events", () => always((p) => {
  const stored = p.events.map((e) => EventDataSchema.parse(JSON.parse(JSON.stringify(e))));
  assert.deepEqual(stored.reduce((s, e, i) => apply(s, i + 1, e), initial), p.state);
}));

test("after the change is closed nothing is pending", () => always((p) => {
  if (snapshot(p.state).change?.phase === "closed") assert.deepEqual(pending(p.state), []);
}));

test("no more than the allowed number of tasks is in work, and never two merges", () => always((p) => {
  for (const s of statesOf(p.events)) {
    const inWork = snapshot(s).tasks.filter((t) => !["waiting", "merged", "set-aside"].includes(t.status));
    assert.ok(inWork.length <= MAX_PARALLEL);
    assert.ok(pending(s).filter((e) => e.kind === "merge-task").length <= 1);
  }
}));

test("no effect is requested twice, and no task gets more than three attempts", () => always((p) => {
  const ids = p.events.flatMap((e) => (e.kind === "effect-requested" ? [e.request.id] : []));
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(snapshot(p.state).tasks.every((t) => t.attempts <= 3));
}));

test("every run comes to an end within 500 events", () => always((p) => {
  const s = snapshot(p.state);
  assert.ok(p.events.length <= 500, `${p.events.length} events`);
  assert.ok(["closed", "stopped", "waiting-for-owner"].includes(s.change!.phase) || s.tasks.some((t) => t.status === "set-aside"), s.change!.phase);
}));
