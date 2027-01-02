import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createLocalChecks } from "./index.ts";

const dir = mkdtempSync(join(tmpdir(), "maket-checks-"));
after(() => rmSync(dir, { recursive: true, force: true }));

/** Where Maket keeps the reports. The name has a space, as the folder for run data on macOS. */
const home = join(dir, "run data", "checks");
const checks = createLocalChecks({ folder: home });
const timeLimitMs = 20_000;
const isAlive = (pid: number): boolean => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};
const pidIn = (file: string): number => Number(readFileSync(join(dir, file), "utf8"));

test("a command runs in its folder, and its exit code decides", async () => {
  writeFileSync(join(dir, "here.txt"), "found");
  assert.deepEqual(await checks.run({ dir, command: "cat here.txt", timeLimitMs }), { ok: true, output: "found" });
  assert.deepEqual(await checks.run({ dir, command: "echo out; echo err >&2; exit 3", timeLimitMs }), { ok: false, output: "out\nerr\n" });
});

test("the environment of Maket is not visible to a command", async () => {
  process.env["MAKET_TEST_SECRET"] = "secret";
  const { output } = await checks.run({ dir, command: "env", timeLimitMs });
  const names = output.split("\n").filter((l) => l !== "").map((l) => l.split("=")[0]!);
  // The shell itself adds the last four.
  const expected = ["PATH", "HOME", "TMPDIR", "LANG", "MAKET_REPORT", "PWD", "OLDPWD", "SHLVL", "_"];
  assert.deepEqual(names.filter((n) => !expected.includes(n)), []);
  assert.ok(names.includes("PATH") && names.includes("MAKET_REPORT"));
});

test("a variable that is given on purpose is visible to a command", async () => {
  assert.equal((await createLocalChecks({ folder: home, env: { PORT: "1" } }).run({ dir, command: "printf $PORT", timeLimitMs })).output, "1");
});

test("a command that never ends is stopped with its children", async () => {
  const started = Date.now();
  const r = await checks.run({ dir, command: "sleep 300 & echo $! > child.pid; wait", timeLimitMs: 500 });
  assert.equal(r.ok, false);
  assert.match(r.output, /stopped after 0\.5 seconds/);
  assert.ok(Date.now() - started < 5000);
  assert.throws(() => process.kill(pidIn("child.pid"), 0));
});

test("stopping ends the running commands with their children, and no command starts later", async () => {
  const local = createLocalChecks({ folder: home });
  const running = local.run({ dir, command: "sleep 60 & echo $! > stop-child.txt; wait", timeLimitMs });
  while (!existsSync(join(dir, "stop-child.txt")) || pidIn("stop-child.txt") === 0) await new Promise((done) => setTimeout(done, 10));
  // This one has not started its process yet.
  const next = local.run({ dir, command: "echo no", timeLimitMs });
  await local.stopAll();
  assert.equal(isAlive(pidIn("stop-child.txt")), false);
  assert.deepEqual([(await running).ok, (await next).ok, (await local.run({ dir, command: "echo no", timeLimitMs })).ok], [false, false, false]);
});

test("a command is not stopped for time asleep", async () => {
  let asleep = 0;
  const local = createLocalChecks({ folder: home, now: () => Date.now() + asleep });
  setTimeout(() => { asleep = 3_600_000; }, 100);
  assert.deepEqual(await local.run({ dir, command: "sleep 0.6; echo done", timeLimitMs: 2000 }), { ok: true, output: "done\n" });
});

test("the time limit of a command counts the time of the clock", async () => {
  let clock = 0;
  const began = performance.now();
  // This clock moves faster than time: one second for each look at it.
  const { ok, output } = await createLocalChecks({ folder: home, now: () => (clock += 1000) }).run({ dir, command: "sleep 30", timeLimitMs: 4000 });
  assert.deepEqual([ok, output], [false, "The command was stopped after 4 seconds.\n"]);
  assert.ok(performance.now() - began < 3000);
});

test("a process that a command leaves behind is stopped, and does not delay the answer", async () => {
  const started = Date.now();
  const r = await checks.run({ dir, command: "sleep 300 & echo $! > left.pid; echo done", timeLimitMs });
  assert.deepEqual(r, { ok: true, output: "done\n" });
  assert.ok(Date.now() - started < 5000);
  assert.equal(isAlive(pidIn("left.pid")), false);
});

