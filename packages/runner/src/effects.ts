import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as sleep } from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";
import { itemsBeforeRun, riskAreas } from "@maket/attention";
import { checkCoverage, compareWithCode, coverageText, GUIDE, guideText, pageChanges, parseDescription, structuralChanges } from "@maket/description";
import type { BuildResult, Cause, Checks, Computer, Description, Effect, EndToEnd, Fact, Harness, NewPackage, Notifier, PartPage, Problem, Progress, ProposedDecision, Readiness, ReadResult, Role, Scanner, SessionRequest, ShapeResult, StandIn, StructuralChange, Store, Task, Wait, Workspace } from "@maket/contracts";
import { questionOf, snapshot } from "@maket/engine";
import type { State } from "@maket/engine";
import { checkTasks, matches } from "@maket/planning";
import { answerPrompt } from "./answer.ts";
import type { Awake } from "./awake.ts";
import { checkOnCopy, guidePrompt } from "./guide.ts";
import { buildFolder, ignoreBuildFolder } from "./build-folder.ts";
import { fromElsewhere, newPackages } from "./packages.ts";
import { checkProposal, isEmpty, newBehaviours, withProposal } from "./pages.ts";
import { buildPrompt, continueMessage, planPrompt, reviewPrompt, shapePrompt } from "./prompts.ts";
import { plainPage, readPrompt } from "./reader.ts";
import type { ReaderPage } from "./reader.ts";
import { runSession } from "./session.ts";
import type { Running } from "./session.ts";
import { commandsFor, toolchainsOf } from "./toolchain.ts";
import { checkFailureOf, failureOf, verifyTask } from "./verify.ts";

/** `harness` is set per role, so that another harness can review. */
export type Ports = { harness: Record<Role, Harness>; workspace: Workspace; checks: Checks; store: Store; scanner: Scanner; notifier: Notifier; computer: Computer };
export type Limits = {
  sessionMs: number;
  commandMs: number;
  /** The times between two questions whether the harness is available. The last one repeats. */
  readyDelaysMs: number[];
  /** The time between two tries when a plan limit has no time. */
  limitDelayMs: number;
  /** How long after the end of a plan limit the next try is. */
  afterResetMs: number;
  /** How often a wait looks at the time of day. The clock jumps when the computer sleeps. */
  clockMs: number;
  /** How often Maket looks whether the computer was asleep. */
  tickMs: number;
  /** How often the harness is asked about itself while nothing waits for it. */
  readinessMs: number;
  /** Two looks that are further apart than this mean that the computer was asleep. */
  gapMs: number;
};

/** What an effect may use. The functions give the state at the moment of the call. */
export type Shell = {
  ports: Ports;
  repo: string;
  limits: Limits;
  now(): Date;
  running: Running;
  awake: Awake;
  /** Hears what the agent of an effect does now. */
  report(effect: string, text: string): void;
  /** Without power, no agent starts when the battery is below this level. */
  batteryPercent(): Promise<number>;
  /** Null when a plan covers the use. Otherwise each use costs money, and this is the limit for a request that has none. */
  paidByUse(): Promise<{ limitUsd: number | null } | null>;
  /** Sets the spending limit of the open request, because the settings ask for one. */
  setLimit(usd: number): Promise<void>;
  /** Where a copy of main goes when a request is complete, or null. */
  sharedFolder(): Promise<string | null>;
  /** Whether a guide says at its top that it is only for trying the product. */
  hasWarning: boolean;
  /** The span of this effect, when somebody collects traces. */
  traceParent(effect: string): Pick<SessionRequest, "traceParent">;
  /** Asks the harness of a role whether it is available, and keeps the answer. */
  check(role: Role): Promise<Readiness>;
  /** Aborted when the runner stops. */
  signal: AbortSignal;
  state(): State;
  /** The behaviours that the current change must build. */
  required(): string[];
  /** The commit with the description of the current change, from before its first task. Null when no change is open. */
  described(): string | null;
  /** Records what is known about an effect before it has ended. */
  tell(p: Progress): Promise<void>;
  /** Whether the current change has a branch. */
  isOpen(): boolean;
};

