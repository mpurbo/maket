import { createHash } from "node:crypto";
import { mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, join, posix, relative, sep } from "node:path";
import { commandLine } from "@maket/contracts";
import type { Files, Problem, Workspace } from "@maket/contracts";
import { copyMain } from "./copy.ts";
import { GitError, gitFor } from "./git.ts";
import { MAIN, START } from "./project.ts";

export { createGitProject } from "./project.ts";
export type { GitProject } from "./project.ts";

const DESCRIPTION = "maket/description";
const SOURCES = "maket/sources";

const isOutside = (path: string): boolean => path === "" || posix.isAbsolute(path) || posix.normalize(path) !== path || path.split("/")[0] === "..";

type Place = {
  git: (dir: string, ...args: string[]) => Promise<string>;
  gitWithInput: (dir: string, args: string[], input: string) => Promise<Buffer>;
  repo: string;
  /** The folder of all worktrees. */
  worktrees: string;
};

/** These commands change data that all worktrees share. Two of them at the same moment can disturb each other, for example when one removes an empty folder of refs that the other needs. */
const SHARED: readonly (string | undefined)[] = ["update-ref", "worktree"];

const isBelow = (dir: string, parent: string): boolean => dir === parent || dir.startsWith(parent + sep);

const findPlace = async (repoPath: string, dataDir: string): Promise<Place> => {
  const repo = await realpath(repoPath);
  const run = gitFor(repo);
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = (job: () => Promise<Buffer>): Promise<Buffer> => {
    const done = last.then(job);
    last = done.catch(() => {});
    return done;
  };
  const git: Place["git"] = async (dir, ...args) =>
    (await (SHARED.includes(args[0]) ? inTurn(() => run(dir, args)) : run(dir, args))).toString("utf8").replace(/\n$/, "");
  if ((await git(repo, "rev-parse", "--show-toplevel")) !== repo) throw new Error(`${repo} is not the top folder of a git repository.`);
  await git(repo, "rev-parse", "--verify", "--quiet", `${MAIN}^{commit}`).catch(() => {
    throw new Error(`${repo} has no branch main with a commit.`);
  });
  await mkdir(dataDir, { recursive: true });
  const worktrees = join(await realpath(dataDir), "worktrees");
  if (isBelow(worktrees, repo)) throw new Error(`The data folder ${dataDir} is inside the repository. Choose a folder outside it.`);
  return { git, gitWithInput: run, repo, worktrees };
};

const checkName = (kind: string, name: string): string => {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name)) throw new Error(`The name of the ${kind}, ${name}, can't be used as a folder name.`);
  return name;
};

const parts = (text: string): string[] => text.split("\0").filter((t) => t !== "");

const exists = (ref: Promise<string>): Promise<boolean> => ref.then(() => true, () => false);

/** Reads the texts of the description from a commit. */
const readDescription = async ({ git, gitWithInput, repo }: Place, commit: string): Promise<Files> => {
  const files = parts(await git(repo, "ls-tree", "-r", "-z", "--full-tree", commit, "--", `${DESCRIPTION}/`)).flatMap((line) => {
    const [, mode, id, path] = /^(\d+) \w+ (\w+)\t(.*)$/s.exec(line)!;
    // Links and submodules are left out.
    return mode!.startsWith("100") ? [{ id: id!, path: posix.relative(DESCRIPTION, path!) }] : [];
  });
  if (files.length === 0) return {};
  // For each id, git answers "<id> blob <size>\n<content>\n".
  const answer = await gitWithInput(repo, ["cat-file", "--batch"], files.map((f) => `${f.id}\n`).join(""));
  let at = 0;
  return Object.fromEntries(files.map(({ path }) => {
    const start = answer.indexOf(10, at) + 1;
    const size = Number(answer.toString("utf8", at, start).split(" ")[2]);
    at = start + size + 1;
    return [path, answer.toString("utf8", start, start + size)];
  }));
};

const failure = (e: unknown): string => (e instanceof GitError ? e.output : e instanceof Error ? e.message : String(e));

