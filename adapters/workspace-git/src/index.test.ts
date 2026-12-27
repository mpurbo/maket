import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { workspaceConformance } from "@maket/conformance";
import type { Workspace } from "@maket/contracts";
import { gitFor } from "./git.ts";
import { createGitWorkspace } from "./index.ts";

const root = realpathSync(mkdtempSync(join(tmpdir(), "maket-git-")));
after(() => rmSync(root, { recursive: true, force: true }));

const userConfig = "[user]\n\tname = Test\n\temail = test@example.com\n[init]\n\tdefaultBranch = main\n";
const globalConfig = join(root, "gitconfig");
writeFileSync(globalConfig, userConfig);
process.env["GIT_CONFIG_GLOBAL"] = globalConfig;
process.env["GIT_CONFIG_NOSYSTEM"] = "1";

const git = (dir: string, ...args: string[]): string => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
const write = (dir: string, path: string, text: string, mode = 0o644): void => {
  mkdirSync(dirname(join(dir, path)), { recursive: true });
  writeFileSync(join(dir, path), text, { mode });
};

type Made = { workspace: Workspace; repo: string; dataDir: string };
const make = async (): Promise<Made> => {
  const dir = mkdtempSync(join(root, "w-"));
  const [repo, dataDir] = [join(dir, "repo"), join(dir, "data")];
  mkdirSync(repo);
  git(repo, "init", "--quiet");
  write(repo, "readme.md", "Notes\n");
  git(repo, "add", "-A");
  git(repo, "commit", "--quiet", "-m", "First");
  return { workspace: createGitWorkspace({ repo, dataDir }), repo, dataDir };
};
const open = async (): Promise<Made> => {
  const made = await make();
  await made.workspace.openChange("c1");
  return made;
};
const build = async (workspace: Workspace, task: string, path: string, text = "1"): Promise<void> => {
  write((await workspace.prepareTask(task)).dir, path, text);
  await workspace.commitTask(task, `Build ${task}`);
};
const accept = async () => [];

/** Runs `body` with a hook that the account has set up for all repositories. */
const withGlobalHook = async (name: string, script: string, body: () => Promise<void>): Promise<void> => {
  const hooks = mkdtempSync(join(root, "hooks-"));
  write(hooks, name, `#!/bin/sh\n${script}\n`, 0o755);
  writeFileSync(globalConfig, `${userConfig}[core]\n\thooksPath = ${hooks}\n`);
  try {
    await body();
  } finally {
    writeFileSync(globalConfig, userConfig);
  }
};

workspaceConformance(make);

test("the change has its own branch, and the worktrees are in the data folder", async () => {
  const { workspace, repo, dataDir } = await open();
  assert.equal(git(repo, "rev-parse", "maket/c1"), git(repo, "rev-parse", "main"));
  assert.ok((await workspace.changeDir()).startsWith(join(dataDir, "worktrees")));
  assert.ok((await workspace.prepareTask("a")).dir.startsWith(join(dataDir, "worktrees")));
});

test("a data folder inside the repository is refused", async () => {
  const { repo } = await make();
  await assert.rejects(createGitWorkspace({ repo, dataDir: join(repo, "data") }).openChange("c1"), /inside the repository/);
});

test("the commit of a merged task ends with its id, and is in the history once", async () => {
  const { workspace, repo } = await open();
  await build(workspace, "a", "a.ts");
  const merged = await workspace.mergeTask("a", accept);
  await workspace.mergeTask("a", accept);
  await workspace.closeChange();
  assert.ok("commit" in merged);
  assert.equal(git(repo, "log", "-1", "--format=%B", merged.commit), "Build a\n\nMaket-Task: a");
  assert.equal(git(repo, "log", "main", "--format=%B").match(/^Maket-Task: a$/gm)?.length, 1);
});

test("commits that the agent made itself become one commit of the task", async () => {
  const { workspace, repo } = await open();
  const { dir } = await workspace.prepareTask("a");
  write(dir, "a.ts", "1");
  git(dir, "add", "-A");
  git(dir, "commit", "--quiet", "-m", "wip");
  write(dir, "b.ts", "1");
  assert.deepEqual((await workspace.commitTask("a", "Build a")).changed, ["a.ts", "b.ts"]);
  await workspace.mergeTask("a", accept);
  assert.equal(git(repo, "log", "--format=%s", "main..maket/c1"), "Build a");
});

test("a merge that was cut off during its check is not taken for a finished merge", async () => {
  const { workspace, repo, dataDir } = await open();
  await build(workspace, "a", "a.ts");
  // The check never ends, as if the engine were killed while it runs.
  await new Promise<void>((started) => {
    void workspace.mergeTask("a", () => new Promise<never>(() => started()));
  });
  const restarted = createGitWorkspace({ repo, dataDir, change: "c1" });
  let checks = 0;
  const merged = await restarted.mergeTask("a", async () => { checks += 1; return []; });
  assert.ok("commit" in merged);
  assert.equal(checks, 1);
  assert.equal(git(repo, "log", "maket/c1", "--format=%B").match(/^Maket-Task: a$/gm)?.length, 1);
});

test("a hook of the project does not run", async () => {
  const { workspace, repo } = await open();
  for (const name of ["pre-commit", "commit-msg", "post-checkout", "post-commit", "post-merge"]) {
    write(repo, `.git/hooks/${name}`, `#!/bin/sh\ntouch "${join(root, "project-hook-ran")}"\nexit 1\n`, 0o755);
  }
  await build(workspace, "a", "a.ts");
  await workspace.mergeTask("a", accept);
  assert.ok("commit" in await workspace.closeChange());
  assert.equal(existsSync(join(root, "project-hook-ran")), false);
});