type EffectOf<K extends Effect["kind"]> = Extract<Effect, { kind: K }>;

const firstLine = (text: string): string => {
  const line = text.trim().split(/\r?\n/)[0] ?? "";
  return line.length > 72 ? `${line.slice(0, 69)}...` : line;
};

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

const describe = (problems: Problem[]): string => problems.map((p) => `${p.where}: ${p.what}`).join("\n");

const descriptionOfChange = async (s: Shell): Promise<Description> => {
  const parsed = parseDescription(await s.ports.workspace.description("change"));
  if (!parsed.ok) throw new Error(`The description of the change can't be read.\n${describe(parsed.problems)}`);
  return parsed.value;
};

const descriptionOfMain = async (s: Shell): Promise<Description | null> => {
  const parsed = parseDescription(await s.ports.workspace.description("main"));
  return parsed.ok ? parsed.value : null;
};

const taskOf = (s: Shell, id: string): Task => {
  const task = s.state().tasks.find((t) => t.id === id);
  if (task === undefined) throw new Error(`There is no task ${id}.`);
  return task;
};

/** The page that says how a task is tested. */
const targetOf = (task: Task, d: Description): Pick<PartPage, "tests" | "commands"> => {
  const target: PartPage | EndToEnd | null | undefined = task.part === null ? d.system.endToEnd : d.parts.find((p) => p.id === task.part);
  if (target === null || target === undefined) throw new Error(`The description has no page for the part of the task ${task.id}.`);
  return target;
};

// Sessions

/** The pages that the latest proposal adds or changes, as a person sees them. */
const pagesToRead = async (s: Shell): Promise<ReaderPage[]> => {
  const proposal = s.state().proposal;
  if (proposal === null) throw new Error("There is no proposal to read.");
  const main = await s.ports.workspace.description("main");
  const next = withProposal(main, proposal.result);
  const parsed = parseDescription(next);
  if (!parsed.ok) throw new Error(`The proposal can't be read.\n${describe(parsed.problems)}`);
  return Object.keys(next).filter((path) => next[path] !== main[path]).flatMap((path) => {
    const page = plainPage(parsed.value, path);
    return page === null ? [] : [{ path, ...page }];
  });
};

const prepareSession = async (s: Shell, e: EffectOf<"run-session">): Promise<Pick<SessionRequest, "cwd" | "prompt" | "toolchains">> => {
  const { workspace } = s.ports;
  const { notes } = e;
  if (e.role === "shape") {
    const prompt = shapePrompt({ request: s.state().change?.text ?? "", files: await workspace.description("main"), notes, latest: s.state().proposal?.result ?? null, source: s.state().source });
    return { cwd: s.isOpen() ? await workspace.changeDir() : s.repo, prompt };
  }
  if (e.role === "answer") {
    const { change, source, proposal, questions } = s.state();
    const question = questionOf(s.state(), e);
    if (change === null || proposal === null || question === null) throw new Error("The proposal of this question does not wait any more.");
    const files = await workspace.description("main");
    return { cwd: s.repo, prompt: answerPrompt({ request: change.text, source, files, proposal: proposal.result, earlier: questions.filter((q) => q.state === "answered"), question: question.text }) };
  }
  if (e.role === "read") return { cwd: s.repo, prompt: readPrompt(await pagesToRead(s)) };
  const description = await descriptionOfChange(s);
  if (e.role === "plan") return { cwd: await workspace.changeDir(), prompt: planPrompt({ description, behaviours: s.required(), notes }) };
  if (e.role === "guide") return { cwd: await workspace.changeDir(), prompt: guidePrompt({ description, standIns: s.state().standIns, notes }) };
  if (e.task === null) throw new Error(`The session ${e.id} has no task.`);
  const input = { task: taskOf(s, e.task), description, notes };
  // A review needs the code of the task, which is not in the change yet.
  const cwd = await workspace.taskDir(e.task);
  if (e.role === "review") return { cwd, prompt: reviewPrompt({ ...input, diff: await workspace.taskDiff(e.task) }) };
  const others = s.state().tasks.filter((t) => t.id !== e.task).flatMap((t) => t.behaviours.map((id) => ({ id, part: t.part })));
  const toolchains = toolchainsOf(commandsFor(input.task, description));
  return { cwd, prompt: buildPrompt({ ...input, standIns: s.state().standIns, others }), ...(toolchains.length === 0 ? {} : { toolchains }) };
};

