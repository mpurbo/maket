import { execFile, execFileSync, spawn } from "node:child_process";
import type { ChildProcess, ChildProcessByStdio } from "node:child_process";
import { once } from "node:events";
import { chmodSync, cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { createServer } from "node:net";
import { createInterface } from "node:readline";
import type { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { commandLine } from "@maket/contracts";
import { projectData } from "./config.ts";
import type { ProjectData } from "./config.ts";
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

/** Writes a program for /bin/sh. */
export const program = (path: string, lines: string): string => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `#!/bin/sh\n${lines}\n`);
  chmodSync(path, 0o755);
  return path;
};

// No test may start a real agent, need the internet or depend on the battery. So these come first in PATH: a `claude` that never works,
// a `curl` that reaches everything, or nothing when TEST_CURL_EXIT says so, a computer with the battery in TEST_BATTERY, or without one,
// and nothing that keeps it awake.
const bin = join(root, "bin");
program(join(bin, "claude"), "exit 1");
program(join(bin, "curl"), 'exit "${TEST_CURL_EXIT:-0}"');

program(join(bin, "pmset"), "echo \"${TEST_BATTERY:-Now drawing from 'AC Power'}\"");
program(join(bin, "caffeinate"), "exit 0");

/** What `maket` and git see. The fake sessions of the example take no time. */
export const env = (home: string): NodeJS.ProcessEnv => ({
  ...process.env, PATH: `${bin}${delimiter}${process.env["PATH"]}`, MAKET_HOME: home, GIT_CONFIG_GLOBAL: gitConfig, GIT_CONFIG_NOSYSTEM: "1", NOTES_DELAY_MS: "0",
});

/** A port that nothing uses now. It is below the ports that the system gives to other programs, so that none of them takes it later. */
export const freePort = async (): Promise<number> => {
  for (;;) {
    const port = 20_000 + Math.floor(Math.random() * 12_000);
    const server = createServer();
    const isFree = await new Promise<boolean>((done) => server.once("error", () => done(false)).listen(port, "127.0.0.1", () => done(true)));
    if (!isFree) continue;
    await new Promise((done) => server.close(done));
    return port;
  }
};

/** What `maket serve` sees. The commands of the guide get a port of their own, because several tests run at the same time. */
const serveEnv = async (home: string): Promise<NodeJS.ProcessEnv> => {
  const port = await freePort();
  return { ...env(home), MAKET_CHECK_ENV: JSON.stringify({ NOTES_PORT: String(port), NOTES_URL: `http://127.0.0.1:${port}` }) };
};

const REPLAY = here("../../../adapters/harness-claude-code/src/replay.ts");

/**
 * Writes settings whose program gives prepared output in place of the real agent. `plays` is the name of recorded output,
 * "slow" for an agent that works for a minute, or the script of the example, whose steps are then played.
 */
export const useAgent = (home: string, plays: "finished" | "slow" | "signed-out" | "example", settings: object = {}): void => {
  const what = plays === "example" ? JSON.stringify({ script: join(EXAMPLE, "script.ts"), folder: folder("played") }) : plays;
  const file = program(join(folder("agent"), "agent"), `exec ${commandLine(process.execPath, REPLAY, what)} "$@"`);
  write(home, "settings.json", JSON.stringify({ program: file, ...settings }));
};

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
export const emptyProject = (name = "repo"): { repo: string; home: string } => {
  const repo = folder(name);
  git(repo, "init", "--quiet");
  git(repo, "commit", "--quiet", "--allow-empty", "-m", "Start");
  return { repo, home: folder("home") };
};

/** The words that section 2 of the design replaced. Names such as --fake, harness-fake and shape:2:1.md are allowed. */
export const OLD_WORDS = /(?<![\w/-])(shape|shaping|stand-ins?|needs you|last looked|set aside|fake|web page)(?![\w/-]|:\d)/i;

/** Asks again until `isDone` accepts the answer. */
export const until = async <T>(ask: () => Promise<T>, isDone: (value: T) => boolean, what: string): Promise<T> => {
  let last: T | undefined;
  for (const end = Date.now() + 60_000; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 50))) {
    last = await ask();
    if (isDone(last)) return last;
  }
  throw new Error(`Waited too long for: ${what}\n${JSON.stringify(last)}`);
};

