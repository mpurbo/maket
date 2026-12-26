import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { after, test } from "node:test";
import { createGitProject } from "@maket/workspace-git";
import { projectData } from "./config.ts";
import type { ProjectData } from "./config.ts";
import { planDeletion } from "./delete.ts";
import { main } from "./main.ts";
import { commandsIn, completeProject, emptyProject, env, folder, git, maket, serve, shell, statusWith, write } from "./project.ts";
import type { Engine } from "./project.ts";

// Some tests call the command in this process, so git must not see the settings of this computer here either.
Object.assign(process.env, env(folder("home")));

const engines: Engine[] = [];
after(async () => {
  for (const engine of engines) await engine.stop();
});
const started = async (repo: string, home: string): Promise<Engine> => {
  const engine = await serve(repo, home);
  engines.push(engine);
  return engine;
};

type Project = { repo: string; home: string; data: ProjectData };

const remove = (p: Project, ...options: string[]) => maket(p.home, "delete-run-data", p.repo, ...options);

/** Runs the command as a person who types this answer. */
const typing = async (p: Project, answer: string, ...options: string[]): Promise<{ code: number; out: string; questions: string[] }> => {
  const [lines, questions]: [string[], string[]] = [[], []];
  const print = (text: string): void => void lines.push(text);
  const ask = async (question: string): Promise<string> => { questions.push(question); return answer; };
  return { code: await main(["delete-run-data", p.repo, ...options], { out: print, err: print, env: env(p.home), ask }), out: lines.join("\n"), questions };
};

/** Every file below a folder with its content. */
const filesIn = (dir: string): string[] => !existsSync(dir) ? [] :
  readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => !f.startsWith(".git/")).sort()
    .map((f) => (lstatSync(join(dir, f)).isFile() ? `${f}\n${readFileSync(join(dir, f), "utf8")}` : f));

const refs = (repo: string): string[] => git(repo, "for-each-ref", "--format=%(refname) %(objectname)").split("\n");
const branches = (repo: string): string[] => git(repo, "branch", "--format=%(refname:short)").split("\n");
const subject = (repo: string, name = "main"): string => git(repo, "log", "-1", "--format=%s", name);
const stateOf = ({ repo, data }: Project) =>
  existsSync(repo) ? { refs: refs(repo), head: readFileSync(join(repo, ".git/HEAD"), "utf8"), files: filesIn(repo), data: filesIn(data.dir) } : { data: filesIn(data.dir) };

const START = "refs/maket/start";

/** A project whose first commit has the file notes.txt, which main has no more. It has a mark and a log. */
const withRemovedFile = async (more: (repo: string) => void = () => {}): Promise<Project> => {
  const { repo, home } = emptyProject();
  write(repo, "notes.txt", "first");
  git(repo, "add", "notes.txt");
  git(repo, "commit", "--quiet", "-m", "With notes");
  git(repo, "update-ref", START, "HEAD");
  git(repo, "rm", "--quiet", "notes.txt");
  git(repo, "commit", "--quiet", "--allow-empty", "-m", "Without notes");
  more(repo);
  const data = await projectData(repo, env(home));
  write(data.dir, "log.jsonl", "");
  return { repo, home, data };
};

test("the run data goes, and main, the mark and the code stay", async () => {
  const p = await completeProject();
  const old = `${p.data.dir}-old-1`;
  write(old, "log.jsonl", "");
  // The data of another project, whose name only begins in the same way.
  write(`${p.data.dir}-old-1x`, "log.jsonl", "");
  const [head, mark] = [git(p.repo, "rev-parse", "main"), git(p.repo, "rev-parse", START)];
  assert.ok(existsSync(join(p.repo, "maket/build")));
  assert.equal(branches(p.repo).length, 2);

  const { code, out } = await remove(p, "--yes");
  assert.equal(code, 0, out);
  assert.match(out, new RegExp(`This deletes the run data of ${basename(p.repo)}: 1 request and its log\\.`));
  assert.ok(out.includes(old), out);
  assert.doesNotMatch(out, /leave main|returns main/);
  assert.deepEqual([existsSync(p.data.dir), existsSync(old), existsSync(`${p.data.dir}-old-1x`), existsSync(join(p.repo, "maket/build"))], [false, false, true, false]);
  assert.deepEqual(refs(p.repo), [`refs/heads/main ${head}`, `${START} ${mark}`]);
  assert.ok(existsSync(join(p.repo, "service/src/main.ts")));

  await started(p.repo, p.home);
  const status = await statusWith(p.home, p.repo, "No request yet");
  assert.equal(status.match(/^- .*: No record/gm)?.length, 2, status);
  assert.doesNotMatch(status, /Planned/);
});