/** After a wait for the battery, the level must be this much higher. Otherwise the next agent would make it low again soon. */
const BATTERY_STEP = 5;

/** Why no agent may start on this battery, or null. */
const lowBattery = async (s: Shell, step = 0): Promise<string | null> => {
  const { percent, isOnPower } = await s.ports.computer.power();
  const lowest = await s.batteryPercent();
  return isOnPower || percent === null || percent >= lowest + step
    ? null
    : `The battery is at ${percent} percent, and the computer has no power supply. Maket starts no agent below ${lowest} percent.`;
};

/** Whether this session was given no budget, but must have one. The owner can have changed the way to pay after the request began. */
const needsLimit = async (s: Shell, e: EffectOf<"run-session">): Promise<boolean> => {
  if (e.budgetUsd !== undefined || s.state().isUnlimited) return false;
  const usd = (await s.paidByUse())?.limitUsd ?? null;
  if (usd !== null && s.state().limitUsd === null) await s.setLimit(usd);
  return usd !== null;
};

const NOTHING_UNCLEAR: ReadResult = { answers: [], unclear: [] };

const session = async (s: Shell, e: EffectOf<"run-session">): Promise<Fact> => {
  // Without a page to read, no agent starts.
  if (e.role === "read" && (await pagesToRead(s)).length === 0) return { effect: e.id, kind: "session-ended", outcome: "finished", result: NOTHING_UNCLEAR, reason: null, tokens: 0 };
  // The session is held, and starts at once with its share.
  if (await needsLimit(s, e)) return { effect: e.id, kind: "session-ended", outcome: "interrupted", cause: "budget", result: null, reason: "Each use is paid now, so the request gets a spending limit first.", tokens: 0 };
  const low = await lowBattery(s);
  if (low !== null) return { effect: e.id, kind: "session-ended", outcome: "interrupted", cause: "battery", result: null, reason: low, tokens: 0 };
  const { cwd, prompt, ...needs } = await prepareSession(s, e);
  const files = buildFolder(s.repo);
  const resume = e.resume === undefined ? null : { session: e.resume.session, message: continueMessage(e.resume.because) };
  // The file holds what the agent receives now.
  await files.context(e.id, resume?.message ?? prompt);
  const end = await runSession(s.ports.harness[e.role], {
    id: e.id, role: e.role, task: e.task, attempt: e.attempt, cwd, prompt, canWrite: e.role === "build", ...needs, ...(e.role === "read" ? { canRead: false } : {}), timeLimitMs: s.limits.sessionMs,
    ...(e.budgetUsd === undefined ? {} : { budgetUsd: e.budgetUsd }), ...s.traceParent(e.id),
  }, resume, s, ({ session: id, command }) => s.tell({ effect: e.id, kind: "session-started", session: id, ...(command === undefined ? {} : { command }) }));
  await files.result(e.id, end);
  return { effect: e.id, kind: "session-ended", ...end };
};

// Shaping and planning

/** The new and changed decisions of a proposal. One without an origin counts as a decision of the agent, so that none is shown as the owner's by mistake. */
const decisionsOf = ({ origins = [] }: ShapeResult, changes: StructuralChange[], d: Description): ProposedDecision[] =>
  d.decisions.filter(({ id }) => changes.some((c) => c.kind === "decision-changed" && c.id === id)).map(({ id, title, body }) => {
    const origin = origins.find((o) => o.decision === id);
    return { id, title, text: body, from: origin?.from ?? "agent", question: origin?.question ?? null };
  });

