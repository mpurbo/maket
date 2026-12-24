import { execFile, execFileSync, spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { notesFiles } from "../../description/src/fixture.ts";

// Test helper: temporary projects, and the command `maket` as a person runs it.

const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export const MAIN = here("./main.ts");
export const EXAMPLE = here("../../../examples/notes");

export const root = realpathSync(mkdtempSync(join(tmpdir(), "maket-cli-")));
process.once("exit", () => rmSync(root, { recursive: true, force: true }));

// Commits in the test projects must not depend on the git settings of this computer.
const gitConfig = join(root, "gitconfig");
writeFileSync(gitConfig, "[user]\n\tname = Test\n\temail = test@example.com\n[init]\n\tdefaultBranch = main\n");

/** What `maket` and git see. The fake sessions of the example take no time. */
export const env = (home: string): NodeJS.ProcessEnv =>
  ({ ...process.env, MAKET_HOME: home, GIT_CONFIG_GLOBAL: gitConfig, GIT_CONFIG_NOSYSTEM: "1", NOTES_DELAY_MS: "0" });

export const write = (dir: string, path: string, text: string): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text);
};

export const git = (dir: string, ...args: string[]): string =>
  execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", env: env(root) }).trim();

export const folder = (name: string): string => mkdtempSync(join(root, `${name}-`));

/** The example as it is when all its tasks are merged: the description and the code. */
export const finishedProject = (): string => {
  const dir = folder("finished");
  for (const [path, text] of Object.entries(notesFiles)) write(dir, join("maket/description", path), text);
  cpSync(join(EXAMPLE, "files"), dir, { recursive: true });
  return dir;
};

/** A new repository with one empty commit, and a folder for the data of Maket. */
export const emptyProject = (): { repo: string; home: string } => {
  const repo = folder("repo");
  git(repo, "init", "--quiet");
  git(repo, "commit", "--quiet", "--allow-empty", "-m", "Start");
  return { repo, home: folder("home") };
};

export type Ran = { code: number; out: string };

/** Runs `maket` with these arguments, and gives its exit code and everything that it printed. */
export const maket = (home: string, ...args: string[]): Promise<Ran> =>
  new Promise((resolve) => {
    execFile(process.execPath, [MAIN, ...args], { env: env(home) }, (error, stdout, stderr) =>
      resolve({ code: error === null ? 0 : typeof error.code === "number" ? error.code : 1, out: stdout + stderr }));
  });

export type Engine = { child: ChildProcess; url: string; token: string; stop(): Promise<void> };

/** Starts `maket serve` with the script of the example, and waits for the address that it prints. */
export const serve = async (repo: string, home: string): Promise<Engine> => {
  const child = spawn(process.execPath, [MAIN, "serve", repo, "--port", "0", "--fake", join(EXAMPLE, "script.ts")], { env: env(home), stdio: ["ignore", "pipe", "pipe"] });
  let printed = "";
  child.stderr.setEncoding("utf8").on("data", (text: string) => { printed += text; });
  const lines = createInterface(child.stdout);
  const address = await new Promise<URL>((resolve, reject) => {
    lines.on("line", (line) => {
      printed += `${line}\n`;
      const found = /http:\/\/\S+/.exec(line);
      if (found !== null) resolve(new URL(found[0]));
    });
    child.once("exit", (code) => reject(new Error(`maket serve ended with code ${code} before it printed its address:\n${printed}`)));
  });
  return {
    child,
    url: address.origin,
    token: address.searchParams.get("token") ?? "",
    stop: async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      child.kill("SIGTERM");
      await once(child, "exit");
    },
  };
};