test("with --restore-main the example runs again in the same folder from the start", async () => {
  const p = await completeProject();
  const old = git(p.repo, "rev-parse", "main");
  const { code, out } = await remove(p, "--restore-main", "--yes");
  assert.equal(code, 0, out);
  assert.match(out, /It also returns main to the commit "Start", before the first request\.\n\d+ commits leave main\. They are kept in the branch maket-backup-1\./);
  assert.equal(subject(p.repo), "Start");
  assert.deepEqual(branches(p.repo), ["main", "maket-backup-1"]);
  assert.equal(git(p.repo, "rev-parse", "maket-backup-1"), old);
  assert.deepEqual(refs(p.repo).filter((r) => r.startsWith("refs/maket/")), []);
  assert.equal(git(p.repo, "status", "--porcelain", "--ignored"), "");

  await started(p.repo, p.home);
  await maket(p.home, "request", p.repo, join(import.meta.dirname, "../../../examples/notes/request.md"));
  const waiting = await statusWith(p.home, p.repo, "Action required");
  assert.match(waiting, /2 new parts/);
  assert.equal((await shell(p.home, commandsIn(waiting, "decide")[0]!)).code, 0);
  assert.match(await statusWith(p.home, p.repo, "  Complete. "), /3 of 3 tasks complete/);
  assert.equal(git(p.repo, "log", "--format=%B", "main").match(/^Maket-Task: /gm)?.length, 3);
});

test("--restore-main works after the run data was deleted before, because of the mark", async () => {
  const p = await completeProject();
  await remove(p, "--yes");
  const { code, out } = await remove(p, "--restore-main", "--yes");
  assert.equal(code, 0, out);
  assert.match(out, /There is no run data for this project\./);
  assert.match(out, /^This returns main to the commit "Start"/m);
  assert.equal(subject(p.repo), "Start");
  assert.deepEqual(branches(p.repo), ["main", "maket-backup-1"]);
  assert.ok(!existsSync(p.data.dir));
});

test("commits of the owner after the request leave main and are in the backup branch, which has the next free number", async () => {
  const p = await completeProject();
  git(p.repo, "branch", "maket-backup-1", START);
  write(p.repo, "mine.txt", "mine");
  git(p.repo, "add", "mine.txt");
  git(p.repo, "commit", "--quiet", "-m", "Mine");
  const { code, out } = await remove(p, "--restore-main", "--yes");
  assert.equal(code, 0, out);
  assert.deepEqual([subject(p.repo), subject(p.repo, "maket-backup-2"), existsSync(join(p.repo, "mine.txt"))], ["Start", "Mine", false]);
});

test("the text says how many commits a remote repository has, and nothing changes there", async () => {
  const p = await completeProject();
  const remote = folder("remote");
  git(remote, "init", "--quiet", "--bare");
  git(p.repo, "remote", "add", "origin", remote);
  git(p.repo, "push", "--quiet", "origin", "main~1:refs/heads/main");
  const count = Number(git(p.repo, "rev-list", "--count", `${START}..main`));
  const before = refs(remote);
  const { out } = await remove(p, "--restore-main", "--yes");
  assert.ok(out.includes(`${count} commits leave main.`), out);
  assert.ok(out.includes(`${count - 1} of them are also in a remote repository. They stay there.`), out);
  assert.deepEqual(refs(remote), before);
});