const proposalChecked = async (s: Shell, e: EffectOf<"check-proposal">): Promise<Fact> => {
  const files = await s.ports.workspace.description("main");
  const { source, decisions } = s.state();
  const checked = checkProposal(files, e.result);
  // Pages with problems can often be read, and then the agent learns everything at once.
  const read = parseDescription(withProposal(files, e.result));
  const problems = [...(checked.ok ? [] : checked.problems), ...(source === null || !read.ok ? [] : checkCoverage(source, e.result.coverage, read.value))];
  if (!checked.ok || problems.length > 0) return { effect: e.id, kind: "proposal-checked", problems, changes: [], items: [] };
  const main = await descriptionOfMain(s);
  const changes = structuralChanges(main, checked.value);
  const inSource = source === null ? null : { included: (e.result.coverage ?? []).filter((c) => c.status === "included").length, all: source.entries.length };
  return { effect: e.id, kind: "proposal-checked", problems: [], changes, items: itemsBeforeRun(e.result.questions, changes, decisions, inSource), pages: pageChanges(main, checked.value), decisions: decisionsOf(e.result, changes, checked.value) };
};

const commitProposal = async (s: Shell, e: EffectOf<"commit-proposal">): Promise<Fact> => {
  const { workspace } = s.ports;
  const change = s.state().change;
  if (change === null) throw new Error("No change is active.");
  const files = withProposal(await workspace.description("main"), e.result);
  await workspace.openChange(change.id);
  await ignoreBuildFolder(await workspace.changeDir());
  const { source } = s.state();
  const parsed = parseDescription(files);
  if (!parsed.ok) throw new Error(`The proposal can't be read.\n${describe(parsed.problems)}`);
  const sources = source === null ? {} : {
    [`${change.id}/${source.name}`]: source.text, [`${change.id}/coverage.md`]: coverageText(source, e.result.coverage ?? [], parsed.value),
  };
  const commit = await workspace.commitDescription(files, `Describe: ${firstLine(change.text)}`, sources);
  return { effect: e.id, kind: "proposal-committed", commit, behaviours: newBehaviours(await descriptionOfMain(s), await descriptionOfChange(s)) };
};

const planChecked = async (s: Shell, e: EffectOf<"check-plan">): Promise<Fact> => {
  const { tasks } = e.result;
  return { effect: e.id, kind: "plan-checked", problems: checkTasks(tasks, await descriptionOfChange(s), s.required()), tasks };
};

// Tasks

/** Checks what the agent says about temporary solutions: the new ones, and the ones in `inUse` that it replaced. */
const checkStandIns = ({ standIns, replaced = [] }: BuildResult, inUse: StandIn[], d: Description): Problem[] => {
  const known = new Set(d.features.flatMap((f) => f.behaviours).map((b) => b.id));
  const about = (id: string, ...what: string[]): Problem[] => what.map((w) => ({ where: `temporary solution ${id}`, what: w }));
  return [
    ...standIns.flatMap((i) => about(
      i.id,
      ...i.behaviours.filter((b) => !known.has(b)).map((b) => `The behaviour ${b} does not exist`),
      ...(isEmpty(i.title) ? ["It has no title"] : []),
      ...(isEmpty(i.effect) ? ["It has no effect"] : []),
      ...(replaced.includes(i.id) ? [`The temporary solution ${i.id} is both new and replaced`] : []),
    )),
    ...replaced.filter((id) => !inUse.some((i) => i.id === id)).flatMap((id) => about(id, `The temporary solution ${id} is not in use`)),
  ];
};

/** What the task changed in the package.json files: the new packages, and those that do not come from the registry. */
const packagesOf = async (changed: string[], baseDir: string, headDir: string): Promise<{ packages: NewPackage[]; problems: Problem[] }> => {
  const read = (dir: string, file: string): Promise<string | null> => readFile(join(dir, file), "utf8").catch(() => null);
  const found = await Promise.all(changed.filter((file) => /(^|\/)package\.json$/.test(file)).map(async (file) => {
    const [before, after] = [await read(baseDir, file), await read(headDir, file)];
    return after === null ? { packages: [], problems: [] } : { packages: newPackages(before, after, file), problems: fromElsewhere(before, after, file) };
  }));
  return { packages: found.flatMap((f) => f.packages), problems: found.flatMap((f) => f.problems) };
};

