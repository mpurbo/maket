import assert from "node:assert/strict";
import { test } from "node:test";
import * as fc from "fast-check";
import { EventDataSchema } from "@maket/contracts";
import type { Cause, Effect, EventData, Item, NewItem, Snapshot } from "@maket/contracts";
import { apply, initial, MAX_PARALLEL, pending, snapshot } from "@maket/engine";
import { gate } from "./hold.ts";
import { answer, badly, built, checked, decision, ended, failed, happy, questionTo, request, start, statesOf, step, tasks, verified } from "./run.ts";
import type { Played } from "./run.ts";

const LIMIT = 40;
const CAUSES: Cause[] = ["network", "limit", "budget", "battery", "restart", "harness", "lost"];
type Choice = { which: number; cause: number; how: "works" | "is refused" | "fails" | "is interrupted" | "is lost" | "needs more" };

/** Asks whether the structure may change. */
const approval: NewItem = { id: "approval:structure", kind: "approval", text: "New part", options: ["approve", "change it"], recommendation: null, blocks: true };
const item: NewItem = { id: "question:storage", kind: "question", text: "Where?", options: ["memory", "file"], recommendation: "memory", blocks: true };

// Two more tasks that need nothing, so that more tasks are ready than may run.
const plan = { tasks: [...tasks, { ...tasks[0]!, id: "web-notes", behaviours: ["notes.web/1"] }, { ...tasks[0]!, id: "docs-notes", behaviours: ["notes.docs/1"] }] };

/** What a session of a request with a limit costs: a part of its share, or all of it. */
const withCost = (e: Effect, fact: EventData, part: number): EventData =>
  (e.kind !== "run-session" || e.budgetUsd === undefined || fact.kind !== "session-ended" ? fact : { ...fact, costUsd: fact.cause === "budget" ? e.budgetUsd : (e.budgetUsd * part) / 10 });

const factFor = (s: Snapshot, e: Effect, { how, cause }: Omit<Choice, "which">): EventData => {
  const works = happy(s, e)!;
  if (how === "works") return e.kind === "run-session" && e.role === "plan" ? ended(e.id, "finished", plan) : works;
  if (how === "fails") return failed(e.id, "It crashed");
  switch (e.kind) {
    case "run-session":
      if (how === "needs more" && e.role === "build") return ended(e.id, "finished", { ...built, missing: [{ what: "A program", why: "The task needs it" }] });
      if (how === "needs more" && e.role === "read") return ended(e.id, "finished", { answers: [], unclear: [{ page: "system.md", sentence: "It works.", why: "How?" }] });
      if (how === "is lost") return e.resume === undefined ? works : { ...ended(e.id, "interrupted"), cause: "lost" } as EventData;
      return how === "is interrupted" ? { ...ended(e.id, "interrupted"), cause: CAUSES[cause % CAUSES.length] } as EventData : e.role === "review" ? ended(e.id, "finished", { approved: false, findings: badly }) : ended(e.id, "failed");
    case "check-proposal": return how === "needs more" ? checked(e.id, { items: e.id.endsWith(":2") ? [item] : [item, approval] }) : checked(e.id, { problems: badly });
    case "check-plan": return { kind: "plan-checked", effect: e.id, problems: badly, tasks: [] };
    case "verify-task": return how === "needs more" ? verified(e.id, { risks: ["money"] }) : verified(e.id, { problems: badly });
    case "merge-task": return { kind: "merge-refused", effect: e.id, problems: badly };
    case "check-guide": return { kind: "guide-checked", effect: e.id, problems: badly, ...(how === "needs more" ? {} : { failed: { step: 1, saw: "x" } }) };
    case "close-change": return { kind: "close-refused", effect: e.id, problems: badly };
    default: return works;
  }
};

/** What a random owner sends while a proposal waits: decisions that are valid, decisions that are not, and single answers as in milestone 1. */
const ownerSays = (s: Snapshot, open: Item, { which, how }: Choice): EventData => {
  const n = s.proposal?.number ?? 0;
  if (open.id === "spending") return { kind: "limit-set", usd: how === "works" ? null : s.cost.usd + (which + 1) * 5, by: "owner" };
  const single = answer(open.id, how === "works" || open.kind !== "question" && open.id !== "guide" ? open.options[0]! : open.options.at(-1)!);
  if (s.proposal === null || open.kind === "retry") return single;
  const hasApproval = s.proposal.items.includes(approval.id);
  switch (how) {
    case "works": return decision(n, { answers: { storage: "memory" }, verdict: hasApproval ? "approved" : null });
    case "is refused": return decision(n, { answers: which % 2 === 0 ? { storage: "file" } : {}, verdict: "changes-requested", text: "Use one part." });
    case "fails": return decision(n + which, { answers: { other: "memory" }, verdict: "approved" });
    case "is interrupted": return decision(n, { answers: { storage: "file" } });
    case "is lost": return questionTo(n, "Why?");
    case "needs more": return single;
  }
};