for (const isMilestone1 of [false, true]) for (const restoreMain of [false, true]) {
  test(`after an interruption the command can be repeated${restoreMain ? " with --restore-main" : ""}${isMilestone1 ? ", also for a project of milestone 1" : ""}`, async () => {
    const made = async (): Promise<Project> => {
      const p = await completeProject();
      if (isMilestone1) git(p.repo, "update-ref", "-d", START);
      return p;
    };
    const planned = async (p: Project) => {
      const plan = await planDeletion({ project: p.repo, env: env(p.home), restoreMain });
      assert.ok(plan.ok, JSON.stringify(plan));
      return plan.steps;
    };
    const end = ({ repo, data }: Project) => ({ refs: refs(repo).map((r) => r.split(" ")[0]), main: subject(repo), files: filesIn(repo), data: existsSync(data.dir), status: git(repo, "status", "--porcelain", "--ignored") });

    const whole = await made();
    const all = await planned(whole);
    for (const step of all) await step.run();
    const expected = end(whole);
    assert.equal(expected.main === "Start", restoreMain);
    assert.equal(expected.refs.includes(START), !restoreMain);

    for (let k = 0; k < all.length; k += 1) {
      const p = await made();
      for (const step of (await planned(p)).slice(0, k)) await step.run();
      const { code, out } = await remove(p, ...(restoreMain ? ["--restore-main"] : []), "--yes");
      assert.equal(code, 0, `after ${k} steps: ${out}`);
      assert.deepEqual(end(p), expected, `after ${k} steps`);
    }
  });
}

test("each refusal gives the reason and exit code 1, and changes nothing", async () => {
  const restore = ["--restore-main", "--yes"];
  const cases: { name: string; made?: () => Promise<Project>; change?: (p: Project) => unknown; options: string[]; reason: RegExp }[] = [
    { name: "nobody can type", options: [], reason: /--yes/ },
    { name: "a changed file", change: ({ repo }) => write(repo, "service/src/main.ts", "mine"), options: restore, reason: /service\/src\/main\.ts/ },
    { name: "a staged file", change: ({ repo }) => { write(repo, "new.txt", "mine"); git(repo, "add", "new.txt"); }, options: restore, reason: /new\.txt/ },
    { name: "an untracked file in the way", made: () => withRemovedFile((repo) => write(repo, "notes.txt", "mine")), options: restore, reason: /notes\.txt/ },
    {
      name: "an ignored file in the way", options: restore, reason: /notes\.txt/,
      made: () => withRemovedFile((repo) => { write(repo, ".git/info/exclude", "notes.txt\n"); write(repo, "notes.txt", "mine"); }),
    },
    { name: "an untracked folder in the way", made: () => withRemovedFile((repo) => write(repo, "notes.txt/mine", "mine")), options: restore, reason: /notes\.txt/ },
    { name: "a file whose name begins with a space", change: ({ repo }) => { write(repo, " new.txt", "mine"); git(repo, "add", " new.txt"); }, options: restore, reason: /first: {2}new\.txt/ },
    { name: "no known commit", change: ({ repo, data }) => { git(repo, "update-ref", "-d", START); writeFileSync(data.log, ""); }, options: restore, reason: /not known\. Without --restore-main, the command deletes only the run data\./ },
    {
      name: "a commit that is not part of main", options: restore, reason: /not part of main/,
      change: ({ repo }) => git(repo, "update-ref", START, git(repo, "commit-tree", "-m", "Other", "main^{tree}")),
    },
    { name: "main in another working copy", change: ({ repo }) => { git(repo, "switch", "--quiet", "-c", "other"); git(repo, "worktree", "add", "--quiet", join(folder("copy"), "main"), "main"); }, options: restore, reason: /\/main\b/ },
    { name: "no project folder", change: ({ repo }) => rmSync(repo, { recursive: true }), options: restore, reason: /does not exist/ },
    { name: "a folder without git", change: ({ repo }) => rmSync(join(repo, ".git"), { recursive: true }), options: restore, reason: /git repository/ },
  ];
  for (const { name, made, change, options, reason } of cases) {
    const p = await (made ?? completeProject)();
    change?.(p);
    const before = existsSync(join(p.repo, ".git")) ? stateOf(p) : [filesIn(p.repo), filesIn(p.data.dir)];
    const { code, out } = await remove(p, ...options);
    assert.equal(code, 1, `${name}: ${out}`);
    assert.match(out, reason, name);
    assert.match(out, /Nothing was changed\./, name);
    assert.deepEqual(existsSync(join(p.repo, ".git")) ? stateOf(p) : [filesIn(p.repo), filesIn(p.data.dir)], before, name);
  }
});

