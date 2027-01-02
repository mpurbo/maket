import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description } from "@maket/contracts";
import { parseDescription } from "@maket/description";
import { notesFiles } from "../../description/src/fixture.ts";
import { answers, memory, runnerFor, shaped, tasks } from "./memory.ts";
import { buildPrompt } from "./prompts.ts";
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
