import assert from "node:assert/strict";
import { test } from "node:test";
import type { Task, TaskStatus } from "@maket/contracts";
import { checkTasks, outsidePaths, readyTasks } from "@maket/planning";
import { cliNotes, e2eNotes, notes, plan, required, serviceNotes } from "./fixture.ts";

test("a valid plan has no problem", () => assert.deepEqual(checkTasks(plan, notes, required), []));

const wrong: [string, Task[], RegExp][] = [
  ["a required behaviour with no task", [{ ...serviceNotes, behaviours: ["notes.add/1", "notes.list/1"] }, cliNotes, e2eNotes], /notes\.add\/2/],
  ["a behaviour in two tasks", [serviceNotes, cliNotes, e2eNotes, { ...cliNotes, id: "cli-list", behaviours: ["notes.list/2"] }], /notes\.list\/2.*cli-notes.*cli-list/],
  ["a behaviour of another part", [{ ...serviceNotes, behaviours: [...serviceNotes.behaviours, "notes.add/3"] }, { ...cliNotes, behaviours: ["notes.list/2"] }, e2eNotes], /notes\.add\/3.*cli/],
  ["an end-to-end behaviour in the task of a part", [serviceNotes, { ...cliNotes, behaviours: [...cliNotes.behaviours, "notes.add/4"] }, { ...e2eNotes, behaviours: [] }], /notes\.add\/4.*end to end/],
  ["a behaviour that does not exist", [{ ...serviceNotes, behaviours: [...serviceNotes.behaviours, "notes.add/9"] }, cliNotes, e2eNotes], /notes\.add\/9/],
  ["too many steps", [{ ...serviceNotes, steps: 9 }, cliNotes, e2eNotes], /9 steps.*8/],
  ["a path outside the part", [serviceNotes, { ...cliNotes, paths: ["cli/**", "service/src/store.ts"] }, e2eNotes], /service\/src\/store\.ts/],
  ["a path that leaves the part", [serviceNotes, { ...cliNotes, paths: ["cli/../service/src/store.ts"] }, e2eNotes], /cli\/\.\.\/service/],
  ["a path wider than the part", [serviceNotes, { ...cliNotes, paths: ["**"] }, e2eNotes], /\*\*/],
  ["an end-to-end task that changes a part", [serviceNotes, cliNotes, { ...e2eNotes, paths: ["cli/src/main.ts"] }], /cli\/src\/main\.ts/],
  ["no path at all", [serviceNotes, { ...cliNotes, paths: [] }, e2eNotes], /path/],
  ["an unknown part", [serviceNotes, cliNotes, e2eNotes, { ...cliNotes, id: "phone-notes", part: "phone", behaviours: [] }], /phone/],
  ["an unknown need", [serviceNotes, { ...cliNotes, needs: ["phone-notes"] }, e2eNotes], /phone-notes/],
  ["two tasks that need each other", [{ ...serviceNotes, needs: ["cli-notes"] }, { ...cliNotes, needs: ["service-notes"] }, e2eNotes], /service-notes.*cli-notes/],
  ["a task that needs itself", [serviceNotes, { ...cliNotes, needs: ["cli-notes"] }, e2eNotes], /cli-notes/],
  ["two tasks with one id", [serviceNotes, cliNotes, e2eNotes, { ...cliNotes, behaviours: [] }], /cli-notes/],
  ["an id that can't be a folder name", [serviceNotes, cliNotes, e2eNotes, { ...cliNotes, id: "../notes", behaviours: [] }], /\.\.\/notes/],
];
for (const [name, tasks, what] of wrong) test(`${name} is one problem`, () => {
  const problems = checkTasks(tasks, notes, required);
  assert.equal(problems.length, 1, JSON.stringify(problems));
  assert.match(problems[0]!.what, what);
});

test("a task may change hidden files, and a file whose name has brackets", () => {
  const tasks = [serviceNotes, { ...cliNotes, paths: ["cli/.env.example", "cli/pages/[id].ts"] }, e2eNotes];
  assert.deepEqual(checkTasks(tasks, notes, required), []);
  assert.deepEqual(outsidePaths(tasks[1]!, ["cli/.env.example", "cli/pages/[id].ts"]), []);
});

test("a changed file outside the task's paths is found, and a hidden file inside them is not", () => {
  assert.deepEqual(outsidePaths(cliNotes, ["cli/src/main.ts", "service/src/store.ts"]), ["service/src/store.ts"]);
  assert.deepEqual(outsidePaths(cliNotes, ["cli/.gitignore", "cli/.config/a.json", ".gitignore"]), [".gitignore"]);
});

const at = (...status: TaskStatus[]) => plan.map((t, i) => ({ id: t.id, needs: t.needs, status: status[i]! }));

test("tasks are ready when everything they need is merged, up to the limit", () => {
  assert.deepEqual(readyTasks(at("waiting", "waiting", "waiting"), 2), ["service-notes", "cli-notes"]);
  assert.deepEqual(readyTasks(at("waiting", "waiting", "waiting"), 1), ["service-notes"]);
  assert.deepEqual(readyTasks(at("merged", "merged", "waiting"), 2), ["e2e-notes"]);
  assert.deepEqual(readyTasks(at("merged", "set-aside", "waiting"), 2), []);
});

test("a task in work takes one place of the limit, in every status", () => {
  for (const status of ["preparing", "building", "verifying", "reviewing", "to-merge", "merging"] as const) {
    const tasks = [...at(status, "waiting", "waiting"), { id: "docs", needs: [], status: "waiting" as const }];
    assert.deepEqual(readyTasks(tasks, 2), ["cli-notes"], status);
  }
  assert.deepEqual(readyTasks(at("building", "building", "waiting"), 1), []);
});