const verify = async (s: Shell, e: EffectOf<"verify-task">): Promise<Fact> => {
  const { workspace, checks } = s.ports;
  const task = taskOf(s, e.task);
  const description = await descriptionOfChange(s);
  const target = targetOf(task, description);
  const { changed } = await workspace.commitTask(task.id, firstLine(task.title));
  const isTest = (file: string): boolean => target.tests.some((pattern) => matches(file, pattern));
  const { dir: baseDir } = await workspace.baseOf(task.id, []);
  const { dir: baseWithTestsDir } = await workspace.baseOf(task.id, changed.filter(isTest));
  const headDir = await workspace.taskDir(task.id);
  // The tests can change these files, so they are read before.
  const { packages, problems: elsewhere } = await packagesOf(changed, baseDir, headDir);
  const described = s.described();
  const isAnyMerged = s.state().tasks.some((t) => t.status === "merged");
  const report = await verifyTask({
    task, target, changed, headDir, baseDir, baseWithTestsDir, checks, timeLimitMs: s.limits.commandMs,
    // Before the first merge, the base of a task is the code from before the request.
    earlierBase: described === null || !isAnyMerged ? null : async () => ({
      dir: (await workspace.earlierBase(task.id, described, () => false)).dir,
      // Also the tests that earlier tasks wrote. This task can have left them as they are.
      withTestsDir: (await workspace.earlierBase(task.id, described, isTest)).dir,
    }),
  });
  const problems = [...checkStandIns(e.result, s.state().standIns, description), ...elsewhere, ...report.problems];
  return {
    effect: e.id, kind: "task-verified", standIns: e.result.standIns, ...(e.result.replaced === undefined ? {} : { replaced: e.result.replaced }), risks: riskAreas(description.system.risks, changed),
    report: { ...report, ok: problems.length === 0, problems },
    ...(packages.length === 0 ? {} : { packages }),
  };
};

const isAnyIn = (files: string[], patterns: string[]): boolean => files.some((file) => patterns.some((pattern) => matches(file, pattern)));

const hasFiles = async (dir: string, patterns: string[]): Promise<boolean> => isAnyIn(await readdir(dir, { recursive: true }), patterns);

/**
 * `files` holds the patterns of the test files. While none exists, a command that succeeds needs no report: a part can be merged before another one is built.
 * `isKept` says whether the files stay in the folder, so that a person can repeat a failure there.
 */
const runTests = async (s: Shell, i: { dir: string; command: string; files: string[]; where: string; isKept: boolean }): Promise<Problem[]> => {
  const { dir, command, files, where, isKept } = i;
  const run = await s.ports.checks.tests({ dir, command, timeLimitMs: s.limits.commandMs });
  if (run.isWithoutReport === true && !(await hasFiles(dir, files))) return [];
  const what = failureOf(command, run, isKept ? dir : null);
  return what === null ? [] : [{ where, what }];
};

/** Runs each different check command once. A part that nobody has built yet has no files, and can't stop a merge. `files` is what was there before any command ran. */
const runChecks = async (s: Shell, dir: string, parts: PartPage[], files: string[]): Promise<Problem[]> => {
  const problems: Problem[] = [];
  const built = parts.filter((p) => p.commands.check !== null && isAnyIn(files, p.paths));
  for (const command of new Set(built.map((p) => p.commands.check!))) {
    const { ok, output } = await s.ports.checks.run({ dir, command, timeLimitMs: s.limits.commandMs });
    if (!ok) problems.push({ where: built.filter((p) => p.commands.check === command).map((p) => p.id).join(", "), what: checkFailureOf(command, output) });
  }
  return problems;
};

