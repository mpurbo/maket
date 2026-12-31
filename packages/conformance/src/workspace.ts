import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { Files, Problem, Workspace } from "@maket/contracts";

/**
 * What every workspace must do. `make` gives a repository whose main branch holds only the file
 * `readme.md` with the text "Notes\n", and a workspace on it in which no change is open.
 */
export const workspaceConformance = (make: () => Promise<{ workspace: Workspace; repo: string }>): void => {
  const write = async (dir: string, files: Files): Promise<void> => {
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(dir, path)), { recursive: true });
      await writeFile(join(dir, path), text);
    }
  };
  const open = async (): Promise<{ workspace: Workspace; repo: string }> => {
    const made = await make();
    await made.workspace.openChange("c1");
    return made;
  };
  const build = async (workspace: Workspace, task: string, files: Files): Promise<string[]> => {
    await write((await workspace.prepareTask(task)).dir, files);
    return (await workspace.commitTask(task, `Build ${task}`)).changed;
  };
  const accept = async (): Promise<Problem[]> => [];
  const problem: Problem = { where: "service", what: "A test failed" };

  test("workspace: the description is empty before the first change", async () => {
    const { workspace } = await make();
    assert.deepEqual(await workspace.description("main"), {});
  });

  test("workspace: a committed description is in the change and not in main", async () => {
    const { workspace } = await open();
    const files = { "system.md": "é\n", "contracts/api/examples/add.json": "{}\n" };
    await workspace.commitDescription(files, "Describe the notes");
    assert.deepEqual(await workspace.description("change"), files);
    assert.deepEqual(await workspace.description("main"), {});
  });

  test("workspace: a page that the new description leaves out is removed", async () => {
    const { workspace } = await open();
    await workspace.commitDescription({ "system.md": "1", "parts/cli/part.md": "2" }, "First");
    await workspace.commitDescription({ "system.md": "3" }, "Second");
    assert.deepEqual(await workspace.description("change"), { "system.md": "3" });
  });

  test("workspace: a page outside the description is refused", async () => {
    const { workspace } = await open();
    await assert.rejects(workspace.commitDescription({ "../../readme.md": "x" }, "Outside"), /readme\.md/);
  });

  test("workspace: sources are committed beside the description, and later proposals keep them", async () => {
    const { workspace } = await open();
    await write(await workspace.changeDir(), { ".gitignore": "*.md\n" });
    await workspace.commitDescription({ "system.md": "1" }, "First", { "c1/requirements.md": "é\r\n", "c1/coverage.md": "1" });
    await workspace.commitDescription({ "system.md": "2" }, "Second", { "c1/coverage.md": "2" });
    const { dir } = await workspace.prepareTask("a");
    const read = (path: string): Promise<string> => readFile(join(dir, path), "utf8");
    assert.deepEqual([await read("maket/sources/c1/requirements.md"), await read("maket/sources/c1/coverage.md")], ["é\r\n", "2"]);
    assert.deepEqual(await workspace.description("change"), { "system.md": "2" });
  });

  test("workspace: a path of a source outside maket/sources is refused", async () => {
    const { workspace } = await open();
    for (const path of ["../description/system.md", "/etc/x", "c1/../../x", ""]) {
      await assert.rejects(workspace.commitDescription({ "system.md": "1" }, "Outside", { [path]: "x" }), /not inside maket\/sources/, path);
    }
    assert.deepEqual(await workspace.description("change"), {});
  });

  test("workspace: without changes, the head is returned", async () => {
    const { workspace } = await open();
    const commit = await workspace.commitDescription({ "system.md": "1" }, "First", { "c1/requirements.md": "1" });
    assert.equal(await workspace.commitDescription({ "system.md": "1" }, "First", { "c1/requirements.md": "1" }), commit);
    assert.equal(await workspace.commitDescription({ "system.md": "1" }, "First"), commit);
  });

  test("workspace: opening a change again keeps what it holds", async () => {
    const { workspace } = await open();
    const commit = await workspace.commitDescription({ "system.md": "1" }, "First");
    await workspace.openChange("c1");
    assert.equal(await workspace.commitDescription({ "system.md": "1" }, "First"), commit);
  });

  test("workspace: preparing a task twice gives a clean folder at the head of the change", async () => {
    const { workspace, repo } = await open();
    const first = await workspace.prepareTask("a");
    await write(first.dir, { "left-over.ts": "1", "readme.md": "changed" });
    await workspace.commitDescription({ "system.md": "1" }, "Describe");
    const { dir } = await workspace.prepareTask("a");
    assert.equal(existsSync(join(dir, "left-over.ts")), false);
    assert.equal(await readFile(join(dir, "readme.md"), "utf8"), "Notes\n");
    assert.equal(await readFile(join(dir, "maket/description/system.md"), "utf8"), "1");
    assert.equal(dir.startsWith(repo), false);
  });

  test("workspace: the folder of a prepared task is found again, with what was written there", async () => {
    const { workspace } = await open();
    const { dir } = await workspace.prepareTask("a");
    await write(dir, { "new.ts": "1" });
    assert.equal(await workspace.taskDir("a"), dir);
    assert.equal(existsSync(join(dir, "new.ts")), true);
    await assert.rejects(workspace.taskDir("b"), /b/);
  });

  test("workspace: committing a task returns every changed path, sorted, also the second time", async () => {
    const { workspace } = await open();
    const files = { "service/src/b.ts": "1", "a new.ts": "1", "readme.md": "2" };
    assert.deepEqual(await build(workspace, "a", files), ["a new.ts", "readme.md", "service/src/b.ts"]);
    assert.deepEqual((await workspace.commitTask("a", "Build a")).changed, ["a new.ts", "readme.md", "service/src/b.ts"]);
  });

  test("workspace: the diff of a task holds a new, a changed and a deleted file, and nothing of another task", async () => {
    const { workspace } = await open();
    await build(workspace, "a", { "old.ts": "old\n", "other.ts": "other\n" });
    await workspace.mergeTask("a", accept);
    const { dir } = await workspace.prepareTask("b");
    await write(dir, { "é new.ts": "new\n", "readme.md": "Changed\n" });
    await rm(join(dir, "old.ts"));
    await workspace.commitTask("b", "Build b");
    await build(workspace, "c", { "c.ts": "from c\n" });
    await workspace.mergeTask("c", accept);
    const lines = (await workspace.taskDiff("b")).split("\n");
    for (const line of ["diff --git a/old.ts b/old.ts", "-old", "+new", "-Notes", "+Changed"]) assert.ok(lines.includes(line), line);
    assert.ok(lines.some((l) => l.startsWith("diff --git") && l.includes("é new.ts")));
    assert.equal(lines.filter((l) => l.startsWith("diff --git")).length, 3);
    assert.doesNotMatch(lines.join("\n"), /other|from c/);
  });

  test("workspace: the base of a task holds the asked files of the task and nothing else of it", async () => {
    const { workspace } = await open();
    await build(workspace, "a", { "service/src/a.ts": "1", "service/test/a.test.ts": "2" });
    const plain = await workspace.baseOf("a", []);
    const { dir } = await workspace.baseOf("a", ["service/test/a.test.ts"]);
    assert.equal(await readFile(join(dir, "service/test/a.test.ts"), "utf8"), "2");
    assert.equal(existsSync(join(dir, "service/src/a.ts")), false);
    assert.equal(await readFile(join(dir, "readme.md"), "utf8"), "Notes\n");
    assert.equal(existsSync(join(plain.dir, "service/test/a.test.ts")), false);
  });

  test("workspace: a file that the task removed is also removed in the base that asks for it", async () => {
    const { workspace } = await open();
    await build(workspace, "a", { "a.test.ts": "1" });
    await workspace.mergeTask("a", accept);
    const { dir: work } = await workspace.prepareTask("b");
    await rm(join(work, "a.test.ts"));
    assert.deepEqual((await workspace.commitTask("b", "Build b")).changed, ["a.test.ts"]);
    const { dir } = await workspace.baseOf("b", ["a.test.ts"]);
    assert.equal(existsSync(join(dir, "a.test.ts")), false);
  });

  test("workspace: an earlier commit gets the asked files of all tasks since then, as this task has them", async () => {
    const { workspace } = await open();
    await write(await workspace.changeDir(), { "old.test.ts": "0", "gone.test.ts": "0" });
    const commit = await workspace.commitDescription({ "system.md": "1" }, "Describe");
    await build(workspace, "a", { "a.ts": "1", "a.test.ts": "1", "both.test.ts": "a" });
    await workspace.mergeTask("a", accept);
    const { dir: work } = await workspace.prepareTask("b");
    await write(work, { "b.ts": "1", "both.test.ts": "b" });
    await rm(join(work, "gone.test.ts"));
    await workspace.commitTask("b", "Build b");

    const { dir: plain } = await workspace.earlierBase("b", commit, () => false);
    const { dir } = await workspace.earlierBase("b", commit, (path) => path.endsWith(".test.ts"));
    const files = ["old.test.ts", "gone.test.ts", "a.ts", "a.test.ts", "b.ts", "both.test.ts"];
    const present = (folder: string): string[] => files.filter((f) => existsSync(join(folder, f)));
    assert.deepEqual(present(plain), ["old.test.ts", "gone.test.ts"]);
    assert.deepEqual(present(dir), ["old.test.ts", "a.test.ts", "both.test.ts"]);
    assert.equal(await readFile(join(dir, "both.test.ts"), "utf8"), "b");
  });

  test("workspace: a merge is checked with the task's files in the folder of the change", async () => {
    const { workspace } = await open();
    await build(workspace, "a", { "a.ts": "1" });
    const seen: [string, boolean][] = [];
    const merged = await workspace.mergeTask("a", async (dir) => {
      seen.push([dir, existsSync(join(dir, "a.ts"))]);
      return [];
    });
    assert.ok("commit" in merged);
    assert.deepEqual(seen, [[await workspace.changeDir(), true]]);
    assert.equal(existsSync(join((await workspace.prepareTask("b")).dir, "a.ts")), true);
  });

  test("workspace: two tasks from the same head are both merged", async () => {
    const { workspace } = await open();
    await build(workspace, "a", { "a.ts": "1" });
    await build(workspace, "b", { "b.ts": "1" });
    assert.ok("commit" in await workspace.mergeTask("a", accept));
    assert.ok("commit" in await workspace.mergeTask("b", accept));
    const { dir } = await workspace.prepareTask("c");
    assert.deepEqual([existsSync(join(dir, "a.ts")), existsSync(join(dir, "b.ts"))], [true, true]);
  });

  test("workspace: a merge whose check finds problems leaves the change as it was", async () => {
    const { workspace } = await open();
    await build(workspace, "a", { "a.ts": "1" });
    assert.deepEqual(await workspace.mergeTask("a", async () => [problem]), { problems: [problem] });
    assert.equal(existsSync(join(await workspace.changeDir(), "a.ts")), false);
    assert.equal(existsSync(join((await workspace.prepareTask("b")).dir, "a.ts")), false);
  });

  test("workspace: a merge whose check throws leaves the change as it was", async () => {
    const { workspace } = await open();
    await build(workspace, "a", { "a.ts": "1" });
    await assert.rejects(workspace.mergeTask("a", async () => { throw new Error("The check broke"); }), /The check broke/);
    assert.equal(existsSync(join((await workspace.prepareTask("b")).dir, "a.ts")), false);
  });

  test("workspace: two tasks that change the same lines give a problem with the file, and the change stays usable", async () => {
    const { workspace } = await open();
    await build(workspace, "a", { "readme.md": "a\n" });
    await build(workspace, "b", { "readme.md": "b\n" });
    await workspace.mergeTask("a", accept);
    const refused = await workspace.mergeTask("b", accept);
    assert.ok("problems" in refused);
    assert.deepEqual(refused.problems.map((p) => p.where), ["readme.md"]);
    await build(workspace, "c", { "c.ts": "1" });
    assert.ok("commit" in await workspace.mergeTask("c", accept));
  });

  test("workspace: merging a task twice merges it once", async () => {
    const { workspace } = await open();
    await build(workspace, "a", { "a.ts": "1" });
    const first = await workspace.mergeTask("a", accept);
    const again = await workspace.mergeTask("a", async () => { throw new Error("The second merge must not run the check"); });
    assert.deepEqual(again, first);
  });

  test("workspace: closing moves main to the change, and the working copy shows the new files", async () => {
    const { workspace, repo } = await open();
    await workspace.commitDescription({ "system.md": "1" }, "Describe");
    await build(workspace, "a", { "a.ts": "1" });
    const merged = await workspace.mergeTask("a", accept);
    assert.deepEqual(await workspace.closeChange(), merged);
    assert.equal(await readFile(join(repo, "a.ts"), "utf8"), "1");
    assert.deepEqual(await workspace.description("main"), { "system.md": "1" });
    assert.deepEqual(await workspace.closeChange(), merged, "Closing again after a restart gives the same answer");
  });

  test("workspace: closing with an uncommitted change in the working copy changes nothing and names the file", async () => {
    const { workspace, repo } = await open();
    await build(workspace, "a", { "a.ts": "1" });
    const merged = await workspace.mergeTask("a", accept);
    await writeFile(join(repo, "readme.md"), "My own words");
    const refused = await workspace.closeChange();
    assert.ok("problems" in refused);
    assert.deepEqual(refused.problems.map((p) => p.where), ["readme.md"]);
    assert.equal(await readFile(join(repo, "readme.md"), "utf8"), "My own words");
    assert.equal(existsSync(join(repo, "a.ts")), false);

    await writeFile(join(repo, "readme.md"), "Notes\n");
    assert.deepEqual(await workspace.closeChange(), merged);
  });

  test("workspace: a clean copy has the head of the request, and none of the files that a task left", async () => {
    const { workspace } = await open();
    await workspace.commitDescription({ "system.md": "1" }, "Describe");
    await build(workspace, "a", { "a.txt": "merged\n", ".gitignore": "left.txt\n" });
    assert.ok("commit" in await workspace.mergeTask("a", accept));
    await write(await workspace.changeDir(), { "left.txt": "x", "new.txt": "x" });
    await build(workspace, "b", { "b.txt": "not merged\n" });
    const { dir } = await workspace.cleanCopy();
    assert.equal(await readFile(join(dir, "a.txt"), "utf8"), "merged\n");
    assert.equal(await readFile(join(dir, "maket/description/system.md"), "utf8"), "1");
    assert.deepEqual(["left.txt", "new.txt", "b.txt"].filter((f) => existsSync(join(dir, f))), []);
    assert.notEqual(dir, await workspace.changeDir());
  });

  test("workspace: a second clean copy is clean again, and closing removes it", async () => {
    const { workspace, repo } = await open();
    await build(workspace, "a", { "a.txt": "merged\n" });
    await workspace.mergeTask("a", accept);
    const first = await workspace.cleanCopy();
    await write(first.dir, { "a.txt": "changed\n", "node_modules/x/index.js": "x" });
    const { dir } = await workspace.cleanCopy();
    assert.deepEqual([await readFile(join(dir, "a.txt"), "utf8"), existsSync(join(dir, "node_modules"))], ["merged\n", false]);
    assert.ok("commit" in await workspace.closeChange());
    assert.deepEqual([existsSync(dir), existsSync(join(repo, "a.txt"))], [false, true]);
  });

  test("workspace: a copy of main holds what is in main, and replaces the copy before", async () => {
    const { workspace, repo } = await open();
    const shared = join(repo, "..", "shared");
    await mkdir(shared);
    const first = await workspace.copyMain(shared);
    assert.ok("folder" in first);
    assert.equal(await readFile(join(first.folder, "readme.md"), "utf8"), "Notes\n");
    await build(workspace, "a", { "a.ts": "1" });
    await workspace.mergeTask("a", accept);
    assert.deepEqual(await workspace.copyMain(shared), first);
    assert.equal(existsSync(join(first.folder, "a.ts")), false, "The request is not complete");
    await workspace.closeChange();
    assert.deepEqual(await workspace.copyMain(shared), first);
    assert.equal(await readFile(join(first.folder, "a.ts"), "utf8"), "1");
  });

  test("workspace: a copy is not made where something else has the name of the project", async () => {
    const { workspace, repo } = await open();
    // The project itself is there.
    assert.ok("problem" in await workspace.copyMain(join(repo, "..")));
    assert.equal(await readFile(join(repo, "readme.md"), "utf8"), "Notes\n");
  });
};
