import { spawn } from "node:child_process";

/** Runs git in `dir` and gives its output. `input` is what git reads from its standard input. */
export type Git = (dir: string, args: string[], input?: string) => Promise<Buffer>;

/** The git command in these arguments. The options of git itself stand before it. */
const commandIn = (args: string[]): string => {
  const [first = "", ...rest] = args;
  if (first === "-c" || first === "-C") return commandIn(rest.slice(1));
  return first.startsWith("-") ? commandIn(rest) : first;
};

export class GitError extends Error {
  /** What git and the hooks wrote. */
  readonly output: string;
  constructor(args: string[], output: string) {
    super(`git ${commandIn(args)} failed: ${output}`);
    this.output = output;
  }
}

// When Maket is started from a git hook, these variables name the repository of that hook.
const FROM_A_HOOK = ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY", "GIT_PREFIX", "GIT_NAMESPACE"];

const environment = (): NodeJS.ProcessEnv => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !FROM_A_HOOK.includes(name))),
  // Without these, git could wait for ever for a password or an editor.
  GIT_TERMINAL_PROMPT: "0",
  GIT_EDITOR: "true",
});

const run: Git = (dir, args, input = "") =>
  new Promise((resolve, reject) => {
    const child = spawn("git", ["-C", dir, "--literal-pathspecs", ...args], { env: environment(), stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(out));
      else reject(new GitError(args, Buffer.concat([...err, ...out]).toString("utf8").trim()));
    });
    // Git can end before it has read everything. Its exit code says what happened.
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });

/** The folder of the hooks that the account has set up for all repositories. */
const accountHooks = async (repo: string): Promise<string> => {
  const settings = await run(repo, ["config", "--show-scope", "--type=path", "--get-all", "core.hooksPath"]).then(String, () => "");
  const paths = settings.split("\n").flatMap((line) => {
    const [scope, path] = line.split("\t");
    // A relative path would name a folder of the project.
    return (scope === "global" || scope === "system") && path?.startsWith("/") ? [path] : [];
  });
  return paths.at(-1) ?? "/dev/null";
};

/** Git for one repository. Hooks from the project itself never run, because an agent could have written them. */
export const gitFor = (repo: string): Git => {
  let hooks: Promise<string> | null = null;
  return async (dir, args, input) => {
    hooks ??= accountHooks(repo);
    return run(dir, ["-c", `core.hooksPath=${await hooks}`, ...args], input);
  };
};