test("a folder for hooks that the project's own settings name is not used", async () => {
  const { workspace, repo } = await open();
  write(repo, ".git/own-hooks/pre-commit", "#!/bin/sh\nexit 1\n", 0o755);
  git(repo, "config", "core.hooksPath", join(repo, ".git/own-hooks"));
  await build(workspace, "a", "a.ts");
});

test("a hook of the account runs, and its output is in the problem when it refuses a commit", async () => {
  await withGlobalHook("pre-commit", `echo "This looks like a password"; exit 1`, async () => {
    const { workspace } = await openWithoutHooks();
    const { dir } = await workspace.prepareTask("a");
    write(dir, "a.ts", "password");
    await assert.rejects(workspace.commitTask("a", "Build a"), /This looks like a password/);
    await assert.rejects(workspace.commitDescription({ "system.md": "1" }, "Describe"), /This looks like a password/);
    assert.deepEqual(await workspace.description("change"), {});
  });
});

/** As `open`, although a hook of the account refuses every commit. */
const openWithoutHooks = async (): Promise<Made> => {
  const config = readFileSync(globalConfig, "utf8");
  writeFileSync(globalConfig, userConfig);
  const made = await make();
  writeFileSync(globalConfig, config);
  await made.workspace.openChange("c1");
  return made;
};

test("closing keeps an untracked file, and names it when the change holds a file with the same name", async () => {
  const { workspace, repo } = await open();
  await build(workspace, "a", "a.ts");
  await workspace.mergeTask("a", accept);
  write(repo, "a.ts", "mine");
  write(repo, "todo.txt", "mine");
  const before = git(repo, "rev-parse", "main");
  const refused = await workspace.closeChange();
  assert.ok("problems" in refused);
  assert.match(JSON.stringify(refused.problems), /a\.ts/);
  assert.deepEqual([git(repo, "rev-parse", "main"), readFileSync(join(repo, "a.ts"), "utf8")], [before, "mine"]);

  rmSync(join(repo, "a.ts"));
  assert.ok("commit" in await workspace.closeChange());
  assert.equal(readFileSync(join(repo, "todo.txt"), "utf8"), "mine");
});

test("closing moves main when another branch is in the working copy, and leaves that copy alone", async () => {
  const { workspace, repo } = await open();
  await build(workspace, "a", "a.ts");
  await workspace.mergeTask("a", accept);
  git(repo, "checkout", "--quiet", "-b", "mine");
  write(repo, "readme.md", "My own words");
  const closed = await workspace.closeChange();
  assert.ok("commit" in closed);
  assert.equal(git(repo, "rev-parse", "main"), closed.commit);
  assert.equal(existsSync(join(repo, "a.ts")), false);
  assert.equal(readFileSync(join(repo, "readme.md"), "utf8"), "My own words");
});

test("closing is refused when main has commits that the change does not have", async () => {
  const { workspace, repo } = await open();
  await build(workspace, "a", "a.ts");
  await workspace.mergeTask("a", accept);
  write(repo, "other.ts", "1");
  git(repo, "add", "-A");
  git(repo, "commit", "--quiet", "-m", "Mine");
  const before = git(repo, "rev-parse", "main");
  const refused = await workspace.closeChange();
  assert.ok("problems" in refused);
  const [sentence, ...commands] = refused.problems[0]!.what.split("\n");
  assert.match(sentence!, /The main branch has commits that the request does not have\./);
  assert.deepEqual(commands, [`git -C ${repo} switch maket/c1`, `git -C ${repo} merge main`, `git -C ${repo} switch main`]);
  assert.equal(git(repo, "rev-parse", "main"), before);

  // The commands work from any folder, and the folder of the request then holds both files.
  for (const command of commands) execFileSync("sh", ["-c", command], { cwd: "/", stdio: "pipe" });
  assert.ok(existsSync(join(await workspace.changeDir(), "other.ts")));
  assert.ok("commit" in await workspace.closeChange());
  assert.deepEqual([existsSync(join(repo, "a.ts")), existsSync(join(repo, "other.ts"))], [true, true]);
});

test("closing removes the worktrees and keeps the branch of the change", async () => {
  const { workspace, repo } = await open();
  await build(workspace, "a", "a.ts");
  await workspace.baseOf("a", []);
  await workspace.mergeTask("a", accept);
  await workspace.closeChange();
  assert.equal(git(repo, "worktree", "list").split("\n").length, 1);
  assert.equal(git(repo, "for-each-ref", "--format=%(refname)"), "refs/heads/main\nrefs/heads/maket/c1\nrefs/maket/start");
});

test("an error of git names the git command", async () => {
  const repo = mkdtempSync(join(tmpdir(), "maket-git-error-"));
  after(() => rmSync(repo, { recursive: true, force: true }));
  // The options that Maket adds stand before the command.
  await assert.rejects(gitFor(repo)(repo, ["-c", "core.quotePath=false", "--no-pager", "rev-parse", "HEAD"]), /^Error: git rev-parse failed: /);
});

test("tasks that are prepared at the same moment do not disturb each other in the git data", async () => {
  const { workspace, repo } = await open();
  const names = Array.from({ length: 24 }, (_, i) => `task-${i}`);
  const prepared = await Promise.allSettled(names.map((task) => workspace.prepareTask(task)));
  assert.deepEqual(prepared.flatMap((p) => (p.status === "rejected" ? [String(p.reason)] : [])), []);
  assert.equal(git(repo, "worktree", "list").split("\n").length, names.length + 2);
});