/** Runs the tests and the check commands of every part, and compares the imports in the code with the description. `notChecked` holds the parts whose imports can't be read. */
const checkMerged = async (s: Shell, dir: string): Promise<{ problems: Problem[]; notChecked: string[] }> => {
  const description = await descriptionOfChange(s);
  const commands = [...new Set(description.parts.map((p) => p.commands.test))];
  const problems: Problem[] = [];
  const before = await readdir(dir, { recursive: true });
  // One after the other, because two parts may use the same port or file.
  for (const command of commands) {
    const parts = description.parts.filter((p) => p.commands.test === command);
    problems.push(...await runTests(s, { dir, command, files: parts.flatMap((p) => p.tests), where: parts.map((p) => p.id).join(", "), isKept: false }));
  }
  problems.push(...await runChecks(s, dir, description.parts, before));
  const scan = await s.ports.scanner.scan(dir, description.parts);
  return { problems: [...problems, ...compareWithCode(description, scan)], notChecked: scan.notChecked };
};

const merge = async (s: Shell, e: { id: string; task: string }): Promise<Fact> => {
  let notChecked: string[] = [];
  const merged = await s.ports.workspace.mergeTask(e.task, async (dir) => {
    const checked = await checkMerged(s, dir);
    ({ notChecked } = checked);
    return checked.problems;
  });
  return "commit" in merged
    ? { effect: e.id, kind: "task-merged", commit: merged.commit, notChecked }
    : { effect: e.id, kind: "merge-refused", problems: merged.problems };
};

// The guide

const commitGuide = async (s: Shell, e: EffectOf<"commit-guide">): Promise<Fact> => {
  const { workspace } = s.ports;
  const files = await workspace.description("change");
  const description = await descriptionOfChange(s);
  const guide = e.result ?? description.guide;
  const at = s.now().toISOString();
  const temporary = s.state().standIns.map((i) => ({ title: i.title ?? `Used instead of ${i.insteadOf}`, effect: i.effect ?? null, todo: i.todo }));
  // Without any guide there is nothing to save, and the commit is the one that the branch has already.
  const next = guide === undefined ? files : { ...files, [GUIDE]: guideText({ ...guide, temporary, warning: s.hasWarning, checked: e.failed === null ? { at, passed: true } : { at, passed: false, ...e.failed } }) };
  return { effect: e.id, kind: "guide-committed", commit: await workspace.commitDescription(next, `Guide: how to operate ${firstLine(description.system.title)}`) };
};

// Closing and waiting

/** A copy that fails says why, because the request is complete all the same. */
const copyOfMain = async (s: Shell): Promise<Pick<Extract<Fact, { kind: "change-closed" }>, "copy">> => {
  try {
    const shared = await s.sharedFolder();
    return shared === null ? {} : { copy: await s.ports.workspace.copyMain(shared) };
  } catch (e) {
    return { copy: { problem: messageOf(e) } };
  }
};

const close = async (s: Shell, e: EffectOf<"close-change">): Promise<Fact> => {
  const { workspace } = s.ports;
  const { endToEnd } = (await descriptionOfChange(s)).system;
  const problems = endToEnd === null ? [] : await runTests(s, { dir: await workspace.changeDir(), command: endToEnd.commands.test, files: endToEnd.tests, where: "end to end", isKept: true });
  if (problems.length > 0) return { effect: e.id, kind: "close-refused", problems };
  const closed = await workspace.closeChange();
  return "commit" in closed
    ? { effect: e.id, kind: "change-closed", commit: closed.commit, ...(await copyOfMain(s)) }
    : { effect: e.id, kind: "close-refused", problems: closed.problems };
};