/** The choices decide which pending effect gets an answer, and how it went. After them, everything works. */
const playChoices = (choices: Choice[], limitUsd: number | null = null): Played => {
  let p = step(start, limitUsd === null ? request : { ...request, limitUsd } as EventData);
  for (let i = 0; ; i += 1) {
    const { which, how, cause } = choices[i] ?? { which: 0, how: "works", cause: 0 };
    const waiting = pending(p.state);
    if (waiting.length > 0) {
      const e = waiting[which % waiting.length]!;
      // Some sessions end before they say that they started.
      if (e.kind === "run-session" && which % 2 === 0) p = step(p, { kind: "session-started", effect: e.id, session: e.resume?.session ?? `s-${e.id}` });
      p = step(p, withCost(e, factFor(snapshot(p.state), e, { how, cause }), which));
      continue;
    }
    const open = snapshot(p.state).items.find((x) => x.blocks && x.answer === null);
    if (open === undefined || i > 1000) return p;
    p = step(p, ownerSays(snapshot(p.state), open, { which, how, cause }));
  }
};

const choice = fc.record({
  which: fc.nat(5),
  cause: fc.nat(6),
  how: fc.constantFrom<Choice["how"]>("works", "works", "works", "is refused", "fails", "is interrupted", "is lost", "needs more"),
});
// Shaping and planning take 5 good steps. Half of the runs skip them, because most other runs stop there.
const calm = fc.constantFrom<Choice[]>([], Array.from({ length: 5 }, () => ({ which: 0, how: "works", cause: 0 })));
const choices = fc.tuple(calm, fc.array(choice, { maxLength: 60, size: "max" })).map(([first, rest]) => [...first, ...rest]);
// fast-check 5 runs properties asynchronously, so each test must return this promise.
const always = (check: (p: Played) => void): Promise<void> =>
  fc.assert(fc.property(choices, fc.constantFrom(null, LIMIT), (c, limit) => check(playChoices(c, limit))), { numRuns: 400 });

test("the state is the same when it is rebuilt from the stored events", () => always((p) => {
  const stored = p.events.map((e) => EventDataSchema.parse(JSON.parse(JSON.stringify(e))));
  assert.deepEqual(stored.reduce((s, e, i) => apply(s, i + 1, e), initial), p.state);
}));

test("after the change is closed nothing is pending", () => always((p) => {
  if (snapshot(p.state).change?.phase === "closed") assert.deepEqual(pending(p.state), []);
}));

test("no more than the allowed number of tasks is in work, and never two merges", () => always((p) => {
  for (const s of statesOf(p.events)) {
    const inWork = snapshot(s).tasks.filter((t) => !["waiting", "merged", "set-aside", "blocked"].includes(t.status));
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

test("there is at most one wait, no agent starts while the gate is closed, and every held session starts before the run ends", () => always((p) => {
  const states = statesOf(p.events);
  p.events.forEach((e, i) => {
    assert.ok(pending(states[i]!).filter((x) => x.kind === "wait-for-harness").length <= 1);
    // Its own share can close the gate for the next one, so the state before it counts.
    if (e.kind === "effect-requested" && e.request.kind === "run-session") assert.equal(gate(states[i - 1]!), null);
  });
  const { held, change } = p.state;
  if (change !== null && ["closed", "stopped"].includes(snapshot(p.state).change!.phase)) assert.deepEqual(held, []);
}));

test("a proposal is committed only after a decision that accepts it, when something was asked", () => always((p) => {
  const states = statesOf(p.events);
  p.events.forEach((e, i) => {
    if (e.kind !== "effect-requested" || e.request.kind !== "commit-proposal") return;
    const { proposal, decisions } = snapshot(states[i]!);
    if (proposal!.items.length === 0) return;
    const last = decisions.at(-1);
    assert.ok(last !== undefined && last.proposal === proposal!.number && last.verdict !== "changes-requested" && last.open.length === 0 && last.answers.every((a) => a.isRecommended));
  });
}));

test("what was used and what running agents may use is never more than the limit", () => always((p) => {
  for (const s of statesOf(p.events)) {
    const { usd, limitUsd } = snapshot(s).cost;
    const reserved = pending(s).reduce((n, e) => n + (e.kind === "run-session" ? e.budgetUsd ?? 0 : 0), 0);
    assert.ok(limitUsd === null || usd + reserved <= limitUsd + 1e-9, `${usd} + ${reserved} > ${limitUsd}`);
    assert.ok(limitUsd !== null || !pending(s).some((e) => e.kind === "run-session" && e.budgetUsd !== undefined && usd === 0));
  }
}));