test("only the end of a long output is kept", async () => {
  const { output } = await checks.run({ dir, command: `i=0; while [ $i -lt 5000 ]; do echo "line $i"; i=$((i+1)); done`, timeLimitMs });
  assert.equal(output.length, 20_000);
  assert.ok(output.endsWith("line 4999\n"));
});

test("a folder that does not exist gives a failed check", async () => {
  const r = await checks.run({ dir: join(dir, "missing"), command: "true", timeLimitMs });
  assert.equal(r.ok, false);
  assert.match(r.output, /missing/);
});

const inProject = (name: string, source: string): string => {
  const project = join(dir, name);
  mkdirSync(project);
  writeFileSync(join(project, "a.test.ts"), `import { test } from "node:test";\n${source}`);
  return project;
};
const command = `node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "**/*.test.ts"`;

test("tests are read from the report of the command", async () => {
  const project = inProject("both", `test("[n/1] a", () => {}); test("b", () => { throw new Error("no"); });`);
  const run = await checks.tests({ dir: project, command, timeLimitMs });
  assert.deepEqual([run.finished, run.tests], [true, [{ name: "[n/1] a", passed: true }, { name: "b", passed: false }]]);
});

test("a test command that is stopped, writes no report or fails without a failed test has not finished", async () => {
  const project = inProject("good", `test("a", () => {});`);
  const finished = async (c: string, limit = timeLimitMs): Promise<boolean> => (await checks.tests({ dir: project, command: c, timeLimitMs: limit })).finished;
  assert.equal(await finished(command), true);
  assert.equal(await finished("sleep 300", 200), false);
  assert.equal(await finished("true"), false);
  assert.equal(await finished(`${command}; exit 1`), false);
});

test("a test command that succeeds and writes no report says so, and one that fails or is stopped does not", async () => {
  const project = inProject("silent", `test("a", () => {});`);
  const silent = async (c: string, limit = timeLimitMs): Promise<boolean> => (await checks.tests({ dir: project, command: c, timeLimitMs: limit })).isWithoutReport === true;
  // The form that a real agent wrote for a part that has no tests yet.
  assert.equal(await silent(`if find missing -name "*.test.ts" 2>/dev/null | grep -q .; then ${command}; fi`), true);
  assert.equal(await silent(command), false);
  assert.equal(await silent("exit 1"), false);
  assert.equal(await silent("sleep 300", 200), false);
});

test("the output says why a test failed, also when the command writes that only to the report", async () => {
  const project = inProject("reasons", `test("a", () => { throw new Error("Expected 2 lines"); });`);
  assert.match((await checks.tests({ dir: project, command, timeLimitMs })).output, /a[\s\S]*Expected 2 lines/);
});

// The reports of Swift. The commands copy recorded reports, and `xcrun` is a small program in place of the real one.

const recorded = (name: string): string => fileURLToPath(new URL(`./recorded/${name}`, import.meta.url));
/** Checks that find this program as `xcrun`. */
const withXcrun = (name: string, lines: string): ReturnType<typeof createLocalChecks> => {
  const bin = join(dir, name);
  mkdirSync(bin);
  writeFileSync(join(bin, "xcrun"), `#!/bin/sh\n${lines}\n`);
  chmodSync(join(bin, "xcrun"), 0o755);
  return createLocalChecks({ folder: home, env: { PATH: `${bin}:${process.env["PATH"]}` } });
};
const both = `cp '${recorded("xctest.xml")}' "$MAKET_REPORT"; cp '${recorded("swift-testing.xml")}' "$(dirname "$MAKET_REPORT")/report-swift-testing.xml"`;

test("the reports of XCTest and Swift Testing are put together", async () => {
  const { finished, tests, output } = await checks.tests({ dir, command: `${both}; exit 1`, timeLimitMs });
  assert.equal(finished, true);
  assert.deepEqual(tests, [{ name: "test_old", passed: false }, { name: "`[shop.prices/1] doubles`()", passed: true }, { name: "`[shop.prices/2] is wrong on purpose`()", passed: false }]);
  assert.match(output, /Expectation failed: double\(2\) == 5/);
});

test("one of the two reports of Swift is enough", async () => {
  const { finished, tests } = await checks.tests({ dir, command: `cp '${recorded("swift-testing.xml")}' "$(dirname "$MAKET_REPORT")/report-swift-testing.xml"; exit 1`, timeLimitMs });
  assert.deepEqual([finished, tests.length], [true, 2]);
});

