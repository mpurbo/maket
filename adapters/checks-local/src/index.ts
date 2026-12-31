import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Checks } from "@maket/contracts";
import { followGuide } from "./guide.ts";
import { failuresIn, parseJUnit } from "./junit.ts";
import { execute, killGroup, MAX_OUTPUT } from "./processes.ts";
import type { Ended, Input } from "./processes.ts";

export { parseJUnit } from "./junit.ts";

/** How much is kept of the reason of one failed test. */
const MAX_REASON = 2_000;
const PASSED_ON = ["PATH", "HOME", "TMPDIR", "LANG"];

/** Runs commands on this computer. The time limit counts by the clock `now`, without the time asleep. A command sees only the variables in PASSED_ON, MAKET_REPORT and `env`. */
export const createLocalChecks = (o: { env?: Record<string, string>; now?: () => number } = {}): Checks => {
  /** The process groups of the commands that run now. */
  const groups = new Set<number>();
  const running = new Set<Promise<unknown>>();
  let isStopped = false;

  /** The commands of a guide that keep running. Each function ends one of them. */
  const services = new Set<() => Promise<void>>();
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

  /** Runs the command, and reads the report that it wrote to MAKET_REPORT. */
  const withReport = (input: Input): Promise<Ended & { report: string }> => counted(reported(input));
  const reported = async (input: Input): Promise<Ended & { report: string }> => {
    const folder = await mkdtemp(join(tmpdir(), "maket-report-"));
    const file = join(folder, "report.xml");
    try {
      await stat(input.dir);
      checkMayStart();
      const ended = await execute(input, { ...known(), MAKET_REPORT: file }, now, groups);
      return { ...ended, report: await readFile(file, "utf8").catch(() => "") };
    } catch (e) {
      return { exitCode: null, stopped: false, output: (e as Error).message, report: "" };
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  };

  return {
    stopAll: async () => {
      isStopped = true;
      for (const group of groups) killGroup(group);
      for (const end of services) void end();
      await Promise.allSettled([...running]);
    },
    run: async (input) => {
      const { exitCode, stopped, output } = await withReport(input);
      return { ok: exitCode === 0 && !stopped, output };
    },
    follow: (input) => counted(followGuide(input, { env: known(), now, groups, services, checkMayStart })),
    tests: async (input) => {
      const { exitCode, stopped, output, report } = await withReport(input);
      const tests = parseJUnit(report);
      // A command that fails although no test failed has another problem, such as a file that can't be read.
      // Many test commands write the reason of a failure only to the report.
      const reasons = failuresIn(report).map((f) => `${f.name}\n${f.reason.slice(0, MAX_REASON)}\n`);
      const hasReport = report.trim() !== "";
      return {
        finished: !stopped && hasReport && (exitCode === 0 || tests.some((t) => !t.passed)), tests, output: [output, ...reasons].join("\n").trim().slice(-MAX_OUTPUT),
        ...(!stopped && !hasReport && exitCode === 0 ? { isWithoutReport: true } : {}),
      };
    },
  };
};
