import assert from "node:assert/strict";
import { test } from "node:test";
import { AgentsViewSchema } from "@maket/contracts";
import type { Effect, LiveWork, Role } from "@maket/contracts";
import { agentsView } from "./agents.ts";
import { inPhase, operates, task } from "./fixture.ts";

const since = "2026-12-27T10:00:00.000Z";
const reports = [{ at: "2026-12-27T10:00:05.000Z", text: "Reads a.ts" }];
const works = (effect: Effect, o: Partial<LiveWork> = {}): LiveWork => ({ effect, since, reports: [], ...o });
const session = (id: string, role: Role, about: string | null, attempt = 1): Effect => ({ id, kind: "run-session", role, task: about, attempt, notes: ["A note for the agent"] });
const LIMIT_MS = 45 * 60_000;

const s = inPhase("building", { round: 2, failures: ["system.md: No title"], tasks: [
  { ...task("a", [], "building"), title: "Add notes", attempts: 2, notes: ["cli: The test failed"], earlierNotes: [] }, { ...task("b", [], "building"), title: "List notes" },
  { ...task("c", [], "reviewing"), title: "Save notes", notes: ["c: An old problem"] }, { ...task("d", [], "verifying"), title: "Delete notes" },
] });

test("[request.build/9] each agent has a row with its task and its attempt, and so has the work of Maket that takes long", () => {
  const view = agentsView(s, [
    works(session("build:a:2", "build", "a", 2), { reports }), works(session("build:b:1:r1", "build", "b")), works(session("review:c:1:2:r4", "review", "c")),
    works({ id: "verify:d:1", kind: "verify-task", task: "d", result: { summary: "", decisions: [], standIns: [] } }),
    works({ id: "commit-proposal:1:1", kind: "commit-proposal", result: { files: [], questions: [] } }),
  ], LIMIT_MS);
  assert.deepEqual(AgentsViewSchema.parse(view), {
    limitMinutes: 45, rows: [
      { id: "build:a:2", title: "Builds “Add notes”", detail: "Attempt 2 of 3", isAgent: true, since, reports, reasons: ["cli: The test failed"] },
      { id: "build:b:1:r1", title: "Builds “List notes”", detail: "Attempt 1 of 3", isAgent: true, since, reports: [], reasons: [] },
      { id: "review:c:1:2:r4", title: "Reviews “Save notes”", detail: "Review 2 of 2", isAgent: true, since, reports: [], reasons: [] },
      { id: "verify:d:1", title: "Maket checks “Delete notes”", detail: null, isAgent: false, since, reports: [], reasons: [] },
    ],
  });
});

test("the other agents and the other work have their titles, and what takes a moment has no row", () => {
  const titles = (...effects: Effect[]): string[] => agentsView(s, effects.map((e) => works(e)), LIMIT_MS).rows.map((r) => r.title);
  assert.deepEqual(titles(session("shape:2:1", "shape", null), session("read:2:1", "read", null), session("answer:c1:1:1", "answer", null), session("plan:1", "plan", null)),
    ["Writes proposal 2", "Reads the changed pages", "Answers your question", "Plans the tasks"]);
  assert.deepEqual(titles({ id: "merge:a:2", kind: "merge-task", task: "a" }, { id: "close:1", kind: "close-change" }), ["Maket merges “Add notes”", "Maket runs the tests across all parts"]);
  assert.deepEqual(titles(
    { id: "prepare:a:1", kind: "prepare-task", task: "a" }, { id: "wait:1", kind: "wait-for-harness", role: "build" }, { id: "notify:1", kind: "notify", text: "Hello" },
    { id: "check-plan:1", kind: "check-plan", result: { tasks: [] } }, { id: "check-proposal:1:1", kind: "check-proposal", result: { files: [], questions: [] } },
  ), []);
});

test("the agent that writes the guide has three attempts each time, and reads why the last one failed", () => {
  const guide = { isDone: false, last: null, attempt: null, saw: null, reasons: ["Step 1, node a.ts: no such file", "Step 3, node b.ts: x"] };
  const rows = (...effects: Effect[]) => agentsView({ ...s, guide }, effects.map((e) => works(e)), LIMIT_MS).rows.map((r) => [r.title, r.detail, r.isAgent, r.reasons]);
  assert.deepEqual(rows(session("guide:1", "guide", null), session("guide:5:r1", "guide", null, 5)), [
    ["Writes the guide", "Attempt 1 of 3", true, []], ["Writes the guide", "Attempt 2 of 3", true, ["Step 3, node b.ts: x"]],
  ]);
  assert.deepEqual(rows({ id: "check-guide:1", kind: "check-guide", result: operates }), [["Maket runs the steps of the guide", null, false, []]]);
});

test("only an attempt after a failed one says why the last one failed", () => {
  const reasons = (role: Role, attempt: number): string[] => agentsView(s, [works(session(`${role}:1:${attempt}`, role, null, attempt))], LIMIT_MS).rows[0]!.reasons;
  // The notes of the agent also hold the decisions of the owner, which are no reasons.
  assert.deepEqual([reasons("shape", 1), reasons("shape", 2), reasons("plan", 2), reasons("answer", 2)], [[], ["system.md: No title"], ["system.md: No title"], []]);
});
