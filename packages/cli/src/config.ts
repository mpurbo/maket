import { createHash, randomBytes } from "node:crypto";
import { chmod, mkdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The full path of the program, for the commands that Maket shows. */
export const PROGRAM = fileURLToPath(new URL("./main.ts", import.meta.url));

export type Env = Record<string, string | undefined>;

/** The folder for the data of all projects. */
export const dataHome = (env: Env, platform: string = process.platform, home: string = homedir()): string => {
  if (env["MAKET_HOME"] !== undefined && env["MAKET_HOME"] !== "") return env["MAKET_HOME"];
  if (platform === "darwin") return join(home, "Library", "Application Support", "Maket");
  const data = env["XDG_DATA_HOME"];
  return join(data !== undefined && data !== "" ? data : join(home, ".local", "share"), "maket");
};

export type ProjectData = {
  /** The project's own folder. The worktrees are inside it. */
  dir: string;
  log: string;
  tokenFile: string;
  /** Holds the address of the engine while it runs. */
  addressFile: string;
  /** Holds the process id of the engine while it runs. */
  lockFile: string;
  /** Holds how the engine was started last. It stays when the engine stops. */
  startFile: string;
  /** Holds the id of the project that this data belongs to. */
  idFile: string;
  /** What the tests that Maket runs need for a short time, such as their reports. No agent can write there. */
  checksDir: string;
  /** Holds the message about run data that was moved, until the first request. */
  noticeFile: string;
};

/** What the start file holds. `script` is a full path, or null when the real agent worked. */
export type LastStart = { script: string | null; port: number };

const isMissing = (e: unknown): boolean => e instanceof Error && "code" in e && e.code === "ENOENT";

export const exists = (path: string): Promise<boolean> => stat(path).then(() => true, () => false);

/** Fails with a sentence when there is no such folder. */
export const requireFolder = async (project: string): Promise<void> => {
  if (!(await exists(project))) throw new Error(`The folder ${resolve(project)} does not exist.`);
};

/** The real path of a folder. The folder may be gone. Then the folders above it still count. */
const realPathOf = async (path: string): Promise<string> => {
  try {
    return await realpath(path);
  } catch (e) {
    if (!isMissing(e) || dirname(path) === path) throw e;
    return join(await realPathOf(dirname(path)), basename(path));
  }
};

/** Where the data of one project is, also when the project is gone: a folder named after the project and a short hash of its path. */
export const projectData = async (project: string, env: Env): Promise<ProjectData> => {
  const path = await realPathOf(resolve(project));
  const name = basename(path).replace(/[^A-Za-z0-9._-]/g, "_") || "project";
  const dir = join(dataHome(env), `${name}-${createHash("sha256").update(path).digest("hex").slice(0, 8)}`);
  return {
    dir, log: join(dir, "log.jsonl"), tokenFile: join(dir, "token"), addressFile: join(dir, "address"), lockFile: join(dir, "lock"), startFile: join(dir, "start.json"),
    idFile: join(dir, "project-id"), noticeFile: join(dir, "notice"), checksDir: join(dir, "checks"),
  };
};

/** The text of a file without the space around it, or null when there is no such file. */
export const readText = async (file: string): Promise<string | null> => {
  try {
    return (await readFile(file, "utf8")).trim();
  } catch (e) {
    if (isMissing(e)) return null;
    throw e;
  }
};

/** How the engine was started last, or null when it never was, or when the file can't be read. */
export const lastStart = async (file: string): Promise<LastStart | null> => {
  try {
    const { script, port } = JSON.parse((await readText(file)) ?? "null") as Partial<LastStart>;
    return (typeof script === "string" || script === null) && typeof port === "number" ? { script, port } : null;
  } catch {
    return null;
  }
};

/** Makes the folder of all run data and the folder of the project, and closes both to other accounts, also when they exist. */
export const closeToOthers = async ({ dir }: ProjectData): Promise<void> => {
  for (const folder of [dirname(dir), dir]) {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await chmod(folder, 0o700);
  }
};

/** The token of a project. The first call makes it, in a file that only the owner can read. */
export const ensureToken = async (file: string): Promise<string> => {
  const known = await readText(file);
  if (known !== null && known !== "") return known;
  const token = randomBytes(32).toString("base64url");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${token}\n`, { mode: 0o600 });
  // The mode above counts only for a new file.
  await chmod(file, 0o600);
  return token;
};

const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    // EPERM means that the process exists and belongs to another account.
    return e instanceof Error && "code" in e && e.code === "EPERM";
  }
};

/** The process of the engine that holds this lock, or null when none runs. */
export const runningProcess = async (lockFile: string): Promise<number | null> => {
  const owner = Number(await readText(lockFile));
  return Number.isInteger(owner) && owner > 0 && isRunning(owner) ? owner : null;
};

export class AlreadyRunning extends Error {}

/**
 * Makes this process the only engine of a project, because two engines would write the same log and the same git folders.
 * Gives the function that frees the project again. An engine that was killed leaves its file behind, which is then replaced.
 */
export const lockProject = async (file: string): Promise<() => Promise<void>> => {
  await mkdir(dirname(file), { recursive: true });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      // "wx" fails when the file exists, so only one process can make it.
      await writeFile(file, `${process.pid}\n`, { flag: "wx" });
      return async () => {
        if ((await readText(file)) === String(process.pid)) await rm(file, { force: true });
      };
    } catch (e) {
      if (!(e instanceof Error && "code" in e && e.code === "EEXIST")) throw e;
    }
    const owner = await runningProcess(file);
    if (owner !== null) {
      throw new AlreadyRunning(`Maket already runs for this project, as process ${owner}. Use that one, or stop it first.`);
    }
    await rm(file, { force: true });
  }
  throw new AlreadyRunning("Maket already runs for this project, or another one is starting now. Try again.");
};