test("the command is refused while Maket runs for the project", async () => {
  const p = await completeProject();
  const engine = await started(p.repo, p.home);
  const before = refs(p.repo);
  const { code, out } = await remove(p, "--yes");
  assert.equal(code, 1, out);
  assert.match(out, new RegExp(`as process ${engine.child.pid}\\.`));
  assert.match(out, /Nothing was changed\./);
  assert.deepEqual(refs(p.repo), before);
  await statusWith(p.home, p.repo, "3 of 3 tasks complete");
});

test("when another branch is checked out, main moves and the working copy is not touched", async () => {
  const p = await completeProject();
  git(p.repo, "switch", "--quiet", "-c", "other");
  write(p.repo, "untracked.txt", "mine");
  rmSync(join(p.repo, "maket/build"), { recursive: true });
  const before = filesIn(p.repo);
  const { code, out } = await remove(p, "--restore-main", "--yes");
  assert.equal(code, 0, out);
  assert.deepEqual([subject(p.repo), git(p.repo, "branch", "--show-current")], ["Start", "other"]);
  assert.deepEqual(filesIn(p.repo), before);
});

test("a tracked file whose name begins with a space is not in the way", async () => {
  const { repo, home } = emptyProject();
  // Main has only the second one, so the two lists of git begin with different names.
  for (const name of [" 0.txt", " a.txt"]) write(repo, name, "mine");
  git(repo, "add", "--all");
  git(repo, "commit", "--quiet", "-m", "With a space");
  git(repo, "update-ref", START, "HEAD");
  git(repo, "rm", "--quiet", " 0.txt");
  git(repo, "commit", "--quiet", "--allow-empty", "-m", "More");
  const { code, out } = await maket(home, "delete-run-data", repo, "--restore-main", "--yes");
  assert.equal(code, 0, out);
  assert.equal(subject(repo), "With a space");
});

/** Names as Maket gives them to requests. */
const [X, Y] = ["20260101000000-1", "20260101000000-2"];

test("the command is refused while Maket runs for another working copy of the same repository", async () => {
  const p = await completeProject();
  const other = join(folder("copy"), "other");
  git(p.repo, "worktree", "add", "--quiet", "-b", "other", other);
  await started(other, p.home);
  const before = refs(p.repo);
  for (const options of [["--yes"], ["--restore-main", "--yes"]]) {
    const { code, out } = await remove(p, ...options);
    assert.equal(code, 1, out);
    assert.ok(out.includes(other), out);
    assert.match(out, /Nothing was changed\./);
  }
  assert.deepEqual(refs(p.repo), before);
  assert.ok(existsSync(p.data.log));
});

test("the branches and refs of requests stay when another working copy of the repository has run data", async () => {
  const p = await completeProject();
  const other = join(folder("copy"), "other");
  git(p.repo, "worktree", "add", "--quiet", "-b", "other", other);
  git(p.repo, "update-ref", `refs/maket/${X}/t1/base`, "main");
  const before = refs(p.repo);
  // From the copy without run data, and from the one with run data while the other has some too.
  const fromOther = await maket(p.home, "delete-run-data", other, "--yes");
  assert.equal(fromOther.code, 0, fromOther.out);
  assert.deepEqual(refs(p.repo), before);
  write((await projectData(other, env(p.home))).dir, "log.jsonl", "");
  const { code, out } = await remove(p, "--yes");
  assert.equal(code, 0, out);
  assert.ok(out.includes(`has run data, so the branches of requests stay: ${other}`), out);
  assert.deepEqual(refs(p.repo), before);
  assert.ok(!existsSync(p.data.dir));
});

