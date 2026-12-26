import { readdir, rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { Event } from "@maket/contracts";
import { createFileStore } from "@maket/store-file";
import { createGitProject } from "@maket/workspace-git";
import type { GitProject } from "@maket/workspace-git";
import { AlreadyRunning, exists, lockProject, projectData, runningProcess } from "./config.ts";
import type { Env, ProjectData } from "./config.ts";
import { startFromLog } from "./run-data.ts";

/** `run` gives a line to print, or null. Each step can be repeated, so the command can be run again after an interruption. */
export type Step = { what: string; run(): Promise<string | null> };
export type Plan = { ok: true; text: string; steps: Step[] } | { ok: false; reason: string };

/** The folders with run data that was moved aside for this project. */
const oldFolders = async (data: ProjectData): Promise<string[]> => {
  const names = await readdir(dirname(data.dir)).catch(() => []);
  const start = `${basename(data.dir)}-old-`;
  return names.filter((name) => name.startsWith(start) && /^\d+$/.test(name.slice(start.length))).sort().map((name) => join(dirname(data.dir), name));
};

const requestsText = (events: Event[] | null): string => {
  if (events === null) return " and its log, which can't be read.";
  const n = events.filter((e) => e.data.kind === "change-requested").length;
  return n === 0 ? ". It has no request." : `: ${n === 1 ? "1 request" : `${n} requests`} and its log.`;
};

const pushedText = (pushed: number, commits: number): string[] => {
  if (pushed === 0) return [];
  if (commits === 1) return ["It is also in a remote repository, and stays there."];
  return [pushed === 1 ? "1 of them is also in a remote repository. It stays there." : `${pushed} of them are also in a remote repository. They stay there.`];
};

/** The part about main: what the person reads, and the steps that move it. */
const planMain = async (git: GitProject, start: string | null, hasData: boolean): Promise<Plan> => {
  if (start === null) return { ok: false, reason: "The commit before the first request is not known. Without --restore-main, the command deletes only the run data." };
  const reason = await git.refusal(start);
  if (reason !== null) return { ok: false, reason };
  const name = `the commit "${await git.subject(start)}"`;
  if (await git.isMain(start)) return { ok: true, text: `Main is already at ${name}, before the first request.`, steps: [] };
  const { commits, pushed, backup } = await git.leaving(start);
  return {
    ok: true,
    text: [
      `${hasData ? "It also" : "This"} returns main to ${name}, before the first request.`,
      commits === 1 ? `1 commit leaves main. It is kept in the branch ${backup}.` : `${commits} commits leave main. They are kept in the branch ${backup}.`,
      ...pushedText(pushed, commits),
    ].join("\n"),
    steps: [
      { what: `make the branch ${backup}`, run: async () => { await git.makeBackup(backup); return `The branch ${backup} holds the commits of main.`; } },
      { what: "move main", run: async () => { await git.moveMain(start); return `Main is at ${name} again.`; } },
    ],
  };
};

/** The other working copies of the repository that have run data. All working copies share the branches and refs of requests. */
const copiesWithData = async (git: GitProject, env: Env): Promise<{ folder: string; process: number | null }[]> => {
  const found: { folder: string; process: number | null }[] = [];
  for (const folder of await git.otherCopies()) {
    const data = await projectData(folder, env);
    if (await exists(data.dir)) found.push({ folder, process: await runningProcess(data.lockFile) });
  }
  return found;
};

/** Finds out what the command would do. This changes nothing. */
export const planDeletion = async (o: { project: string; env: Env; restoreMain: boolean }): Promise<Plan> => {
  const data = await projectData(o.project, o.env);
  const [hasData, old, hasProject] = [await exists(data.dir), await oldFolders(data), await exists(o.project)];
  const git = createGitProject(o.project);
  const hasGit = hasProject && (await git.isRepository());
  if (o.restoreMain && !hasProject) return { ok: false, reason: `The folder ${o.project} does not exist, so main can't be returned to an earlier commit.` };
  if (o.restoreMain && !hasGit) return { ok: false, reason: `${o.project} is not the top folder of a git repository, so main can't be returned to an earlier commit.` };

  const others = hasGit ? await copiesWithData(git, o.env) : [];
  const running = others.find((c) => c.process !== null);
  if (running !== undefined) return { ok: false, reason: `Maket runs for another working copy of this repository, ${running.folder}, as process ${running.process}. Stop it first.` };

  // A log that can't be read is a reason to delete the run data, and not a reason to refuse it.
  const events = await createFileStore(data.log).read().catch(() => null);
  const mark = hasGit ? await git.start() : null;
  const fromLog = hasGit && mark === null ? await startFromLog(events ?? [], git) : null;
  const toMain: Plan = o.restoreMain ? await planMain(git, mark ?? fromLog, hasData) : { ok: true, text: "", steps: [] };
  if (!toMain.ok) return toMain;

  const build = join(o.project, "maket", "build");
  const inProject: Step[] = [
    ...(await exists(build) ? [{ what: `delete ${build}`, run: async () => { await rm(build, { recursive: true, force: true }); return null; } }] : []),
    ...(hasGit && others.length === 0 && (hasData || (await git.hasRequests())) ? [{
      what: "delete the branches of finished requests",
      run: async () => {
        const { kept } = await git.forgetRequests();
        return kept.length === 0 ? null : `These branches stay, because they are checked out, or have commits that are not in main or in a backup branch: ${kept.join(", ")}`;
      },
    }] : []),
  ];
  const steps: Step[] = [
    // With --restore-main the mark is needed too: when the command is interrupted after the log is gone, only the mark names the commit.
    ...(fromLog === null ? [] : [{ what: "mark the commit before the first request", run: async () => { await git.setStart(fromLog); return null; } }]),
    ...toMain.steps,
    ...(hasData || old.length > 0 ? [{
      what: "delete the run data",
      run: async () => {
        for (const dir of [...old, data.dir]) await rm(dir, { recursive: true, force: true });
        return "The run data is deleted.";
      },
    }] : []),
    ...inProject,
    ...(o.restoreMain ? [{ what: "remove the mark of the first request", run: async () => { await git.forgetStart(); return null; } }] : []),
  ];
  const text = [
    hasData ? `This deletes the run data of ${basename(o.project)}${requestsText(events)}` : "There is no run data for this project.",
    ...(old.length === 0 ? [] : [`This also deletes run data that was moved aside for this folder: ${old.join(", ")}`]),
    ...(hasData || inProject.length === 0 ? [] : ["This deletes what is left in the project: the files in maket/build, and the branches of finished requests."]),
    ...(others.length === 0 || !hasData ? [] : [`Another working copy of this repository has run data, so the branches of requests stay: ${others.map((c) => c.folder).join(", ")}`]),
    ...(toMain.text === "" ? [] : [toMain.text]),
  ].join("\n");
  return { ok: true, text, steps };
};

type Io = { out(text: string): void; err(text: string): void; env: Env; ask: ((question: string) => Promise<string>) | null };

const NOTHING = "Nothing was changed.";

/** Shows what is deleted, asks for the name of the project, and deletes. Gives the exit code. */
export const deleteRunData = async (o: { project: string; restoreMain: boolean; isAgreed: boolean }, io: Io): Promise<number> => {
  const data = await projectData(o.project, io.env);
  let unlock = async (): Promise<void> => {};
  try {
    // Without a data folder nothing runs, and the lock would make one.
    if (await exists(data.dir)) unlock = await lockProject(data.lockFile);
  } catch (e) {
    if (!(e instanceof AlreadyRunning)) throw e;
    io.err(`${e.message}\n${NOTHING}`);
    return 1;
  }
  try {
    const plan = await planDeletion({ project: o.project, env: io.env, restoreMain: o.restoreMain });
    if (!plan.ok) {
      io.err(`${plan.reason}\n${NOTHING}`);
      return 1;
    }
    io.out(plan.text);
    if (plan.steps.length === 0) return 0;
    if (!o.isAgreed) {
      if (io.ask === null) {
        io.err(`Nobody can type the name of the project here. To delete without the question, add --yes.\n${NOTHING}`);
        return 1;
      }
      if ((await io.ask("Type the project name to continue: ")).trim() !== basename(o.project)) {
        io.err(`That is not the name of the project, ${basename(o.project)}. ${NOTHING}`);
        return 1;
      }
    }
    for (const step of plan.steps) {
      try {
        const line = await step.run();
        if (line !== null) io.out(line);
      } catch (e) {
        io.err(`Maket could not ${step.what}: ${e instanceof Error ? e.message : String(e)}\nWhen the cause is solved, run the same command again. It continues where it stopped.`);
        return 1;
      }
    }
    return 0;
  } finally {
    await unlock();
  }
};
