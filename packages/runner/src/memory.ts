import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { EventSchema } from "@maket/contracts";
import { GUIDE, guideText } from "@maket/description";
import type { BuildResult, Command, Event, Files, GuideResult, Harness, PlanResult, Problem, Role, SessionEvent, SessionRequest, ShapeResult, Task, TestRun } from "@maket/contracts";
import { notesFiles } from "../../description/src/fixture.ts";
import { createRunner } from "./index.ts";
import type { Options, Ports, Runner } from "./index.ts";

// Test helper: ports in memory. Everything works, unless a test replaces an answer.

const base = mkdtempSync(join(tmpdir(), "maket-runner-"));
process.once("exit", () => rmSync(base, { recursive: true, force: true }));

const task = (id: string, part: string | null, behaviours: string[], needs: string[] = []): Task =>
  ({ id, title: `Build ${id}`, part, behaviours, paths: [`${part ?? "e2e"}/**`], needs, steps: 3 });

export const tasks: Task[] = [
  task("service-notes", "service", ["notes.add/1", "notes.add/2", "notes.list/1"]),
  task("cli-notes", "cli", ["notes.add/3", "notes.list/2"]),
  task("e2e-notes", null, ["notes.add/4"], ["service-notes", "cli-notes"]),
];

export const shaped: ShapeResult = { files: Object.entries(notesFiles).map(([path, text]) => ({ path, text })), questions: [] };
/** What an agent returns that writes the guide of the example. */
export const operates: GuideResult = {
  title: "Operate Notes", intro: "How to start the notes service.",
  start: [{ text: "Start the notes service.", run: "node service/src/main.ts", expect: "listens", stays: true }], test: [{ text: "List all notes.", run: "node cli/src/main.ts list" }],
  stop: [{ text: "Press Ctrl+C.", person: true }], configure: [], problems: [],
};
/** The description of the example, with a guide that Maket has checked. */
export const withGuide: Files = {
  ...notesFiles,
  [GUIDE]: guideText({ ...operates, warning: false, checked: { at: "2026-12-31T10:57:00.000Z", passed: true }, temporary: [] }),
};
export const planned: PlanResult = { tasks };
export const built: BuildResult = { summary: "Done", decisions: [], standIns: [] };
const results: Record<Role, unknown> = { shape: shaped, read: { answers: [], unclear: [] }, plan: planned, build: built, review: { approved: true, findings: [] }, answer: { answer: "The request asks for it." }, guide: operates };

/** The answer of one session: a result, or how the session ends. `message` is null, except when it is resumed. */
export type Answer = (r: SessionRequest, message: string | null) => { result: unknown } | Extract<SessionEvent, { kind: "ended" }> | "hangs";
export const answers = (other: Record<string, unknown> = {}): Answer => (r) => ({ result: r.id in other ? other[r.id] : results[r.role] });

export type Memory = {
  ports: Ports;
  repo: string;
  /** What the store holds. */
  log: Event[];
  main: Files;
  /** What was committed below maket/sources. */
  sources: Files;
  /** What was called, in order, for example "mergeTask cli-notes". */
  calls: string[];
  /** The messages of the commits of the description. */
  messages: string[];
  requests: SessionRequest[];
  /** The messages of the sessions that were continued. */
  resumed: string[];
  /** The ids of these sessions, in the same order. */
  continued: string[];
  notifications: string[];
  changeDir: string;
};

