import { commandLine } from "@maket/contracts";
import type { Checks, PartPage, Problem, Task, TestRun, VerifyReport } from "@maket/contracts";
import { outsidePaths } from "@maket/planning";

export type VerifyInput = {
  task: Task;
  target: Pick<PartPage, "tests" | "commands">;
  /** The paths that the task changed. */
  changed: string[];
  headDir: string;
  baseDir: string;
  /** The base plus the test files of the task. */
  baseWithTestsDir: string;
  /** Gives the code from before the first task of the request, without and with the tests of the part. Null when the base is this code. */
  earlierBase: (() => Promise<{ dir: string; withTestsDir: string }>) | null;
  checks: Checks;
  timeLimitMs: number;
};

const MAX_OUTPUT = 4_000;

/** The ids of behaviours in the brackets of a test name, such as `[notes.add/1]`. */
export const behavioursIn = (name: string): string[] =>
  [...name.matchAll(/\[([^[\]]*)\]/g)].flatMap((m) => m[1]!.split(/[\s,]+/)).filter((id) => /^[\w.-]+\/[\w.-]+$/.test(id));

/** What a command wrote, short enough for the notes of the next attempt. */
export const endOf = (output: string): string => (output.trim() === "" ? "It wrote nothing." : output.slice(-MAX_OUTPUT).trim());

/** A line that a person can copy into a shell. The command writes its report to a new folder, because xcodebuild refuses a report that exists. */
const howToRepeat = (dir: string, command: string): string =>
  `\nTo repeat it: ${commandLine("cd", dir)} && MAKET_REPORT="$(mktemp -d)/report.xml" ${commandLine("sh", "-c", command)}`;

export const checkFailureOf = (command: string, output: string): string => `The check command failed: ${command}\n${endOf(output)}`;

/** Why this run of the tests is not a success, or null. `dir` is null when the tested files are gone afterwards. */
export const failureOf = (command: string, run: TestRun, dir: string | null): string | null => {
  const failed = run.tests.filter((t) => !t.passed).map((t) => t.name);
  const repeat = dir === null ? "" : howToRepeat(dir, command);
  if (run.isWithoutReport === true) return `The test command succeeded, but wrote no report to the file in $MAKET_REPORT: ${command}\n${endOf(run.output)}${repeat}`;
  if (!run.finished) return `The test command did not finish: ${command}\n${endOf(run.output)}${repeat}`;
  return failed.length === 0 ? null : `These tests fail: ${failed.join("; ")}\nThe command was: ${command}\n${endOf(run.output)}${repeat}`;
};

const testsOf = (run: TestRun, behaviour: string): TestRun["tests"] => run.tests.filter((t) => behavioursIn(t.name).includes(behaviour));

/** Why the tests of a behaviour don't prove that they failed first, or null. */
const passedTooEarly = (behaviour: string, base: TestRun, withTests: TestRun): string | null => {
  const early = testsOf(withTests, behaviour).filter((t) => t.passed).map((t) => t.name);
  if (early.length === 0) return null;
  // A behaviour that was tested before the task has changed. Its earlier tests may stay, but at least one must fail first.
  if (testsOf(base, behaviour).length > 0) {
    return testsOf(withTests, behaviour).some((t) => !t.passed) ? null : `All tests of ${behaviour} pass before the change, so none of them proves the change: ${early.join("; ")}`;
  }
  return `A test of ${behaviour} passes before the change, so it proves nothing: ${early.join("; ")}`;
};

/** The behaviours whose tests don't prove that they failed first. */
const tooEarly = (behaviours: string[], base: TestRun, withTests: TestRun): Problem[] => behaviours.flatMap((where) => {
  const what = passedTooEarly(where, base, withTests);
  return what === null ? [] : [{ where, what }];
});

/** Whether nothing failed in this run. Tests that can't start, for example because their code does not exist yet, do fail. */
const isAllGreen = (run: TestRun): boolean => run.finished && run.tests.every((t) => t.passed);

/** Proves with the project's own commands that a task did what it had to do. Reports every problem that it finds. */
export const verifyTask = async (i: VerifyInput): Promise<VerifyReport> => {
  const { task, target: { commands }, checks, timeLimitMs } = i;
  const testsIn = (dir: string): Promise<TestRun> => checks.tests({ dir, command: commands.test, timeLimitMs });

  // One after the other, because tests of the same part may use the same port or file.
  const check = commands.check === null ? null : await checks.run({ dir: i.headDir, command: commands.check, timeLimitMs });
  const head = await testsIn(i.headDir);
  const base = await testsIn(i.baseDir);
  // The parts that an end-to-end task tests are built already, so its tests can't fail first.
  const withTests = task.part === null ? null : await testsIn(i.baseWithTestsDir);

  /** An earlier task of the request can have built a behaviour already. Then its tests must fail on the code from before the request. */
  const stillTooEarly = async (found: Problem[]): Promise<Problem[]> => {
    if (found.length === 0 || i.earlierBase === null) return found;
    const behaviours = found.map((p) => p.where);
    const { dir, withTestsDir } = await i.earlierBase();
    const [before, beforeWithTests] = [await testsIn(dir), await testsIn(withTestsDir)];
    const untested = behaviours.filter((b) => isAllGreen(beforeWithTests) && testsOf(beforeWithTests, b).length === 0).map((where) => ({
      where, what: `No test of ${where} fails on the code from before the request, because none runs there. Its tests must be in these files: ${i.target.tests.join(", ")}`,
    }));
    return [...tooEarly(behaviours, before, beforeWithTests), ...untested];
  };
  const early = withTests === null ? [] : await stillTooEarly(tooEarly(task.behaviours, base, withTests));

  const outside = outsidePaths(task, i.changed).map((where) => ({ where, what: "The task changed this file, which is outside its paths" }));
  const failedCheck = check === null || check.ok ? [] : [{ where: task.id, what: `${checkFailureOf(commands.check!, check.output)}${howToRepeat(i.headDir, commands.check!)}` }];
  const failure = failureOf(commands.test, head, i.headDir);
  const failedTests = failure === null ? [] : [{ where: task.id, what: failure }];

  const missing = task.behaviours
    .filter((b) => head.finished && !testsOf(head, b).some((t) => t.passed))
    .map((b) => ({ where: b, what: `There is no passing test for ${b}. The name of a test must hold the id in brackets: [${b}]` }));
  const removed = [...new Set(base.tests.map((t) => t.name))]
    .filter((name) => head.finished && !head.tests.some((t) => t.name === name) && !behavioursIn(name).some((b) => task.behaviours.includes(b)))
    .map((name) => ({ where: task.id, what: `This test existed before the task and is now removed or skipped: ${name}` }));

  const problems = [...outside, ...failedCheck, ...failedTests, ...missing, ...early, ...removed];
  const proven = task.behaviours.filter((b) => {
    const tests = testsOf(head, b);
    return head.finished && tests.length > 0 && tests.every((t) => t.passed) && !early.some((p) => p.where === b);
  });
  return { ok: problems.length === 0, problems, proven };
};
