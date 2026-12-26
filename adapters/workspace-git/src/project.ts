import { gitFor } from "./git.ts";

export const MAIN = "refs/heads/main";
/** Names the commit before the first request. It is not a branch, so it does not appear among the branches of the owner. */
export const START = "refs/maket/start";

const ID = "maket.projectid";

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
};

export const createGitProject = (repo: string): GitProject => {
  const run = gitFor(repo);
  const git = async (...args: string[]): Promise<string> => (await run(repo, args)).toString("utf8").trim();
  /** The answer of git, or null when it refuses. */
  const ask = (...args: string[]): Promise<string | null> => git(...args).catch(() => null);
  const commitOf = (name: string): Promise<string | null> => ask("rev-parse", "--verify", "--quiet", `${name}^{commit}`);

  return {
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