export const createGitWorkspace = (o: { repo: string; dataDir: string; change?: string }): Workspace => {
  let change = o.change ?? null;
  let merging = false;
  let found: Promise<Place> | null = null;

  /** The repository and the names that belong to the open change. */
  const current = async () => {
    // A failed search is repeated the next time.
    found ??= findPlace(o.repo, o.dataDir).catch((e: unknown) => { found = null; throw e; });
    const place = await found;
    if (change === null) throw new Error("No request is open.");
    const folder = join(place.worktrees, checkName("change", change));
    return {
      ...place,
      folder,
      changeFolder: join(folder, "change"),
      taskFolder: (task: string) => join(folder, "tasks", checkName("task", task)),
      branch: `refs/heads/maket/${change}`,
      // Not under refs/heads, so that they don't appear among the branches of the owner.
      refs: `refs/maket/${change}`,
      base: (task: string) => `refs/maket/${change}/${checkName("task", task)}/base`,
      commit: (task: string) => `refs/maket/${change}/${checkName("task", task)}/commit`,
    };
  };
  type Current = Awaited<ReturnType<typeof current>>;

  const isWorktree = async ({ git }: Current, dir: string): Promise<boolean> =>
    (await git(dir, "rev-parse", "--show-toplevel").catch(() => null)) === dir;

  const removeWorktree = async ({ git, repo }: Current, dir: string): Promise<void> => {
    // Twice --force also removes a worktree that a crash left half made. An unknown folder is removed by rm.
    await git(repo, "worktree", "remove", "--force", "--force", dir).catch(() => {});
    await rm(dir, { recursive: true, force: true });
  };

  const removeWorktreesBelow = async (c: Current, folder: string): Promise<void> => {
    const known = parts(await c.git(c.repo, "worktree", "list", "--porcelain", "-z")).flatMap((line) => (line.startsWith("worktree ") ? [line.slice("worktree ".length)] : []));
    for (const dir of known.filter((d) => isBelow(d, folder))) await removeWorktree(c, dir);
    await rm(folder, { recursive: true, force: true });
  };

  // Worktrees hold a commit and no branch, so that the owner can check out every branch.
  const addWorktree = async (c: Current, dir: string, commit: string): Promise<void> => {
    await removeWorktree(c, dir);
    await mkdir(dirname(dir), { recursive: true });
    await c.git(c.repo, "worktree", "add", "--quiet", "--force", "--detach", dir, commit);
  };

  const resetTo = async ({ git }: Current, dir: string, commit: string): Promise<void> => {
    await git(dir, "checkout", "--quiet", "--force", "--detach", commit);
    await git(dir, "clean", "--quiet", "-ffdx");
  };

  const headOf = (c: Current, ref = c.branch): Promise<string> => c.git(c.repo, "rev-parse", "--verify", `${ref}^{commit}`);

  /** The folder of the change. Between merges it holds the head of the change. */
  const changeDir = async (c: Current): Promise<string> => {
    const head = await headOf(c);
    if (!(await isWorktree(c, c.changeFolder))) await addWorktree(c, c.changeFolder, head);
    // A crash during a merge, or a commit that the owner made, can leave another commit here.
    else if (!merging && (await c.git(c.changeFolder, "rev-parse", "HEAD")) !== head) await resetTo(c, c.changeFolder, head);
    return c.changeFolder;
  };

  const taskCommit = async (c: Current, task: string): Promise<string> =>
    headOf(c, c.commit(task)).catch(() => { throw new Error(`The task ${task} has no commit.`); });

  /** The commit of the change that belongs to this task. */
  const mergedCommit = async ({ git, repo, branch }: Current, task: string): Promise<string | null> => {
    const log = await git(repo, "log", "-z", "--format=%H %(trailers:key=Maket-Task,valueonly,separator=%x20)", `${MAIN}..${branch}`);
    return parts(log).map((line) => line.trim().split(" ")).find(([, ...tasks]) => tasks.includes(task))?.[0] ?? null;
  };

  /** A folder of the task with the files of `from`, and these paths as they are in `to`. A path that `to` does not have is removed. */
  const mixedFolder = async (c: Current, task: string, name: string, { from, to, paths }: { from: string; to: string; paths: string[] }): Promise<string> => {
    const id = createHash("sha256").update(JSON.stringify(paths)).digest("hex").slice(0, 12);
    const dir = join(c.taskFolder(task), paths.length === 0 ? name : `${name}-${id}`);
    await addWorktree(c, dir, from);
    if (paths.length === 0) return dir;
    const kept = parts(await c.git(dir, "ls-tree", "-r", "-z", "--name-only", "--full-tree", to, "--", ...paths));
    if (kept.length > 0) await c.git(dir, "checkout", "--quiet", to, "--", ...kept);
    for (const path of paths.filter((p) => !kept.includes(p))) {
      if (relative(dir, join(dir, path)).startsWith("..")) throw new Error(`The path ${path} is outside the project.`);
      await rm(join(dir, path), { recursive: true, force: true });
    }
    return dir;
  };

  const refuse = (where: string, what: string): { problems: Problem[] } => ({ problems: [{ where, what }] });

  const mergeAndCheck = async (c: Current, task: string, check: (dir: string) => Promise<Problem[]>): ReturnType<Workspace["mergeTask"]> => {
    const dir = await changeDir(c);
    const head = await headOf(c);
    const commit = await taskCommit(c, task);
    await resetTo(c, dir, head);
    try {
      await c.git(dir, "cherry-pick", "--allow-empty", "--keep-redundant-commits", commit);
    } catch (e) {
      const conflicts = parts(await c.git(dir, "diff", "--name-only", "-z", "--diff-filter=U"));
      return conflicts.length === 0
        ? refuse(task, failure(e))
        : { problems: conflicts.map((where) => ({ where, what: `The task ${task} and a task merged before it both changed this file in the same place.` })) };
    }
    const merged = await c.git(dir, "rev-parse", "HEAD");
    const problems = await check(dir);
    if (problems.length > 0) return { problems };
    // The branch moves only now. After a crash during the check, the merge is simply done again.
    await c.git(c.repo, "update-ref", c.branch, merged, head);
    return { commit: merged };
  };

  const updateMain = async (c: Current, head: string): Promise<Problem[]> => {
    const { git, repo, branch } = c;
    if ((await git(repo, "symbolic-ref", "--quiet", "HEAD").catch(() => null)) !== MAIN) {
      return git(repo, "fetch", "--quiet", "--no-tags", "--no-write-fetch-head", ".", `${branch}:${MAIN}`).then(() => [], (e: unknown) => refuse("main", failure(e)).problems);
    }
    // Untracked files don't count here. When one of them would be overwritten, git refuses the merge and names it.
    const changed = parts(await git(repo, "status", "--porcelain=v1", "-z", "--untracked-files=no", "--no-renames")).map((line) => line.slice(3));
    if (changed.length > 0) {
      return changed.map((where) => ({ where, what: "This file has changes that are not committed, so the main branch was not updated. Commit or stash them." }));
    }
    return git(repo, "merge", "--quiet", "--ff-only", head).then(() => [], (e: unknown) => refuse("main", failure(e)).problems);
  };

  const cleanUp = async (c: Current): Promise<void> => {
    await removeWorktreesBelow(c, c.folder);
    for (const ref of (await c.git(c.repo, "for-each-ref", "--format=%(refname)", `${c.refs}/`)).split("\n").filter((r) => r !== "")) {
      await c.git(c.repo, "update-ref", "-d", ref);
    }
  };

  return {
    description: async (from) => {
      if (from === "change") {
        const c = await current();
        return readDescription(c, c.branch);
      }
      found ??= findPlace(o.repo, o.dataDir).catch((e: unknown) => { found = null; throw e; });
      return readDescription(await found, MAIN);
    },

    openChange: async (name) => {
      change = checkName("change", name);
      const c = await current();
      // The first request marks the commit before it, so that main can go back there.
      if (!(await exists(headOf(c, START)))) await c.git(c.repo, "update-ref", START, MAIN);
      if (!(await exists(headOf(c)))) await c.git(c.repo, "update-ref", c.branch, MAIN);
      await resetTo(c, await changeDir(c), await headOf(c));
    },

    commitDescription: async (files, message, sources = {}) => {
      const c = await current();
      const outside = Object.keys(files).filter(isOutside);
      if (outside.length > 0) throw new Error(`These pages are not inside the description: ${outside.join(", ")}`);
      const wrong = Object.keys(sources).filter(isOutside);
      if (wrong.length > 0) throw new Error(`These documents are not inside ${SOURCES}: ${wrong.join(", ")}`);

      const dir = await changeDir(c);
      const head = await headOf(c);
      const before = await readDescription(c, head);
      for (const path of Object.keys(before).filter((p) => !(p in files))) await rm(join(dir, DESCRIPTION, path), { force: true });
      const written = [
        ...Object.entries(files).filter(([p, t]) => before[p] !== t).map(([p, t]) => [join(dir, DESCRIPTION, p), t] as const),
        ...Object.entries(sources).map(([p, t]) => [join(dir, SOURCES, p), t] as const),
      ];
      for (const [path, text] of written) {
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, text);
      }
      await c.git(dir, "add", "--all");
      // Both are committed even when a pattern in .gitignore matches one of their files.
      if (Object.keys(files).length > 0) await c.git(dir, "add", "--all", "--force", "--", DESCRIPTION);
      if (Object.keys(sources).length > 0) await c.git(dir, "add", "--all", "--force", "--", SOURCES);
      if ((await c.git(dir, "status", "--porcelain")) === "") return head;
      await c.git(dir, "commit", "--quiet", "-m", message);
      const commit = await c.git(dir, "rev-parse", "HEAD");
      await c.git(c.repo, "update-ref", c.branch, commit, head);
      return commit;
    },

    prepareTask: async (task) => {
      const c = await current();
      const [folder, head] = [c.taskFolder(task), await headOf(c)];
      await removeWorktreesBelow(c, folder);
      await c.git(c.repo, "update-ref", "-d", c.commit(task));
      await c.git(c.repo, "update-ref", c.base(task), head);
      await addWorktree(c, join(folder, "head"), head);
      return { dir: join(folder, "head") };
    },

    taskDir: async (task) => {
      const c = await current();
      const dir = join(c.taskFolder(task), "head");
      if (!(await isWorktree(c, dir))) throw new Error(`The task ${task} has no worktree.`);
      return dir;
    },

    commitTask: async (task, message) => {
      const c = await current();
      const dir = join(c.taskFolder(task), "head");
      const base = await headOf(c, c.base(task));
      await c.git(dir, "add", "--all");
      // The agent may have made commits. They become one commit, and a repeated call replaces the earlier one.
      await c.git(dir, "reset", "--quiet", "--soft", base);
      await c.git(dir, "commit", "--quiet", "--allow-empty", "-m", `${message.trim()}\n\nMaket-Task: ${task}`);
      await c.git(c.repo, "update-ref", c.commit(task), await c.git(dir, "rev-parse", "HEAD"));
      return { changed: parts(await c.git(dir, "diff", "--name-only", "-z", "--no-renames", base, "HEAD")).sort() };
    },

    taskDiff: async (task) => {
      const c = await current();
      // The settings of the owner, and programs that .gitattributes names, must not change the form.
      return c.git(c.repo, "-c", "core.quotePath=false", "diff", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", "--src-prefix=a/", "--dst-prefix=b/", await headOf(c, c.base(task)), await taskCommit(c, task));
    },

    baseOf: async (task, withPaths) => {
      const c = await current();
      return { dir: await mixedFolder(c, task, "base", { from: await headOf(c, c.base(task)), to: await taskCommit(c, task), paths: withPaths }) };
    },

    earlierBase: async (task, commit, isWanted) => {
      const c = await current();
      const [from, to] = [await headOf(c, commit), await taskCommit(c, task)];
      const paths = parts(await c.git(c.repo, "diff", "--name-only", "-z", "--no-renames", from, to)).filter(isWanted);
      return { dir: await mixedFolder(c, task, "earlier", { from, to, paths }) };
    },

    mergeTask: async (task, check) => {
      const c = await current();
      const before = await mergedCommit(c, task);
      if (before !== null) return { commit: before };
      merging = true;
      try {
        return await mergeAndCheck(c, task, check);
      } finally {
        await resetTo(c, c.changeFolder, await headOf(c));
        merging = false;
      }
    },

    closeChange: async () => {
      const c = await current();
      const head = await headOf(c);
      const contains = (ancestor: string, commit: string): Promise<boolean> => exists(c.git(c.repo, "merge-base", "--is-ancestor", ancestor, commit));
      if (!(await contains(head, MAIN))) {
        if (!(await contains(MAIN, head))) {
          const name = c.branch.replace("refs/heads/", "");
          const command = (...words: string[]): string => commandLine("git", "-C", c.repo, ...words);
          return refuse("main", [
            "The main branch has commits that the request does not have. Bring them into the branch of the request with these commands:",
            command("switch", name), command("merge", "main"), command("switch", "main"),
          ].join("\n"));
        }
        const problems = await updateMain(c, head);
        if (problems.length > 0) return { problems };
      }
      // Main is updated. Old worktrees do no harm, so a failure here is not a failure to close.
      await cleanUp(c).catch(() => {});
      return { commit: head };
    },

    changeDir: async () => changeDir(await current()),

    cleanCopy: async () => {
      const c = await current();
      const dir = join(c.folder, "copy");
      await addWorktree(c, dir, await headOf(c));
      return { dir };
    },

    copyMain: (shared) => copyMain(o.repo, shared),
  };
};
