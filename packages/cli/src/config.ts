import { createHash, randomBytes } from "node:crypto";
import { chmod, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

type Env = Record<string, string | undefined>;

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
};

/** Where the data of one project is: a folder named after the project and a short hash of its path. */
export const projectData = async (project: string, env: Env): Promise<ProjectData> => {
  const path = await realpath(project);
  const name = basename(path).replace(/[^A-Za-z0-9._-]/g, "_") || "project";
  const dir = join(dataHome(env), `${name}-${createHash("sha256").update(path).digest("hex").slice(0, 8)}`);
  return { dir, log: join(dir, "log.jsonl"), tokenFile: join(dir, "token"), addressFile: join(dir, "address") };
};

const isMissing = (e: unknown): boolean => e instanceof Error && "code" in e && e.code === "ENOENT";

/** The text of a file without the space around it, or null when there is no such file. */
export const readText = async (file: string): Promise<string | null> => {
  try {
    return (await readFile(file, "utf8")).trim();
  } catch (e) {
    if (isMissing(e)) return null;
    throw e;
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
