import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description } from "@maket/contracts";
import { parseDescription } from "@maket/description";
import { notesFiles } from "../../description/src/fixture.ts";
import { answers, memory, runnerFor, shaped, tasks } from "./memory.ts";
import { buildPrompt, planPrompt } from "./prompts.ts";
import { pagesSection } from "./templates.ts";

const PART = "parts/service/part.md";
/** The pages of the example, with this test command for the part `service`. */
const filesWith = (command: string): Record<string, string> => {
  const text = notesFiles[PART]!.replace(/^( +test: ).*$/m, `$1'${command}'`);
  assert.ok(text.includes(command), text);
  return { ...notesFiles, [PART]: text };
};
const described = (command: string): Description => {
  const parsed = parseDescription(filesWith(command));
  assert.ok(parsed.ok, JSON.stringify(parsed));
  return parsed.value;
};
/** What the agent reads that builds the part `service`, or the one that builds a task of another part. */
const promptFor = (command: string, id = "service-notes"): string =>
  buildPrompt({ task: tasks.find((t) => t.id === id)!, description: described(command), notes: [], standIns: [], others: [] });

const SIMULATOR = "xcodebuild test -scheme Notes";
const XCODE = /Run `xcodebuild` and `xcrun simctl` as commands of their own: first change the folder in one call, then run the program in the next\./;

test("only an agent whose part is tested in the simulator learns how to reach it", () => {
  assert.match(promptFor(SIMULATOR), XCODE);
  assert.match(promptFor(SIMULATOR), /Git must ignore `\.derived`\./);
  // An end-to-end task can run the commands of every part.
  assert.match(promptFor(SIMULATOR, "e2e-notes"), XCODE);
  for (const [command, id] of [[SIMULATOR, "cli-notes"], ["swift test", "service-notes"], ["node --test", "service-notes"]] as const) assert.doesNotMatch(promptFor(command, id), /xcodebuild` and/, `${command}, ${id}`);
});

test("only an agent whose part is tested with pytest gets conftest.py", () => {
  assert.match(promptFor("python3 -m pytest"), /conftest\.py[\s\S]*```python\nimport pytest\n[\s\S]*record_xml_attribute\("name"/);
  for (const [command, id] of [["python3 -m pytest", "cli-notes"], ["python3 -m pytest", "e2e-notes"], ["node --test", "service-notes"]] as const) assert.doesNotMatch(promptFor(command, id), /conftest/, `${command}, ${id}`);
});

test("the agent of a proposal sees the test commands that were tried", () => {
  const section = pagesSection(false);
  for (const text of ["swift test --disable-sandbox --parallel --xunit-output", "-resultBundlePath \"$MAKET_REPORT.xcresult\"", "python3 -m pytest --continue-on-collection-errors", "@Test func `[shop.prices/1] doubles`()"]) assert.ok(section.includes(text), text);
});

test("only a build session says which toolchains it needs, and an end-to-end task needs those of all parts", async () => {
  const files = Object.entries(filesWith(SIMULATOR)).map(([path, text]) => ({ path, text }));
  const m = memory({ answer: answers({ "shape:1:1": { ...shaped, files } }) });
  const runner = runnerFor(m);
  await runner.start();
  await runner.send({ kind: "change-requested", change: "c1", text: "Save notes", by: "owner" });
  await runner.idle();
  await runner.send({ kind: "item-answered", item: "approval:structure", answer: "approve", by: "owner" });
  await runner.idle();
  assert.equal(runner.snapshot().change?.phase, "closed");
  const given = Object.fromEntries(m.requests.filter((r) => r.toolchains !== undefined).map((r) => [r.id, r.toolchains]));
  assert.deepEqual(given, { "build:service-notes:1": ["simulator"], "build:e2e-notes:1": ["simulator"] });
});

/** The example, in which the first behaviour belongs to both parts. */
const inBoth: Description = (() => {
  const d = described("node --test");
  return { ...d, features: d.features.map((f) => ({ ...f, behaviours: f.behaviours.map((b) => (b.id === "notes.add/1" ? { ...b, parts: ["service", "cli"] } : b)) })) };
})();

test("the agent of the plan sees the parts of each behaviour, and learns that each part needs a task", () => {
  const prompt = planPrompt({ description: inBoth, behaviours: ["notes.add/1", "notes.add/3", "notes.add/4"], notes: [] });
  assert.match(prompt, /^- \[notes\.add\/1\] \(service, cli\) If the text is not empty/m);
  assert.match(prompt, /^- \[notes\.add\/3\] \(cli\) /m);
  assert.match(prompt, /^- \[notes\.add\/4\] \(end to end\) /m);
  assert.match(prompt, /^- A behaviour with several parts needs one task for each of them\./m);
});

test("the agent of the plan gets only the new part of a behaviour that has others already", () => {
  const prompt = planPrompt({ description: inBoth, behaviours: ["notes.add/1@cli"], notes: [] });
  assert.match(prompt, /^- \[notes\.add\/1\] \(cli\) If the text is not empty/m);
  assert.doesNotMatch(prompt, /\(service/);
});

test("the agent of a task reads in which part another task builds a behaviour, also when it builds the same one", () => {
  const [service, , endToEnd] = tasks;
  const prompt = buildPrompt({ task: service!, description: inBoth, notes: [], standIns: [], others: [{ id: "notes.add/1", part: "cli" }, { id: endToEnd!.behaviours[0]!, part: null }] });
  const section = prompt.split("## Behaviours of other tasks\n")[1]!.split("\n## ")[0]!;
  assert.match(section, /^- \[notes\.add\/1\] in cli: If the text is not empty/m);
  assert.match(section, /^- \[notes\.add\/4\] end to end: A note added/m);
  assert.match(section, /Your own task builds \[notes\.add\/1\] too, but only in service\./);
});

test("an agent that writes pages learns that two apps can share a behaviour", () => {
  for (const isNew of [true, false]) {
    assert.ok(pagesSection(isNew).includes("When two apps must do the same, write the behaviour once, with all its parts: `part: [ios, android]`. Each of them gets its own test."));
  }
});
