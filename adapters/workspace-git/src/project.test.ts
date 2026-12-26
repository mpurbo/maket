import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { createGitProject, createGitWorkspace } from "./index.ts";

const root = realpathSync(mkdtempSync(join(tmpdir(), "maket-project-")));
after(() => rmSync(root, { recursive: true, force: true }));
writeFileSync(join(root, "gitconfig"), "[user]\n\tname = Test\n\temail = test@example.com\n[init]\n\tdefaultBranch = main\n");
process.env["GIT_CONFIG_GLOBAL"] = join(root, "gitconfig");
process.env["GIT_CONFIG_NOSYSTEM"] = "1";

const git = (dir: string, ...args: string[]): string => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
/** Makes a commit with this subject at this moment, and gives its id. */
const commit = (repo: string, subject: string, at = "2026-12-01T10:00:00Z"): string => {
  execFileSync("git", ["-C", repo, "commit", "--quiet", "--allow-empty", "-m", subject], { env: { ...process.env, GIT_COMMITTER_DATE: at, GIT_AUTHOR_DATE: at } });
  return git(repo, "rev-parse", "HEAD");
};
const made = (): { repo: string; project: ReturnType<typeof createGitProject> } => {
  const repo = join(mkdtempSync(join(root, "p-")), "repo");
  mkdirSync(repo);
  git(repo, "init", "--quiet");
  return { repo, project: createGitProject(repo) };
};

test("the id of a project is in its own git settings, and a clone does not have it", async () => {
  const { repo, project } = made();
  commit(repo, "Start");
  assert.equal(await project.id(), null);
  await project.setId("one");
  assert.equal(await project.id(), "one");
  assert.equal(git(repo, "status", "--porcelain"), "");
  git(root, "clone", "--quiet", repo, join(root, "clone"));
  assert.equal(await createGitProject(join(root, "clone")).id(), null);
});

test("an id in the settings of the account does not count", async () => {
  const { repo, project } = made();
  commit(repo, "Start");
  git(repo, "config", "--global", "maket.projectid", "of-the-account");
  try {
    assert.equal(await project.id(), null);
  } finally {
    git(repo, "config", "--global", "--unset", "maket.projectid");
  }
});

test("hasAll is true only when every commit exists", async () => {
  const { repo, project } = made();
  const start = commit(repo, "Start");
  assert.equal(await project.hasAll([]), true);
  assert.equal(await project.hasAll([start]), true);
  assert.equal(await project.hasAll([start, "0123456789012345678901234567890123456789"]), false);
  // A tree exists, but it is not a commit.
  assert.equal(await project.hasAll([git(repo, "rev-parse", "HEAD^{tree}")]), false);
});

test("the first commit is the oldest one without a parent", async () => {
  const { repo, project } = made();
  assert.equal(await project.firstCommitAt(), null);
  commit(repo, "Start", "2026-12-02T10:00:00Z");
  git(repo, "switch", "--quiet", "--orphan", "other");
  commit(repo, "Older", "2026-12-01T10:00:00Z");
  git(repo, "switch", "--quiet", "main");
  assert.equal(await project.firstCommitAt(), Date.parse("2026-12-02T10:00:00Z"));
  git(repo, "merge", "--quiet", "--allow-unrelated-histories", "--no-edit", "other");
  assert.equal(await project.firstCommitAt(), Date.parse("2026-12-01T10:00:00Z"));
});

test("the commit before a commit of Maket is its parent, and a commit of the owner is the answer itself", async () => {
  const { repo, project } = made();
  const start = commit(repo, "Start");
  const described = commit(repo, "Describe: Save notes");
  assert.equal(await project.before(described), start);
  assert.equal(await project.before(start), start);
  assert.equal(await project.before("0123456789012345678901234567890123456789"), null);
});

test("the mark is set once, is no branch, and stays when a request is opened again or closed", async () => {
  const { repo, project } = made();
  const start = commit(repo, "Start");
  assert.equal(await project.start(), null);
  const workspace = createGitWorkspace({ repo, dataDir: join(repo, "../data") });
  await workspace.openChange("c1");
  assert.equal(await project.start(), start);
  await workspace.commitDescription({ "system.md": "1" }, "Describe: Save notes");
  await workspace.closeChange();
  await workspace.openChange("c2");
  assert.equal(await project.start(), start);
  assert.notEqual(git(repo, "rev-parse", "main"), start);
  assert.doesNotMatch(git(repo, "branch", "--list"), /start/);
});

test("a mark that was set by hand is kept by the first request", async () => {
  const { repo, project } = made();
  const start = commit(repo, "Start");
  commit(repo, "Mine");
  await project.setStart(start);
  await createGitWorkspace({ repo, dataDir: join(repo, "../data") }).openChange("c1");
  assert.equal(await project.start(), start);
});