/** The text of `status` when it holds these words. */
export const statusWith = async (home: string, repo: string, words: string): Promise<string> =>
  (await until(() => maket(home, "status", repo), (s) => s.out.includes(words), words)).out;

/** Sends the request of the example, decides as the script expects it, and waits for the end. */
export const runExample = async (home: string, repo: string): Promise<string> => {
  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  const [approve] = commandsIn(await statusWith(home, repo, "Action required"), "decide");
  await shell(home, approve!);
  return statusWith(home, repo, "  Complete. ");
};

let example: Promise<{ repo: string; home: string }> | null = null;

/** A project whose first request is complete, with its run data. The run happens once, and each call gives a copy of it. */
export const completeProject = async (name = "repo"): Promise<{ repo: string; home: string; data: ProjectData }> => {
  example ??= (async () => {
    const made = emptyProject();
    const engine = await serve(made.repo, made.home);
    await runExample(made.home, made.repo);
    await engine.stop();
    return made;
  })();
  const from = await example;
  const [repo, home] = [folder(name), folder("home")];
  cpSync(from.repo, repo, { recursive: true });
  const data = await projectData(repo, { MAKET_HOME: home });
  cpSync((await projectData(from.repo, { MAKET_HOME: from.home })).dir, data.dir, { recursive: true });
  return { repo, home, data };
};

export type Ran = { code: number; out: string };

const run = (home: string, file: string, args: string[]): Promise<Ran> =>
  new Promise((resolve, reject) => {
    execFile(file, args, { env: env(home) }, (error, stdout, stderr) => {
      const out = stdout + stderr;
      const old = OLD_WORDS.exec(out);
      if (old !== null) reject(new Error(`The output has the old word "${old[0]}":\n${out}`));
      else resolve({ code: error === null ? 0 : typeof error.code === "number" ? error.code : 1, out });
    });
  });

/** Runs `maket` with these arguments, and gives its exit code and everything that it printed. Fails when the output has an old word. */
export const maket = (home: string, ...args: string[]): Promise<Ran> => run(home, process.execPath, [MAIN, ...args]);

/** Runs a line that Maket printed, as a person does who copies it into a shell. */
export const shell = (home: string, line: string): Promise<Ran> => run(home, "sh", ["-c", line]);

/** The commands that Maket printed, each on a line of its own. */
export const commandsIn = (out: string, name: string): string[] =>
  out.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("node ") && line.includes(`main.ts ${name} `));

export type Engine = { child: ChildProcess; url: string; token: string; printed(): string; stop(): Promise<void> };

/** Starts `maket serve` with the script of the example, and waits for the address that it prints. */
export const serve = async (repo: string, home: string, option = "--simulated-agent", script = join(EXAMPLE, "script.ts")): Promise<Engine> =>
  addressOf(spawn(process.execPath, [MAIN, "serve", repo, "--port", "0", option, script], { env: await serveEnv(home), stdio: ["ignore", "pipe", "pipe"] }));

/** Starts `maket serve` with the agent of the settings. */
export const serveAgent = async (repo: string, home: string, more: Record<string, string> = {}): Promise<Engine> =>
  addressOf(spawn(process.execPath, [MAIN, "serve", repo, "--port", "0"], { env: { ...await serveEnv(home), ...more }, stdio: ["ignore", "pipe", "pipe"] }));

/** The variable that the setting `apiKey` needs. No program reads this key. */
export const API_KEY = { ANTHROPIC_API_KEY: "not-a-key" };

/** Starts the engine with a line that Maket printed. */
export const serveWith = async (home: string, line: string): Promise<Engine> =>
  // "exec" gives the process of the engine the id of the shell, so that it can be stopped.
  addressOf(spawn("sh", ["-c", `exec ${line}`], { env: await serveEnv(home), stdio: ["ignore", "pipe", "pipe"] }));

const addressOf = async (child: ChildProcessByStdio<null, Readable, Readable>): Promise<Engine> => {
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
    printed: () => printed,
    stop: async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      child.kill("SIGTERM");
      await once(child, "exit");
    },
  };
};
