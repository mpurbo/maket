import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { Event } from "@maket/contracts";
import type { GitProject } from "@maket/workspace-git";
import { readText } from "./config.ts";
import type { ProjectData } from "./config.ts";

/** The commits that the log names. */
const commitsIn = (events: Event[]): string[] => events.flatMap(({ data }) =>
  data.kind === "proposal-committed" || data.kind === "task-merged" || data.kind === "change-closed" ? [data.commit] : []);

const seconds = (ms: number): number => Math.floor(ms / 1000);

/** Whether run data without an id belongs to the project. Milestone 1 gave no ids. */
const fits = async (events: Event[], project: GitProject): Promise<boolean> => {
  const [first] = events;
  if (first === undefined) return true;
  if (!(await project.hasAll(commitsIn(events)))) return false;
  // A log can name no commit yet. A project that is younger than its own log is another one.
  const made = await project.firstCommitAt();
  return made !== null && seconds(made) <= seconds(Date.parse(first.at));
};

/** The folder for run data that is moved aside. */
export const oldFolder = (data: ProjectData, n: number): string => `${data.dir}-old-${n}`;

const exists = (path: string): Promise<boolean> => stat(path).then(() => true, () => false);

/** Moves everything except the lock, which this process holds, and gives the message about it. */
const moveAside = async (data: ProjectData): Promise<void> => {
  let n = 1;
  while (await exists(oldFolder(data, n))) n += 1;
  const target = oldFolder(data, n);
  await mkdir(target);
  // The message is written first, and the id moves last. So a start that was cut off is repeated, and the message is not lost.
  await writeFile(data.noticeFile, `This folder holds another project than at the last start. Maket starts without run data. The old run data is in ${target}.\n`);
  const stay = [data.lockFile, data.noticeFile].map((file) => basename(file));
  const id = basename(data.idFile);
  const names = (await readdir(data.dir)).filter((name) => !stay.includes(name)).sort((a, b) => Number(a === id) - Number(b === id));
  for (const name of names) await rename(join(data.dir, name), join(target, name));
};

/** The commit before the first request, as the log tells it. Null when no request has saved a proposal. */
export const startFromLog = async (events: Event[], project: GitProject): Promise<string | null> => {
  const saved = events.map((e) => e.data).find((d) => d.kind === "proposal-committed");
  return saved === undefined ? null : project.before(saved.commit);
};

/**
 * Makes sure that the run data belongs to the project in the folder, before anything else uses it.
 * Run data of another project is moved aside. `notice` says so until the log has a request. `events` is the log as it is now.
 */
export const openRunData = async (data: ProjectData, project: GitProject, events: Event[]): Promise<{ notice: string | null }> => {
  const [ofData, ofProject] = [await readText(data.idFile), await project.id()];
  const isSame = ofData === null || ofData === "" ? await fits(events, project) : ofData === ofProject;
  if (!isSame) await moveAside(data);

  if (!isSame || ofData !== ofProject || ofProject === null) {
    const id = ofProject ?? randomUUID();
    // First the project, then the run data. After a crash between the two, the run data has no id, and does not look like that of another project.
    await project.setId(id);
    await mkdir(data.dir, { recursive: true });
    await writeFile(data.idFile, `${id}\n`);
  }

  const kept = isSame ? events : [];
  if ((await project.start()) === null) {
    const start = await startFromLog(kept, project);
    if (start !== null) await project.setStart(start);
  }
  return { notice: kept.some((e) => e.data.kind === "change-requested") ? null : await readText(data.noticeFile) };
};