test("a branch of a request with a commit that is nowhere else stays, and so does one that is checked out", async () => {
  const p = await completeProject();
  git(p.repo, "update-ref", `refs/heads/maket/${X}`, git(p.repo, "commit-tree", "-m", "Only here", "-p", "main", "main^{tree}"));
  git(p.repo, "update-ref", `refs/maket/${X}/t1/base`, "main");
  git(p.repo, "switch", "--quiet", "-c", `maket/${Y}`);
  git(p.repo, "worktree", "add", "--quiet", "--detach", join(p.data.dir, "worktrees", X, "change"), "main");
  git(p.repo, "branch", "maket/my-idea", "main");
  const { code, out } = await remove(p, "--yes");
  assert.equal(code, 0, out);
  assert.ok(out.includes(`maket/${X}`) && out.includes(`maket/${Y}`), out);
  // The owner made this one. It is not a branch of a request.
  assert.doesNotMatch(out, /my-idea/);
  assert.deepEqual(branches(p.repo).sort(), ["main", `maket/${X}`, `maket/${Y}`, "maket/my-idea"].sort());
  assert.ok(!refs(p.repo).some((r) => r.startsWith(`refs/maket/${X}/`)));
  assert.equal(git(p.repo, "worktree", "list").split("\n").length, 1);
});

test("the run data of a project whose folder is gone can be deleted", async () => {
  const p = await completeProject();
  renameSync(p.repo, `${p.repo}-moved`);
  const { code, out } = await remove(p, "--yes");
  assert.equal(code, 0, out);
  assert.ok(!existsSync(p.data.dir));
  assert.ok(!existsSync(p.repo));
});

test("a folder inside another repository is not taken for that repository", async () => {
  const p = await completeProject();
  const inner = join(p.repo, "inner");
  mkdirSync(inner);
  const before = refs(p.repo);
  const { code, out } = await maket(p.home, "delete-run-data", inner, "--yes");
  assert.equal(code, 0, out);
  assert.deepEqual(refs(p.repo), before);
});

test("run data whose log can't be read can be deleted", async () => {
  const p = await completeProject();
  writeFileSync(p.data.log, "no event\n");
  const { code, out } = await remove(p, "--yes");
  assert.equal(code, 0, out);
  assert.ok(!existsSync(p.data.dir));
});

test("without run data the command says so, asks nothing, and leaves no folder behind", async () => {
  const { repo, home } = emptyProject();
  const p = { repo, home, data: await projectData(repo, env(home)) };
  const { code, out, questions } = await typing(p, "");
  assert.deepEqual([code, out, questions], [0, "There is no run data for this project.", []]);
  assert.ok(!existsSync(p.data.dir));
});

test("a person types the name of the project, and a wrong name changes nothing", async () => {
  const p = await completeProject("my notes");
  const before = stateOf(p);
  for (const wrong of ["", "yes", basename(p.repo).toUpperCase()]) {
    const { code, out, questions } = await typing(p, wrong, "--restore-main");
    assert.equal(code, 1, out);
    assert.deepEqual(questions, ["Type the project name to continue: "]);
    assert.match(out, /Nothing was changed\./);
    assert.deepEqual(stateOf(p), before);
  }
  const { code, out } = await typing(p, ` ${basename(p.repo)}\n`, "--restore-main");
  assert.equal(code, 0, out);
  assert.equal(subject(p.repo), "Start");
  assert.ok(!existsSync(p.data.dir));
});

test("--yes asks nothing", async () => {
  const p = await completeProject();
  const { code, questions } = await typing(p, "", "--yes");
  assert.deepEqual([code, questions], [0, []]);
});

test("the command that the Build Dashboard shows runs in a shell, also for a path with a space", async () => {
  const p = await completeProject("my notes");
  const engine = await started(p.repo, p.home);
  const response = await fetch(`${engine.url}/api/dashboard`, { headers: { authorization: `Bearer ${engine.token}` } });
  const { commands } = (await response.json()) as { commands: { deleteRunData: string } };
  await engine.stop();
  const refused = await shell(p.home, commands.deleteRunData);
  assert.equal(refused.code, 1, refused.out);
  assert.match(refused.out, /--yes/);
  const { code, out } = await shell(p.home, `${commands.deleteRunData} --yes`);
  assert.equal(code, 0, out);
  assert.ok(!existsSync(p.data.dir));
});

test("the mark that the command sets for a project of milestone 1 is the one from the log", async () => {
  const p = await completeProject();
  git(p.repo, "update-ref", "-d", START);
  assert.equal((await remove(p, "--yes")).code, 0);
  assert.equal(subject(p.repo, START), "Start");
  assert.equal(await createGitProject(p.repo).start(), git(p.repo, "rev-parse", START));
});

