import assert from "node:assert/strict";
import { test } from "node:test";
import { DashboardSchema, PhaseSchema } from "@maket/contracts";
import type { Description, Snapshot } from "@maket/contracts";
import { approval, inPhase, notes, question, refusedEnd, snapshot, standIn, task, waitsFor } from "./fixture.ts";
import { dashboard } from "./index.ts";

const view = (s: Snapshot, o: Partial<Parameters<typeof dashboard>[0]> = {}) =>
  dashboard({ main: notes, shown: notes, required: [], snapshot: s, isSimulated: true, notice: null, program: "/opt/maket/main.ts", project: "/tmp/my notes", ...o });

test("the dashboard passes its schema in each phase", () => {
  for (const s of [snapshot({ change: null }), waitsFor([question, approval]), refusedEnd("a: b"), ...PhaseSchema.options.map((phase) => inPhase(phase))]) {
    assert.deepEqual(DashboardSchema.parse(view(s)), view(s));
  }
  assert.deepEqual([view(snapshot()).title, view(snapshot()).purpose], ["Notes", "Save short notes."]);
});

test("the commands are complete, and work with a space in the path", () => {
  assert.deepEqual(view(snapshot()).commands, {
    request: "node /opt/maket/main.ts request '/tmp/my notes' request.md", deleteRunData: "node /opt/maket/main.ts delete-run-data '/tmp/my notes'",
  });
});

test("the line about the simulated agent is there only with a simulated agent", () => {
  assert.equal(view(snapshot()).simulated, "Simulated agent. A script returns prepared results. It does not react to your comments.");
  assert.equal(view(snapshot(), { isSimulated: false }).simulated, null);
});

test("the notice is shown until the first request", () => {
  assert.equal(view(snapshot({ change: null }), { notice: "Another project" }).notice, "Another project");
  assert.equal(view(snapshot(), { notice: "Another project" }).notice, null);
});

test("a failed task names its reasons and the tasks that wait for it, also indirectly", () => {
  const needs = (id: string, ...ids: string[]) => ({ ...task(id, [], "waiting"), title: `Build ${id}`, needs: ids });
  const s = inPhase("building", { tasks: [{ ...task("a", [], "set-aside"), title: "Build a", notes: ["a: The test failed"] }, needs("b", "a"), needs("c", "b", "a"), needs("d")] });
  assert.deepEqual(view(s).failed, [{ id: "a", title: "Build a", reasons: ["a: The test failed"], waiting: ["Build b", "Build c"] }]);
});

test("a refused end can be tried again, and says what the way out is", () => {
  const main = view(refusedEnd("README.md: It has changes", "main: It has commits"));
  assert.deepEqual([main.decision, main.retry], [null, { text: "The main branch could not be updated.", reasons: ["README.md: It has changes", "main: It has commits"], wayOut: null }]);
  const tests = view(refusedEnd("end to end: These tests fail: adds\nThe command was: node --test")).retry!;
  assert.deepEqual([tests.text, tests.reasons], ["The tests across all parts failed.", ["end to end: These tests fail: adds", "The command was: node --test"]]);
  assert.equal(tests.wayOut, "If they fail each time, the only way out in this version is to delete the run data.");
  assert.equal(view(snapshot()).retry, null);
});

test("a temporary solution names its parts, and an old one says what it is used for", () => {
  const { title: _title, effect: _effect, ...old } = standIn;
  assert.deepEqual(view(snapshot({ standIns: [{ ...standIn, behaviours: ["notes.add/1", "notes.add/4", "gone/1"] }, { ...old, id: "old" }] })).temporary, [
    { id: "memory-store", title: "Notes are stored in memory", effect: "Notes are lost when the service stops.", parts: ["The service"], todo: "Write the file" },
    { id: "old", title: "Used instead of a file store", effect: null, parts: ["The service"], todo: "Write the file" },
  ]);
});

test("HTML in a text stays unchanged", () => {
  const title = "<b>Notes</b> & more";
  const shown: Description = { ...notes, system: { ...notes.system, title }, parts: notes.parts.map((p) => ({ ...p, title })) };
  const d = view(waitsFor([{ ...question, text: title }, approval]), { shown });
  assert.deepEqual([d.title, d.structure.boxes[0]!.title, d.decision!.questions[0]!.text], [title, title, title]);
});
