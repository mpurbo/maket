import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import type { Checks, Task, TestRun } from "@maket/contracts";
import { behavioursIn, verifyTask } from "./verify.ts";
import type { VerifyInput } from "./verify.ts";

const task: Task = { id: "service-notes", title: "Notes", part: "service", behaviours: ["notes.add/1"], paths: ["service/**"], needs: [], steps: 1 };
const target = { tests: ["service/test/**"], commands: { test: "run-tests", check: "run-check" } };

const run = (tests: Record<string, boolean>, o: Partial<TestRun> = {}): TestRun =>
  ({ finished: true, tests: Object.entries(tests).map(([name, passed]) => ({ name, passed })), output: "The output", ...o });

/** The prepared test runs: `head`, `base`, and `tests` for the base with the tests of the task. The last two are the same for the code from before the request. */
type Runs = { head: TestRun; base: TestRun; tests: TestRun; earlier?: TestRun; earlierTests?: TestRun; check?: boolean };
const good: Runs = {
  head: run({ "[notes.add/1] saves": true, "old": true }),
  base: run({ "old": true }),
  tests: run({ "[notes.add/1] saves": false, "old": true }),
};
const verify = (runs: Partial<Runs> = {}, o: Partial<Pick<VerifyInput, "task" | "changed" | "earlierBase">> = {}) => {
  const all = { ...good, ...runs };
  const checks: Checks = {
    run: async () => ({ ok: all.check ?? true, output: "The check output" }),
    tests: async ({ dir }) => {
      const prepared = all[dir as "head" | "base" | "tests" | "earlier" | "earlierTests"];
      assert.ok(prepared !== undefined, `No run is prepared for ${dir}`);
      return prepared;
    },
    follow: async () => ({ ok: true }),
    stopAll: async () => {},
  };
  return verifyTask({
    task, target, changed: ["service/src/store.ts"], headDir: "head", baseDir: "base", baseWithTestsDir: "tests", checks, timeLimitMs: 1000,
    earlierBase: all.earlier === undefined ? null : async () => ({ dir: "earlier", withTestsDir: "earlierTests" }), ...o,
  });
};
const problems = async (...args: Parameters<typeof verify>): Promise<string[]> => {
  const report = await verify(...args);
  assert.equal(report.ok, report.problems.length === 0);
  return report.problems.map((p) => `${p.where}: ${p.what}`);
};
const assertOne = (found: string[], pattern: RegExp): void => {
  assert.equal(found.length, 1, found.join("\n"));
  assert.match(found[0]!, pattern);
};

test("ids of behaviours are read from the brackets in a test name", () => {
  assert.deepEqual(behavioursIn("[notes.add/1] saves [a] note [notes.list/2, notes.list/3]"), ["notes.add/1", "notes.list/2", "notes.list/3"]);
  assert.deepEqual(behavioursIn("notes.add/1 without brackets"), []);
});

test("a task whose test fails before the change and passes after it is ok", async () => {
  assert.deepEqual(await verify(), { ok: true, problems: [], proven: ["notes.add/1"] });
});

test("a base on which the tests can't start counts as failing", async () => {
  assert.deepEqual(await problems({ tests: run({}, { finished: false }) }), []);
});

test("a test that passes before the change is a problem", async () => {
  const report = await verify({ tests: run({ "[notes.add/1] saves": true }) });
  assertOne(report.problems.map((p) => p.what), /passes before the change/);
  assert.deepEqual(report.proven, []);
});

test("a changed behaviour may keep a test that passes before the change, when another one fails there", async () => {
  const head = run({ "[notes.add/1] saves": true, "[notes.add/1] trims": true });
  const base = run({ "[notes.add/1] saves": true });
  assert.deepEqual(await problems({ head, base, tests: run({ "[notes.add/1] saves": true, "[notes.add/1] trims": false }) }), []);
  assertOne(await problems({ head, base, tests: run({ "[notes.add/1] saves": true, "[notes.add/1] trims": true }) }), /pass before the change/);
});

// An earlier task of the request has built the behaviour already.
const builtAlready = { base: run({ "[notes.add/1] saves": true, "old": true }), tests: run({ "[notes.add/1] saves": true, "old": true }), earlier: run({ "old": true }) };

test("[request.build/2] a behaviour whose tests pass before the task is proven when they fail on the code from before the request", async () => {
  assert.deepEqual(await verify({ ...builtAlready, earlierTests: run({ "[notes.add/1] saves": false, "old": true }) }), { ok: true, problems: [], proven: ["notes.add/1"] });
});

test("tests that can't start on the code from before the request count as failing there", async () => {
  assert.deepEqual(await problems({ ...builtAlready, earlierTests: run({}, { finished: false }) }), []);
  assert.deepEqual(await problems({ ...builtAlready, earlierTests: run({ "service/test/store.test.ts": false, "old": true }) }), []);
});

test("[request.build/1] a test that also passes on the code from before the request is a problem, and only this test is named", async () => {
  const both = run({ "[notes.add/1] saves": true, "[notes.add/1] trims": true });
  const report = await verify({ head: both, base: both, tests: both, earlier: run({}), earlierTests: run({ "[notes.add/1] saves": false, "[notes.add/1] trims": true }) });
  assertOne(report.problems.map((p) => p.what), /passes before the change, so it proves nothing: \[notes\.add\/1\] trims$/);
  assert.deepEqual(report.proven, []);
});

