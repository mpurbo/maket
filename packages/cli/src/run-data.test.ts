import assert from "node:assert/strict";
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { EventSchema } from "@maket/contracts";
import type { Event } from "@maket/contracts";
import { createGitProject } from "@maket/workspace-git";
import { projectData } from "./config.ts";
import type { ProjectData } from "./config.ts";
import { completeProject, emptyProject, EXAMPLE, finishedProject, git, maket, runExample, serve, statusWith, write } from "./project.ts";
import type { Engine } from "./project.ts";
import { openRunData, startFromLog } from "./run-data.ts";

const engines: Engine[] = [];
after(async () => {
  for (const engine of engines) await engine.stop();
});
const started = async (repo: string, home: string): Promise<Engine> => {
  const engine = await serve(repo, home);
  engines.push(engine);
  return engine;
};

const NOTICE = /This folder holds another project than at the last start\. Maket starts without run data\. The old run data is in /;

/** Makes the project new: the folder, or only its git data. */
const makeAgain = (repo: string, what = ""): void => {
  rmSync(join(repo, what), { recursive: true, force: true });
  write(repo, "README.md", "A new start\n");
  git(repo, "init", "--quiet");
  git(repo, "add", "README.md");
  git(repo, "commit", "--quiet", "-m", "A new start");
};

/** Takes away what milestone 1 did not have. */
const asMilestone1 = (repo: string, data: ProjectData): void => {
  git(repo, "config", "--local", "--unset", "maket.projectid");
  git(repo, "update-ref", "-d", "refs/maket/start");
  rmSync(data.idFile);
};

const eventsOf = (file: string): Event[] => readFileSync(file, "utf8").trim().split("\n").map((line) => EventSchema.parse(JSON.parse(line)));

test("a folder that was deleted and made again starts without the old run, and says so until the first request", async () => {
  const { repo, home, data } = await completeProject();
  const log = readFileSync(data.log, "utf8");
  makeAgain(repo);
  const engine = await started(repo, home);
  assert.match(engine.printed(), NOTICE);
  assert.ok(engine.printed().includes(`${data.dir}-old-1`));
  assert.equal(readFileSync(join(`${data.dir}-old-1`, "log.jsonl"), "utf8"), log);

  const status = await statusWith(home, repo, "No request yet");
  assert.match(status, NOTICE);
  assert.doesNotMatch(status, /Notes service/);

  // The message stays after another start, and leaves with the first request.
  await engine.stop();
  const again = await started(repo, home);
  assert.match(again.printed(), NOTICE);
  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  assert.doesNotMatch(await statusWith(home, repo, "Action required"), NOTICE);
  await again.stop();
  const last = await started(repo, home);
  assert.doesNotMatch(last.printed(), NOTICE);
  await last.stop();

  // A second time, the next number is used.
  makeAgain(repo);
  assert.ok((await started(repo, home)).printed().includes(`${data.dir}-old-2`));
  assert.ok(existsSync(`${data.dir}-old-1`));
});

test("a project whose git data was made again is another project", async () => {
  const { repo, home, data } = await completeProject();
  makeAgain(repo, ".git");
  assert.match((await started(repo, home)).printed(), NOTICE);
  assert.ok(existsSync(`${data.dir}-old-1`));
});

test("the same project keeps its run data", async () => {
  const { repo, home, data } = await completeProject();
  const engine = await started(repo, home);
  assert.doesNotMatch(engine.printed(), NOTICE);
  await statusWith(home, repo, "3 of 3 tasks complete");
  assert.ok(!existsSync(`${data.dir}-old-1`));
});

test("run data of milestone 1 stays with its project, and the mark is set from the log before a second request", async () => {
  const { repo, home, data } = await completeProject();
  asMilestone1(repo, data);
  const engine = await started(repo, home);
  assert.doesNotMatch(engine.printed(), NOTICE);
  await statusWith(home, repo, "3 of 3 tasks complete");
  assert.equal(git(repo, "log", "-1", "--format=%s", "refs/maket/start"), "Start");
  assert.equal(git(repo, "config", "--local", "maket.projectid"), readFileSync(data.idFile, "utf8").trim());

  assert.match(await runExample(home, repo), /The proposal added no new behaviour/);
  assert.equal(git(repo, "log", "-1", "--format=%s", "refs/maket/start"), "Start");
});

test("run data of milestone 1 is moved when another project is in the folder, also when its log names no commit", async () => {
  for (const isWaiting of [false, true]) {
    const { repo, home, data } = await completeProject();
    asMilestone1(repo, data);
    if (isWaiting) {
      const lines = readFileSync(data.log, "utf8").split("\n");
      writeFileSync(data.log, `${lines.slice(0, lines.findIndex((l) => l.includes('"proposal-committed"'))).join("\n")}\n`);
    }
    makeAgain(repo);
    assert.match((await started(repo, home)).printed(), NOTICE, `waiting: ${isWaiting}`);
  }
});

test("when the first request changed no file, the mark names the commit that was main, also when it comes from the log", async () => {
  const { repo, home } = emptyProject();
  cpSync(finishedProject(), repo, { recursive: true });
  write(repo, ".gitignore", "maket/build/\n");
  git(repo, "add", "--all");
  git(repo, "commit", "--quiet", "-m", "Mine");
  const mine = git(repo, "rev-parse", "main");
  await started(repo, home);
  assert.match(await runExample(home, repo), /The proposal added no new behaviour/);
  assert.equal(git(repo, "rev-parse", "refs/maket/start"), mine);
  assert.equal(await startFromLog(eventsOf((await projectData(repo, { MAKET_HOME: home })).log), createGitProject(repo)), mine);
});

test("another project is refused while the engine of the old one still runs, and nothing moves", async () => {
  const { repo, home, data } = await completeProject();
  const engine = await started(repo, home);
  makeAgain(repo);
  const refused = await maket(home, "serve", repo, "--port", "0", "--simulated-agent", join(EXAMPLE, "script.ts"));
  assert.equal(refused.code, 1);
  assert.match(refused.out, new RegExp(`Maket already runs for this project, as process ${engine.child.pid}\\.`));
  assert.ok(existsSync(data.log));
  assert.ok(!existsSync(`${data.dir}-old-1`));
});

test("a start that was cut off after the project got its id is not taken for another project", async () => {
  const { repo, data } = await completeProject();
  rmSync(data.idFile);
  assert.deepEqual(await openRunData(data, createGitProject(repo), eventsOf(data.log)), { notice: null });
  assert.equal(readFileSync(data.idFile, "utf8").trim(), git(repo, "config", "--local", "maket.projectid"));
});

test("the lock stays in its place when run data moves", async () => {
  const { repo, data } = await completeProject();
  makeAgain(repo);
  writeFileSync(data.lockFile, "1\n");
  const { notice } = await openRunData(data, createGitProject(repo), eventsOf(data.log));
  assert.match(notice!, NOTICE);
  assert.ok(existsSync(data.lockFile));
  assert.deepEqual([existsSync(data.log), existsSync(join(`${data.dir}-old-1`, "lock"))], [false, false]);
});
