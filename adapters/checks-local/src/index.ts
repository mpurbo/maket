import { mkdir, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Checks, TestRun } from "@maket/contracts";
import { followGuide } from "./guide.ts";
import { testsIn } from "./junit.ts";
import { execute, killGroup, MAX_OUTPUT } from "./processes.ts";
import type { Ended, Input } from "./processes.ts";

import { readTestResults } from "./xcresult.ts";
import type { TestResult } from "./xcresult.ts";

export { parseJUnit } from "./junit.ts";
export { readTestResults } from "./xcresult.ts";

/** How much is kept of the reason of one failed test. */
const MAX_REASON = 2_000;
const PASSED_ON = ["PATH", "HOME", "TMPDIR", "LANG"];

/** What a test command reported. `problem` says why a report can't be read. */
type Reports = { isThere: boolean; tests: TestResult[]; problem: string | null };
const NONE: Reports = { isThere: false, tests: [], problem: null };

/** Prints what the iOS simulator reported as JSON. */
const READ_RESULTS = 'xcrun xcresulttool get test-results tests --path "$MAKET_REPORT.xcresult" > "$MAKET_REPORT.json"';

/** Runs commands on this computer. `folder` holds the reports while a command runs. No agent can write there. The time limit counts by the clock `now`, without the time asleep. A command sees only the variables in PASSED_ON, MAKET_REPORT and `env`. */
export const createLocalChecks = (o: { folder: string; env?: Record<string, string>; now?: () => number }): Checks => {
  /** The process groups of the commands that run now. */
  const groups = new Set<number>();
  const running = new Set<Promise<unknown>>();
  let isStopped = false;

  /** The commands of a guide that run now. Each function ends one of them. */
  const kept = new Set<() => Promise<void>>();
  const known = (): Record<string, string> => ({ ...Object.fromEntries(PASSED_ON.flatMap((name) => (process.env[name] === undefined ? [] : [[name, process.env[name]]]))), ...o.env });
  const now = o.now ?? Date.now;
  const checkMayStart = (): void => {
    if (isStopped) throw new Error("The checks were stopped, so this command did not start.");
  };
  /** `stopAll` waits for this job. */
  const counted = <T>(job: Promise<T>): Promise<T> => {
    const done = job.finally(() => running.delete(done));
    running.add(done);
    return done;
  };

  /** Runs the command. `read` reads what it wrote to the file in MAKET_REPORT, or beside it. */
  const withReports = (input: Input, read: (file: string) => Promise<Reports>): Promise<Ended & { reports: Reports }> => counted(reported(input, read));
  const reported = async (input: Input, read: (file: string) => Promise<Reports>): Promise<Ended & { reports: Reports }> => {
    let folder: string | null = null;
    try {
      const all = join(o.folder, "reports");
      await mkdir(all, { recursive: true });
      folder = await mkdtemp(join(all, "r-"));
      const file = join(folder, "report.xml");
      await stat(input.dir);
      checkMayStart();
      const ended = await execute(input, { ...known(), MAKET_REPORT: file }, now, groups);
      return { ...ended, reports: await read(file) };
    } catch (e) {
      return { exitCode: null, stopped: false, output: (e as Error).message, reports: NONE };
    } finally {
      if (folder !== null) await rm(folder, { recursive: true, force: true });
    }
  };

  /** A JUnit report. Many test commands write the reason of a failure only there. */
  const readJUnit = async (file: string): Promise<Reports> => {
    const xml = await readFile(file, "utf8").catch(() => "");
    return xml.trim() === "" ? NONE : { ...NONE, isThere: true, tests: testsIn(xml) };
  };

  /** The report folder of the iOS simulator. Only a program of Xcode can read it. */
  const readResults = async (file: string, timeLimitMs: number): Promise<Reports> => {
    if (!(await stat(`${file}.xcresult`).then(() => true, () => false))) return NONE;
    checkMayStart();
    const { exitCode, output } = await execute({ dir: dirname(file), command: READ_RESULTS, timeLimitMs }, { ...known(), MAKET_REPORT: file }, now, groups);
    const json = await readFile(`${file}.json`, "utf8").catch(() => "");
    const tests = exitCode === 0 ? readTestResults(json) : null;
    return tests !== null ? { isThere: true, tests, problem: null }
      : { isThere: true, tests: [], problem: `The report of the simulator can't be read:\n${[output, json.slice(0, MAX_REASON)].join("\n").trim()}` };
  };

  /** Every report that exists. Swift writes the tests of its two test libraries to two files. */
  const readAll = (timeLimitMs: number) => async (file: string): Promise<Reports> => {
    const all = [await readJUnit(file), await readJUnit(file.replace(/\.xml$/, "-swift-testing.xml")), await readResults(file, timeLimitMs)];
    return { isThere: all.some((r) => r.isThere), tests: all.flatMap((r) => r.tests), problem: all.find((r) => r.problem !== null)?.problem ?? null };
  };

  return {
    stopAll: async () => {
      isStopped = true;
      for (const group of groups) killGroup(group);
      for (const end of kept) void end();
      await Promise.allSettled([...running]);
    },
    run: async (input) => {
      const { exitCode, stopped, output } = await withReports(input, async () => NONE);
      return { ok: exitCode === 0 && !stopped, output };
    },
    follow: (input) => counted(followGuide(input, { env: known(), now, kept, checkMayStart })),
    tests: async (input): Promise<TestRun> => {
      const { exitCode, stopped, output, reports: { isThere, tests, problem } } = await withReports(input, readAll(input.timeLimitMs));
      const reasons = tests.filter((t) => !t.passed).map((t) => `${t.name}\n${t.reason.slice(0, MAX_REASON)}\n`);
      return {
        // A command that fails although no test failed has another problem, such as a file that can't be read.
        finished: !stopped && isThere && problem === null && (exitCode === 0 || tests.some((t) => !t.passed)),
        tests: tests.map(({ name, passed }) => ({ name, passed })),
        output: [output, ...reasons, ...(problem === null ? [] : [problem])].join("\n").trim().slice(-MAX_OUTPUT),
        ...(!stopped && !isThere && exitCode === 0 ? { isWithoutReport: true } : {}),
      };
    },
  };
};