test("a behaviour that the request changes may keep a test that passes on the code from before it, when another one fails there", async () => {
  const both = run({ "[notes.add/1] saves": true, "[notes.add/1] trims": true });
  const runs = { head: both, base: both, tests: both, earlier: run({ "[notes.add/1] saves": true }) };
  assert.deepEqual(await problems({ ...runs, earlierTests: run({ "[notes.add/1] saves": true, "[notes.add/1] trims": false }) }), []);
  assertOne(await problems({ ...runs, earlierTests: both }), /pass before the change/);
});

test("a behaviour without a test on the code from before the request is not proven when nothing fails there", async () => {
  const report = await verify({ ...builtAlready, earlierTests: run({ "old": true }) });
  assertOne(report.problems.map((p) => p.what), /No test of notes\.add\/1 fails on the code from before the request[^]*service\/test\/\*\*/);
  assert.deepEqual(report.proven, []);
});

test("the code from before the request is not tested when the tests fail before the task, or for an end-to-end task", async () => {
  const earlierBase = async (): Promise<never> => { throw new Error("Nobody needs this folder"); };
  assert.deepEqual(await problems({}, { earlierBase }), []);
  assert.deepEqual(await problems({ tests: run({ "[notes.add/1] saves": true }) }, { task: { ...task, part: null }, earlierBase }), []);
});

test("the tests of an end-to-end task may pass at once, because the parts are built already", async () => {
  const endToEnd = { ...task, part: null };
  assert.deepEqual(await problems({ tests: run({ "[notes.add/1] saves": true }) }, { task: endToEnd }), []);
});

test("a behaviour without a passing test is a problem", async () => {
  assertOne(await problems({ head: run({ old: true }), tests: run({ old: true }) }), /no passing test for notes\.add\/1/i);
});

test("a failing test is a problem with its name and the output", async () => {
  assertOne(await problems({ head: run({ "[notes.add/1] saves": true, "old": false }) }), /old[\s\S]*The output/);
});

test("a behaviour with a failing test is not proven, also when another test of it passes", async () => {
  const report = await verify({ head: run({ "[notes.add/1] saves": true, "[notes.add/1] trims": false, "old": true }) });
  assert.deepEqual([report.ok, report.proven], [false, []]);
});

test("a test command that does not finish is one problem with the output", async () => {
  assertOne(await problems({ head: run({}, { finished: false }) }), /run-tests[\s\S]*The output/);
});

test("a test command that succeeds and writes no report is a problem that names the missing report", async () => {
  assertOne(await problems({ head: run({}, { finished: false, isWithoutReport: true, output: "" }) }), /succeeded, but wrote no report to the file in \$MAKET_REPORT: run-tests/);
});

test("a check command that fails is a problem with the output", async () => {
  assertOne(await problems({ check: false }), /run-check[\s\S]*The check output/);
});

test("a removed test is a problem, unless it carries an id of the task", async () => {
  const base = run({ "old": true, "gone": true, "[notes.add/1] earlier": true });
  assertOne(await problems({ base }), /gone/);
});

test("a path outside the task is a problem", async () => {
  assertOne(await problems({}, { changed: ["service/src/store.ts", "cli/src/main.ts"] }), /cli\/src\/main\.ts/);
});

test("every problem is reported, not only the first", async () => {
  const found = await problems({ check: false, head: run({}), tests: run({}) }, { changed: ["cli/x.ts"] });
  assert.equal(found.length, 4, found.join("\n"));
});

test("the command that repeats a failure runs in a shell and fails in the same way", async () => {
  const root = mkdtempSync(join(tmpdir(), "maket-verify-"));
  after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "the owner's folder");
  mkdirSync(dir);
  writeFileSync(join(dir, "here.txt"), "It's broken");
  const command = `cat here.txt; echo "to $(basename "$MAKET_REPORT")"; [ -d "$(dirname "$MAKET_REPORT")" ] && mkdir "$MAKET_REPORT.xcresult" && exit 3`;
  const repeated = (what: string) => {
    const line = what.split("\n").at(-1)!;
    assert.ok(line.startsWith("To repeat it: cd "), what);
    const { status, stdout } = spawnSync("sh", ["-c", line.replace("To repeat it: ", "")], { cwd: tmpdir(), encoding: "utf8" });
    return [status, stdout];
  };
  const checks: Checks = { run: async () => ({ ok: false, output: "It's broken" }), tests: async () => run({ "old": false }), follow: async () => ({ ok: true }), stopAll: async () => {} };
  const report = await verifyTask({ task, target: { ...target, commands: { test: command, check: command } }, changed: [], headDir: dir, baseDir: dir, baseWithTestsDir: dir, earlierBase: null, checks, timeLimitMs: 1000 });
  const failures = report.problems.map((p) => p.what).filter((w) => /^(The check command failed|These tests fail)/.test(w));
  // xcodebuild refuses a report folder that exists, so each time needs a new one.
  assert.deepEqual([...failures, ...failures].map(repeated).slice(1, 3), [[3, "It's brokento report.xml\n"], [3, "It's brokento report.xml\n"]]);
});