export const memory = (o: { answer?: Answer; main?: Files; log?: Event[]; ports?: (m: Memory) => Partial<Ports> } = {}): Memory => {
  const root = mkdtempSync(join(base, "m-"));
  const folder = (...names: string[]): string => {
    const dir = join(root, ...names);
    mkdirSync(dir, { recursive: true });
    return dir;
  };
  const calls: string[] = [];
  const messages: string[] = [];
  const requests: SessionRequest[] = [];
  const resumed: string[] = [];
  const continued: string[] = [];
  const notifications: string[] = [];
  const log = [...(o.log ?? [])];
  // A log that names a saved proposal belongs to a change that has these pages already.
  const saved = log.findLast(({ data: d }) => d.kind === "effect-requested" && d.request.kind === "commit-proposal")?.data;
  const pages = saved?.kind === "effect-requested" && saved.request.kind === "commit-proposal" ? saved.request.result.files : [];
  const state: { main: Files; change: Files } = { main: o.main ?? {}, change: Object.fromEntries(pages.map((f) => [f.path, f.text])) };
  const answer = o.answer ?? answers();
  const called = <T>(name: string, value: T): T => {
    calls.push(name);
    return value;
  };

  const stopped = new Map<string, () => void>();
  const session = async function* (r: SessionRequest, id: string, message: string | null): AsyncIterable<SessionEvent> {
    yield { kind: "started", session: id };
    yield { kind: "usage", tokens: 100 };
    const given = answer(r, message);
    if (given === "hangs") {
      await new Promise<void>((done) => stopped.set(id, done));
      yield { kind: "ended", outcome: "stopped" };
    } else yield "kind" in given ? given : { kind: "ended", outcome: "finished", result: given.result };
  };
  const harness: Harness = {
    describe: () => ({ schema: false, sandbox: false, limits: false, cost: false, resume: true }),
    check: async () => ({ ready: true }),
    run: (r) => {
      requests.push(r);
      return session(r, r.id, null);
    },
    resume: (r, id, message) => {
      resumed.push(message);
      continued.push(id);
      return session(r, id, message);
    },
    stop: async (id) => stopped.get(id)?.(),
  };

  const testRun = (passed: boolean, behaviours: string[]): TestRun =>
    ({ finished: true, tests: behaviours.map((b) => ({ name: `[${b}] works`, passed })), output: "" });

  const m: Memory = {
    repo: folder("repo"), changeDir: folder("change"), log, calls, messages, requests, resumed, continued, notifications,
    get main() { return state.main; },
    sources: {},
    ports: {
      harness: { shape: harness, read: harness, plan: harness, build: harness, review: harness, answer: harness, guide: harness },
      store: { append: async (events) => void log.push(...events), read: async () => [...log] },
      computer: { power: async () => ({ percent: null, isOnPower: true }), keepAwake: () => () => {} },
      scanner: { scan: async () => ({ imports: [], notChecked: [] }) },
      notifier: { notify: async (text) => void notifications.push(text) },
      checks: {
        stopAll: async () => {},
        follow: async () => ({ ok: true }),
        run: async () => ({ ok: true, output: "" }),
        // The folder of a task has its name. Its behaviours work there, fail on the base with its tests, and are not tested on the base.
        tests: async ({ dir }) => {
          const name = basename(dir);
          return testRun(!name.endsWith(".tests"), tasks.find((t) => t.id === name.replace(/(\.earlier)?\.tests$/, ""))?.behaviours ?? []);
        },
      },
      workspace: {
        description: async (from) => state[from],
        openChange: async (change) => called(`openChange ${change}`, undefined),
        commitDescription: async (files, message, sources = {}) => {
          messages.push(message);
          state.change = files;
          Object.assign(m.sources, sources);
          return called("commitDescription", "commit-0");
        },
        prepareTask: async (id) => called(`prepareTask ${id}`, { dir: folder("tasks", id) }),
        taskDir: async (id) => folder("tasks", id),
        commitTask: async (id) => called(`commitTask ${id}`, { changed: ["src/a.ts", "test/a.test.ts"].map((f) => `${tasks.find((t) => t.id === id)?.part ?? "e2e"}/${f}`) }),
        taskDiff: async (id) => `diff --git a/${id}.ts b/${id}.ts\n+// The code of ${id}\n`,
        baseOf: async (id, paths) => ({ dir: folder("tasks", `${id}.${paths.length === 0 ? "base" : "tests"}`) }),
        earlierBase: async (id, _commit, isWanted) => ({ dir: folder("tasks", `${id}.earlier${isWanted(`${tasks.find((t) => t.id === id)?.part ?? "e2e"}/test/a.test.ts`) ? ".tests" : ""}`) }),
        mergeTask: async (id, check): Promise<{ commit: string } | { problems: Problem[] }> => {
          calls.push(`mergeTask ${id}`);
          const problems = await check(m.changeDir);
          return problems.length > 0 ? { problems } : { commit: `merge-${id}` };
        },
        closeChange: async () => {
          state.main = state.change;
          return called("closeChange", { commit: "main-1" });
        },
        changeDir: async () => m.changeDir,
        cleanCopy: async () => called("cleanCopy", { dir: folder("copy") }),
        copyMain: async (shared) => called(`copyMain ${shared}`, { folder: `${shared}/notes` }),
      },
    },
  };
  m.ports = { ...m.ports, ...o.ports?.(m) };
  return m;
};

/** A runner with these ports. Its clock moves one second with each event that comes in. */
export const runnerFor = (m: Memory, limits: Options["limits"] = {}, batteryPercent: () => Promise<number> = async () => 20, more: Partial<Options> = {}): Runner => {
  let clock = Date.parse("2026-12-24T10:00:00.000Z");
  return createRunner({ ports: m.ports, repo: m.repo, now: () => new Date((clock += 1000)), batteryPercent, ...more,
    // Many events in one second look like sleep to this clock.
    limits: { readyDelaysMs: [0], afterResetMs: 0, gapMs: Infinity, ...limits },
  });
};

const recorded = (file: string): Event[] =>
  readFileSync(new URL(`./logs/${file}.jsonl`, import.meta.url), "utf8").trimEnd().split("\n").map((line) => EventSchema.parse(JSON.parse(line)));

/** The log of a run of the example, recorded with milestone 1: complete, before any answer, or after the first of two answers. */
export const milestone1Log = (name: "complete" | "waiting" | "one-answer"): Event[] => recorded(`milestone-1-${name}`);

/** The log of a run of the example, recorded with milestone 1b: complete, before the decision, or killed while two tasks were built. */
export const milestone1bLog = (name: "complete" | "waiting" | "building"): Event[] => recorded(`milestone-1b-${name}`);

/** The log of a run of the example, recorded with milestone 2: complete, before the decision, or killed while two tasks were built. */
export const milestone2Log = (name: "complete" | "waiting" | "building"): Event[] => recorded(`milestone-2-${name}`);

/** The log of a run of the example, recorded with milestone 3a: complete, before the decision, or killed while two tasks were built. */
export const milestone3aLog = (name: "complete" | "waiting" | "building"): Event[] => recorded(`milestone-3a-${name}`);

/** The log of a run of the example with its source document, recorded with milestone 3b: complete, before the decision, or killed while two tasks were built. */
export const milestone3bLog = (name: "complete" | "waiting" | "building"): Event[] => recorded(`milestone-3b-${name}`);

/** The owner's decision about a proposal. What is left out is empty. */
export const decide = (proposal: number, o: { request?: string; answers?: Record<string, string>; verdict?: "approved" | "changes-requested" | null; text?: string | null } = {}): Command =>
  ({ kind: "decision-sent", request: o.request ?? "c1", proposal, answers: o.answers ?? {}, verdict: o.verdict ?? null, text: o.text ?? null, by: "owner" });

/** A runner that got the request, and has done everything that it can do before a decision. */
export const waiting = async (m: Memory): Promise<Runner> => {
  const runner = runnerFor(m);
  await runner.start();
  await runner.send({ kind: "change-requested", change: "c1", text: "Save notes", by: "owner" });
  await runner.idle();
  return runner;
};