test("the report folder of the simulator is read with xcresulttool", async () => {
  const local = withXcrun("good-xcrun", `[ "$1 $2 $3 $4 $5" = "xcresulttool get test-results tests --path" ] && [ -d "$6" ] && cat '${recorded("tests.json")}'`);
  const { finished, tests, output } = await local.tests({ dir, command: `mkdir "$MAKET_REPORT.xcresult"; exit 65`, timeLimitMs });
  assert.equal(finished, true);
  assert.deepEqual(tests.map((t) => t.passed), [true, false, false]);
  assert.match(output, /XCTAssertEqual failed/);
});

test("a report folder that can't be read is not finished, and says why", async () => {
  const command = (exit: number): string => `echo "The simulator did not start"; mkdir "$MAKET_REPORT.xcresult"; exit ${exit}`;
  for (const [name, lines] of [["bad-xcrun", "echo 'Error: The folder is damaged' >&2; exit 64"], ["odd-xcrun", "echo 'The folder is damaged'"]] as const) {
    const local = withXcrun(name, lines);
    for (const exit of [0, 65]) {
      const run = await local.tests({ dir, command: command(exit), timeLimitMs });
      assert.deepEqual([run.finished, run.isWithoutReport], [false, undefined], `${name}, ${exit}`);
      assert.match(run.output, /The simulator did not start[\s\S]*The folder is damaged/, name);
    }
  }
});

test("a report folder that can't be read is not finished, also when another report has a failed test", async () => {
  const run = await withXcrun("third-xcrun", "exit 1").tests({ dir, command: `${both}; mkdir "$MAKET_REPORT.xcresult"; exit 1`, timeLimitMs });
  assert.equal(run.finished, false);
});

test("a check command that leaves a report folder succeeds without reading it", async () => {
  const run = await withXcrun("unused-xcrun", "exit 1").run({ dir, command: `mkdir "$MAKET_REPORT.xcresult"; echo built`, timeLimitMs });
  assert.deepEqual(run, { ok: true, output: "built\n" });
});

test("no report lies in the temporary folder of the account, and none stays", async () => {
  const { output } = await checks.tests({ dir, command: `${both}; printf %s "$MAKET_REPORT"`, timeLimitMs });
  assert.ok(output.startsWith(`${join(home, "reports")}/`), output);
  assert.ok(output.includes("/report.xml"), output);
  assert.deepEqual(readdirSync(join(home, "reports")), []);
});

const withSwift = process.env["MAKET_SWIFT_TESTS"] === "1" ? {} : { skip: "It builds Swift code, which takes minutes. MAKET_SWIFT_TESTS=1 runs it" };

test("the tests of a real Swift package are read", withSwift, async () => {
  const project = join(dir, "shop");
  const files: Record<string, string> = {
    "Package.swift": `// swift-tools-version: 6.0\nimport PackageDescription\nlet package = Package(name: "Shop", targets: [.target(name: "Shop"), .testTarget(name: "ShopTests", dependencies: ["Shop"])])\n`,
    "Sources/Shop/Shop.swift": "public func double(_ n: Int) -> Int { n * 2 }\n",
    "Tests/ShopTests/ShopTests.swift": "import Testing\nimport XCTest\n@testable import Shop\n@Test func `[shop.prices/1] doubles`() { #expect(double(2) == 4) }\nfinal class OldTests: XCTestCase { func test_old() { XCTAssertEqual(double(3), 7) } }\n",
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(project, path)), { recursive: true });
    writeFileSync(join(project, path), text);
  }
  const swift = (): ReturnType<typeof checks.tests> => checks.tests({ dir: project, command: 'swift test --disable-sandbox --parallel --xunit-output "$MAKET_REPORT"', timeLimitMs: 600_000 });
  const run = await swift();
  assert.deepEqual([run.finished, run.tests], [true, [{ name: "test_old", passed: false }, { name: "`[shop.prices/1] doubles`()", passed: true }]], run.output);

  writeFileSync(join(project, "Sources/Shop/Shop.swift"), "public func double(_ n: Int) -> Int { missing }\n");
  const broken = await swift();
  assert.deepEqual([broken.finished, broken.isWithoutReport, broken.tests], [false, undefined, []]);
  assert.match(broken.output, /cannot find 'missing' in scope/);
});
