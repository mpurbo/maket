import { lstat, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { GitError, gitFor } from "./git.ts";

export const MAIN = "refs/heads/main";
/** Names the commit before the first request. It is not a branch, so it does not appear among the branches of the owner. */
export const START = "refs/maket/start";

const BUILD_FOLDER = "maket/build/";
const ID = "maket.projectid";
const BACKUP = "refs/heads/maket-backup-";
/** A branch of a request. The server names requests by the time and a count. Other branches below maket/ belong to the owner. */
const REQUEST = /^refs\/heads\/maket\/\d{14}-\d+$/;

const isMissing = (e: unknown): boolean => e instanceof Error && "code" in e && (e.code === "ENOENT" || e.code === "ENOTDIR");

/** What is at this path: a folder, something else, or nothing. */
const kindOf = async (path: string): Promise<"folder" | "file" | null> => {
  try {
    return (await lstat(path)).isDirectory() ? "folder" : "file";
  } catch (e) {
    if (isMissing(e)) return null;
    throw e;
  }
};

/** The path itself and the folders above it, inside the project. */
const withFolders = (path: string): string[] => (path === "." ? [] : [path, ...withFolders(dirname(path))]);

/** What Maket keeps in the git data of a project, apart from its requests. */
export type GitProject = {
  /** The id of the project. It is in the git settings of the project, so a clone does not have it. */
  id(): Promise<string | null>;
  setId(id: string): Promise<void>;
  hasAll(commits: string[]): Promise<boolean>;
  /** The moment of the oldest commit without a parent in main, in ms. */
  firstCommitAt(): Promise<number | null>;
  /** The commit before the first request, when the first request has marked it. */
  start(): Promise<string | null>;
  setStart(commit: string): Promise<void>;
  /** The commit before the first commit of Maket. A commit that Maket did not make is the answer itself. */
  before(commit: string): Promise<string | null>;
  /** Whether the folder is the top folder of a git repository. */
  isRepository(): Promise<boolean>;
  /** The first line of the message of a commit. */
  subject(commit: string): Promise<string | null>;
  isMain(commit: string): Promise<boolean>;
  /** The folders of the other working copies of the repository. They share its branches and refs. */
  otherCopies(): Promise<string[]>;
  /** Why main can't go back to this commit, or null. */
  refusal(commit: string): Promise<string | null>;
  /** The commits that leave main, how many of them a remote branch has, and the branch that keeps them. */
  leaving(commit: string): Promise<{ commits: number; pushed: number; backup: string }>;
  /** Makes the branch at main. A branch that is already there stays as it is. */
  makeBackup(name: string): Promise<void>;
  /** Moves main, and the working copy when main is checked out there. It never overwrites a file that has other content. */
  moveMain(commit: string): Promise<void>;
  /** Whether there are branches or refs of requests. */
  hasRequests(): Promise<boolean>;
  /** Deletes finished branches of requests and Maket's own refs, except the mark. Gives the branches that stay. */
  forgetRequests(): Promise<{ kept: string[] }>;
  forgetStart(): Promise<void>;
  /** Makes git ignore what Maket writes into the project. This changes no file of the project, and it works before the first request is built. */
  ignoreBuildFolder(): Promise<void>;
};

export const createGitProject = (repo: string): GitProject => {
  const run = gitFor(repo);
  const git = async (...args: string[]): Promise<string> => (await run(repo, args)).toString("utf8").trim();
  /** The answer of git, or null when it refuses. */
  const ask = (...args: string[]): Promise<string | null> => git(...args).catch(() => null);
  const commitOf = (name: string): Promise<string | null> => ask("rev-parse", "--verify", "--quiet", `${name}^{commit}`);

  /** The answer to a command with -z. It is not trimmed, because a name can begin with a space. */
  const list = async (...args: string[]): Promise<string[]> => (await run(repo, args)).toString("utf8").split("\0").filter((t) => t !== "");
  const namesOf = async (...patterns: string[]): Promise<string[]> =>
    (await git("for-each-ref", "--format=%(refname)", ...patterns)).split("\n").filter((name) => name !== "");
  const short = (branch: string): string => branch.replace("refs/heads/", "");
  const isInside = (commit: string, other: string): Promise<boolean> => git("merge-base", "--is-ancestor", commit, other).then(() => true, (e: unknown) => {
    // Without any output, git has answered "no". Everything else is a failure.
    if (e instanceof GitError && e.output === "") return false;
    throw e;
  });
  const current = (): Promise<string | null> => ask("symbolic-ref", "--quiet", "HEAD");
  /** The refs of requests that are not branches. */
  const ownRefs = async (): Promise<string[]> => (await namesOf("refs/maket/")).filter((name) => name !== START);

  const requestBranches = async (): Promise<string[]> => (await namesOf("refs/heads/maket/")).filter((name) => REQUEST.test(name));

  const otherCopies = async (): Promise<{ folder: string; branch: string | null }[]> => {
    const here = await realpath(repo);
    const copies: { folder: string; branch: string | null }[] = [];
    for (const line of await list("worktree", "list", "--porcelain", "-z")) {
      if (line.startsWith("worktree ")) copies.push({ folder: line.slice("worktree ".length), branch: null });
      if (line.startsWith("branch ")) copies.at(-1)!.branch = line.slice("branch ".length);
    }
    return copies.filter((c) => c.folder !== here);
  };

  /** The files that git does not know, also ignored ones, and that this commit would overwrite. */
  const inTheWay = async (commit: string): Promise<string[]> => {
    const known = new Set(await list("ls-files", "-z"));
    const found = new Set<string>();
    for (const path of (await list("ls-tree", "-r", "-z", "--name-only", "--full-tree", commit)).filter((f) => !known.has(f))) {
      for (const name of withFolders(path)) {
        const kind = await kindOf(join(repo, name));
        if (kind === "file" && !known.has(name)) found.add(name);
        // A folder is in the way of a file when it holds something that git does not know.
        if (kind === "folder" && name === path) for (const file of await list("ls-files", "-z", "--others", "--", name)) found.add(file);
      }
    }
    return [...found].sort();
  };

  const isMain = async (commit: string): Promise<boolean> => (await commitOf(MAIN)) === (await commitOf(commit));

  const refusal = async (commit: string): Promise<string | null> => {
    if ((await commitOf(MAIN)) === null) return "The project has no branch main.";
    if ((await commitOf(commit)) === null) return "The commit before the first request is not known.";
    if (!(await isInside(commit, MAIN))) return "The commit before the first request is not part of main.";
    if (await isMain(commit)) return null;
    const changed = (await list("status", "--porcelain=v1", "-z", "--untracked-files=no", "--no-renames")).map((line) => line.slice(3));
    if (changed.length > 0) return `These files have changes that are not committed. Commit or stash them first: ${changed.join(", ")}`;
    if ((await current()) !== MAIN) {
      const other = (await otherCopies()).find((c) => c.branch === MAIN);
      return other === undefined ? null : `Main is checked out in another working copy, ${other.folder}. Check out another branch there first.`;
    }
    const files = await inTheWay(commit);
    return files.length === 0 ? null : `These files are not in git, and would be overwritten. Move them first: ${files.join(", ")}`;
  };

  return {
    isRepository: async () => {
      const top = await ask("rev-parse", "--show-toplevel");
      return top !== null && top === (await realpath(repo));
    },
    subject: (commit) => ask("log", "-1", "--format=%s", commit),
    isMain,
    otherCopies: async () => (await otherCopies()).map((c) => c.folder),
    refusal,
    leaving: async (commit) => {
      const count = async (...without: string[]): Promise<number> => Number(await git("rev-list", "--count", MAIN, "--not", ...without));
      const [commits, onlyHere, head] = [await count(commit), await count(commit, "--remotes"), await commitOf(MAIN)];
      const known = await namesOf(`${BACKUP}*`);
      for (const name of known) if ((await commitOf(name)) === head) return { commits, pushed: commits - onlyHere, backup: short(name) };
      let n = 1;
      while (known.includes(`${BACKUP}${n}`)) n += 1;
      return { commits, pushed: commits - onlyHere, backup: short(`${BACKUP}${n}`) };
    },
    makeBackup: async (name) => {
      const at = await commitOf(`refs/heads/${name}`);
      if (at === null) await git("branch", "--no-track", name, MAIN);
      else if (!(await isMain(at))) throw new Error(`The branch ${name} is already there, and does not hold main.`);
    },
    moveMain: async (commit) => {
      // The owner may have changed something since the question.
      const reason = await refusal(commit);
      if (reason !== null) throw new Error(reason);
      if (await isMain(commit)) return;
      if ((await current()) === MAIN) await git("reset", "--quiet", "--keep", commit);
      // This refuses when main is checked out in another working copy.
      else await git("branch", "--quiet", "--no-track", "--force", "main", commit);
    },
    hasRequests: async () => (await requestBranches()).length > 0 || (await ownRefs()).length > 0,
    forgetRequests: async () => {
      await git("worktree", "prune");
      for (const name of await ownRefs()) await git("update-ref", "-d", name);
      const holders = await namesOf(MAIN, `${BACKUP}*`);
      const kept: string[] = [];
      for (const branch of await requestBranches()) {
        let isHeld = false;
        for (const holder of holders) isHeld ||= await isInside(branch, holder);
        // Git refuses to delete a branch that is checked out.
        if (!isHeld || !(await git("branch", "--quiet", "-D", short(branch)).then(() => true, () => false))) kept.push(short(branch));
      }
      return { kept };
    },
    forgetStart: async () => void await git("update-ref", "-d", START),
    ignoreBuildFolder: async () => {
      const file = resolve(repo, await git("rev-parse", "--git-path", "info/exclude"));
      const text = await readFile(file, "utf8").catch((e: unknown) => {
        if (isMissing(e)) return "";
        throw e;
      });
      if (text.split(/\r?\n/).includes(BUILD_FOLDER)) return;
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, `${text}${text === "" || text.endsWith("\n") ? "" : "\n"}${BUILD_FOLDER}\n`);
    },
    id: async () => (await ask("config", "--local", "--get", ID)) || null,
    setId: async (id) => void await git("config", "--local", ID, id),
    hasAll: async (commits) => {
      if (commits.length === 0) return true;
      const answer = (await run(repo, ["cat-file", "--batch-check=%(objecttype)"], commits.map((c) => `${c}\n`).join(""))).toString("utf8");
      return answer.trim().split("\n").every((line) => line === "commit");
    },
    firstCommitAt: async () => {
      const times = ((await ask("log", "--max-parents=0", "--format=%ct", MAIN)) ?? "").split("\n").filter((t) => t !== "").map(Number);
      return times.length === 0 ? null : Math.min(...times) * 1000;
    },
    start: () => commitOf(START),
    setStart: async (commit) => void await git("update-ref", START, commit),
    before: async (commit) => {
      const subject = await ask("log", "-1", "--format=%s", commit);
      if (subject === null) return null;
      // The runner gives this subject to the commit that saves a proposal.
      return commitOf(subject.startsWith("Describe: ") ? `${commit}^` : commit);
    },
  };
};
