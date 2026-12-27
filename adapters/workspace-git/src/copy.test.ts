import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { createGitProject, createGitWorkspace } from "./index.ts";

const root = realpathSync(mkdtempSync(join(tmpdir(), "maket-copy-")));
after(() => rmSync(root, { recursive: true, force: true }));
const globalConfig = join(root, "gitconfig");
writeFileSync(globalConfig, "[user]\n\tname = Test\n\temail = test@example.com\n[init]\n\tdefaultBranch = main\n");
process.env["GIT_CONFIG_GLOBAL"] = globalConfig;
process.env["GIT_CONFIG_NOSYSTEM"] = "1";

const git = (dir: string, ...args: string[]): string => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8" }).trim();
const write = (path: string, text: string, mode = 0o644): void => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, { mode });
};
const modeOf = (path: string): string => (statSync(path).mode & 0o777).toString(8);

/** A project named "notes" with these files in main, and an empty shared folder. */
const make = async (files: Record<string, string>) => {
  const dir = mkdtempSync(join(root, "c-"));
  const [repo, shared] = [join(dir, "notes"), join(dir, "shared")];
  mkdirSync(repo);
  mkdirSync(shared);
  git(repo, "init", "--quiet");
  const commit = (changed: Record<string, string>): void => {
    for (const [path, text] of Object.entries(changed)) write(join(repo, path), text);
    git(repo, "add", "-A");
    git(repo, "commit", "--quiet", "-m", "Change");
  };
  commit(files);
  await createGitProject(repo).setId("id-1");
  return { repo, shared, copy: join(shared, "notes"), commit, workspace: createGitWorkspace({ repo, dataDir: join(dir, "data") }) };
};

test("the copy holds the files of main, and no file that main no longer has", async () => {
  const { repo, shared, copy, commit, workspace } = await make({ "readme.md": "Notes\n", "src/old.ts": "1", "src/deep/a b.ts": "é" });
  assert.deepEqual(await workspace.copyMain(shared), { folder: copy });
  assert.deepEqual(readdirSync(copy, { recursive: true }).sort(), [".maket-copy", "readme.md", "src", "src/deep", "src/deep/a b.ts", "src/old.ts"]);

  git(repo, "rm", "--quiet", "src/old.ts");
  commit({ "src/new.ts": "2" });
  write(join(repo, "not-in-git.txt"), "x");
  write(join(repo, "readme.md"), "Not committed");
  assert.deepEqual(await workspace.copyMain(shared), { folder: copy });
  assert.deepEqual(readdirSync(copy, { recursive: true }).sort(), [".maket-copy", "readme.md", "src", "src/deep", "src/deep/a b.ts", "src/new.ts"]);
  assert.deepEqual([readFileSync(join(copy, "readme.md"), "utf8"), readFileSync(join(copy, "src/deep/a b.ts"), "utf8")], ["Notes\n", "é"]);
  assert.deepEqual(readdirSync(shared), ["notes"], "Nothing else is left in the shared folder");
});

test("another account can read the copy, also when this account keeps its files to itself", async () => {
  const { repo, shared, copy, commit, workspace } = await make({ "src/a.ts": "1" });
  write(join(repo, "run.sh"), "#!/bin/sh\n", 0o755);
  commit({});
  const before = process.umask(0o077);
  try {
    assert.deepEqual(await workspace.copyMain(shared), { folder: copy });
  } finally {
    process.umask(before);
  }
  assert.deepEqual(["", "src", "src/a.ts", "run.sh", ".maket-copy"].map((path) => modeOf(join(copy, path))), ["755", "755", "644", "755", "644"]);
});

test("a folder that Maket did not make stays as it is", async () => {
  const { shared, copy, workspace } = await make({ "a.ts": "1" });
  const refused = { problem: `${copy} was not made by Maket for this project, so it was not changed. Move it, or choose another shared folder.` };
  write(join(copy, "mine.txt"), "My own words");
  assert.deepEqual(await workspace.copyMain(shared), refused);
  write(join(copy, ".maket-copy"), "id-2\n");
  assert.deepEqual(await workspace.copyMain(shared), refused, "The copy of another project with the same name");
  assert.deepEqual(readdirSync(copy).sort(), [".maket-copy", "mine.txt"]);

  rmSync(copy, { recursive: true });
  write(copy, "A file");
  assert.deepEqual(await workspace.copyMain(shared), refused);
  assert.deepEqual([readdirSync(shared), readFileSync(copy, "utf8")], [["notes"], "A file"]);
});

test("the project itself is never replaced by its copy", async () => {
  const { repo, shared, workspace } = await make({ "a.ts": "1" });
  // An agent can write this file, and the id is in the settings of git.
  write(join(repo, ".maket-copy"), "id-1\n");
  write(join(repo, "mine.txt"), "Not committed");
  symlinkSync(dirname(repo), join(shared, "link"));
  for (const folder of [dirname(repo), join(shared, "link"), repo]) {
    assert.deepEqual(await workspace.copyMain(folder), { problem: `The shared folder ${folder} holds the project itself, or is inside it. Choose another one.` });
  }
  assert.deepEqual([readFileSync(join(repo, "mine.txt"), "utf8"), existsSync(join(repo, ".git")), existsSync(join(repo, "notes"))], ["Not committed", true, false]);
});

test("a copy that was interrupted is repeated", async () => {
  const { shared, copy, workspace } = await make({ "a.ts": "1" });
  // One process ended while it wrote, and another one between the two renames.
  for (const name of [`notes.new-${process.pid}`, "notes.new-1", "notes.old-1"]) {
    write(join(shared, name, ".maket-copy"), "id-1\n");
    write(join(shared, name, "half.ts"), "x");
  }
  write(join(shared, "notes.old-2", "mine.txt"), "My own words");
  assert.deepEqual(await workspace.copyMain(shared), { folder: copy });
  assert.deepEqual([readdirSync(copy).sort(), readdirSync(shared).sort()], [[".maket-copy", "a.ts"], ["notes", "notes.old-2"]]);
});

test("a shared folder that does not exist is named", async () => {
  const { shared, workspace } = await make({ "a.ts": "1" });
  const missing = join(shared, "missing");
  assert.deepEqual(await workspace.copyMain(missing), { problem: `The shared folder ${missing} does not exist.` });
  assert.equal(existsSync(missing), false);
});

test("a file of the project can't choose where Maket writes", async () => {
  const { repo, shared, copy, commit, workspace } = await make({ "a.ts": "1" });
  const outside = join(shared, "outside.txt");
  write(outside, "My own words");
  symlinkSync(outside, join(repo, ".maket-copy"));
  commit({});
  assert.deepEqual(await workspace.copyMain(shared), { folder: copy });
  assert.equal(readFileSync(outside, "utf8"), "My own words");
  assert.deepEqual(await workspace.copyMain(shared), { folder: copy }, "The copy is still known as one of Maket");
});
