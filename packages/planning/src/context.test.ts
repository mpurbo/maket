import assert from "node:assert/strict";
import { test } from "node:test";
import { buildContext } from "@maket/planning";
import { cliNotes, e2eNotes, noDirectAccess, notes, serviceNotes } from "./fixture.ts";

const headings = (context: string): string[] => context.split("\n").filter((l) => l.startsWith("## ")).map((l) => l.slice(3));

test("the context of a task holds what the task needs, and nothing of other tasks", () => {
  const context = buildContext(cliNotes, notes, [noDirectAccess]);
  for (const text of [
    "`notes add <text>` sends the text to the service and prints the new id.", "[notes.add/3]",
    "`notes list` prints one note per line.", "[notes.list/2]",
    "The command line tool never reads the service's data except through the notes API.",
    "run-tests cli", "cli/**", "Notes API", `"required"`, "Buy milk", "add-empty", "Call Ana",
  ]) assert.ok(context.includes(text), text);
  for (const text of ["saves nothing", "run-tests service", "Gives the time."]) assert.ok(!context.includes(text), text);
});

test("the headings are always the same, in one order", () => {
  for (const task of [serviceNotes, cliNotes, e2eNotes]) {
    assert.deepEqual(headings(buildContext(task, notes, [])), ["Task", "Behaviours", "Rules", "Part", "Contracts", "Decisions"]);
  }
});

test("an end-to-end task gets the end-to-end command, and the contracts that its feature page names", () => {
  const context = buildContext(e2eNotes, notes, []);
  assert.ok(context.includes("run-tests e2e"));
  assert.ok(context.includes("Notes API"));
  assert.ok(!context.includes("Gives the time."));
});

test("a task in a part inside another part gets the contracts of the outer part", () => {
  const d = { ...notes, parts: [...notes.parts, { ...notes.parts[0]!, id: "print", parent: "cli" }] };
  assert.ok(buildContext({ ...cliNotes, part: "print" }, d, []).includes("Notes API"));
});

test("a decision is given only when the part, a contract or a rule names it", () => {
  const decisions = [{ id: "0001-http", title: "HTTP", body: "A browser needs it." }, { id: "0002-log", title: "Log", body: "Logs are short." }];
  const contracts = notes.contracts.map((c) => (c.id === "notes-api" ? { ...c, body: "See 0001-http." } : c));
  const context = buildContext(cliNotes, { ...notes, contracts, decisions }, []);
  assert.ok(context.includes("A browser needs it."));
  assert.ok(!context.includes("Logs are short."));
});

const decisionAbout = (...about: string[]) => ({ ...notes, decisions: [{ id: "0001-http", title: "HTTP", body: "A browser needs it.", about }] });

test("a decision reaches a task whose part, contract or feature it is about, without its id in a text", () => {
  for (const about of ["cli", "notes-api", "notes.add"]) {
    assert.ok(buildContext(cliNotes, decisionAbout("other", about), []).includes("A browser needs it."), about);
  }
  const inside = { ...decisionAbout("cli"), parts: [...notes.parts, { ...notes.parts[0]!, id: "print", parent: "cli" }] };
  assert.ok(buildContext({ ...cliNotes, part: "print" }, inside, []).includes("A browser needs it."), "a part inside the part");
  const below = { ...decisionAbout("notes"), features: notes.features.map((f) => ({ ...f, parent: "notes" })) };
  assert.ok(buildContext(cliNotes, below, []).includes("A browser needs it."), "a detail page of the feature");
});

test("a decision about something else does not", () => {
  for (const about of ["service", "clock", "notes.other"]) {
    assert.ok(!buildContext(cliNotes, decisionAbout(about), []).includes("A browser needs it."), about);
  }
});

test("the context says in which part a task builds a behaviour that belongs to several", () => {
  const d = { ...notes, features: notes.features.map((f) => ({ ...f, behaviours: f.behaviours.map((b) => (b.id === "notes.add/3" ? { ...b, parts: ["cli", "service"] } : b)) })) };
  const line = (context: string) => context.split("\n").find((l) => l.startsWith("- [notes.add/3]"));
  assert.equal(line(buildContext(cliNotes, d, [])), "- [notes.add/3] `notes add <text>` sends the text to the service and prints the new id. (It belongs to cli and service. This task builds and tests it only in cli.)");
  assert.equal(line(buildContext(cliNotes, notes, [])), "- [notes.add/3] `notes add <text>` sends the text to the service and prints the new id.");
});