/** Records why Maket waits, and until when, each time that it changes. Then asks the harness whether it is available. */
const waitUntilReady = async (s: Shell, e: EffectOf<"wait-for-harness">): Promise<Fact> => {
  const { readyDelaysMs, limitDelayMs, afterResetMs, clockMs } = s.limits;
  // The state has the latest reason. Another session can reach a later limit in the meantime. An old log has no reason.
  const latest = (): Wait => snapshot(s.state()).wait ?? { cause: e.cause ?? "harness", reason: "The agent is not available.", until: e.until ?? null };
  let told: { wait: Wait | null; isConfirmed: boolean } = { wait: null, isConfirmed: false };
  /** An answer of the harness says more than the end of a session, also when the reason is the same. */
  const tell = async (wait: Wait, isConfirmed = false): Promise<void> => {
    if (isDeepStrictEqual(wait, told.wait) && (told.isConfirmed || !isConfirmed)) return;
    told = { wait, isConfirmed };
    await s.tell({ effect: e.id, kind: "harness-waits", ...wait, ...(isConfirmed ? { isConfirmed } : {}) });
  };
  /** The time that is left until the next try after a plan limit. */
  const untilReset = (until: string, from = s.now().getTime()): number => Date.parse(until) + afterResetMs - from;

  // An API key has no plan whose limit must be waited for. The owner can have changed to one during the wait.
  const isPlanLimit = async (cause: Cause): Promise<boolean> => cause === "limit" && (await s.paidByUse()) === null;

  for (let tries = e.tries ?? 0; ; tries += 1) {
    const [began, beganAt] = [performance.now(), s.now().getTime()];
    for (;;) {
      const wait = latest();
      await tell(wait);
      const readyDelay = readyDelaysMs[Math.min(tries, readyDelaysMs.length - 1)]!;
      // It costs nothing to look at the battery, and somebody may have connected the power.
      const isPlan = await isPlanLimit(wait.cause);
      const delay = isPlan ? limitDelayMs : wait.cause === "battery" ? Math.min(readyDelay, clockMs) : readyDelay;
      const passed = performance.now() - began;
      const left = wait.until === null || (wait.cause === "limit" && !isPlan) ? delay - passed
        // The end has passed already, for example while Maket was stopped. A short wait keeps a wrong time from starting one session after the other.
        : !(untilReset(wait.until, beganAt) > 0) ? afterResetMs - passed
          : untilReset(wait.until);
      if (!(left > 0)) break;
      await sleep(Math.min(left, clockMs), undefined, { signal: s.signal });
    }
    const low = await lowBattery(s, latest().cause === "battery" ? BATTERY_STEP : 0);
    if (low !== null) {
      // The level changes all the time. The log keeps the first one.
      if (latest().cause !== "battery") await tell({ cause: "battery", reason: low, until: null });
      continue;
    }
    const ready = await s.check(e.role);
    // Another session can have reached a limit while the harness was asked.
    const { until, cause } = latest();
    if (until !== null && untilReset(until) > 0 && (cause !== "limit" || await isPlanLimit(cause))) continue;
    if (ready.ready) return { effect: e.id, kind: "harness-ready" };
    await tell({ cause: ready.cause ?? "harness", reason: ready.reason, until: ready.until }, true);
  }
};

const carry = async (s: Shell, e: Effect): Promise<Fact> => {
  switch (e.kind) {
    case "run-session": return session(s, e);
    case "check-proposal": return proposalChecked(s, e);
    case "commit-proposal": return commitProposal(s, e);
    case "check-plan": return planChecked(s, e);
    case "prepare-task":
      await s.ports.workspace.prepareTask(e.task);
      return { effect: e.id, kind: "task-prepared" };
    case "verify-task": return verify(s, e);
    case "merge-task": return merge(s, { id: e.id, task: e.task });
    case "check-guide": return { effect: e.id, kind: "guide-checked", ...(await checkOnCopy(s, e.result)) };
    case "commit-guide": return commitGuide(s, e);
    case "close-change": return close(s, e);
    case "wait-for-harness": return waitUntilReady(s, e);
    case "notify":
      await s.ports.notifier.notify(e.text);
      return { effect: e.id, kind: "notified" };
  }
};

/** Carries out one effect and says what happened. It never throws. */
export const carryOut = (s: Shell, e: Effect): Promise<Fact> =>
  carry(s, e).catch((error: unknown): Fact => ({ effect: e.id, kind: "effect-failed", reason: messageOf(error) }));
