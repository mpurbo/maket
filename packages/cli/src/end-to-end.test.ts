import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { after, test } from "node:test";
import { promisify } from "node:util";
import { EventSchema, HealthSchema, OverviewSchema, TraceLineSchema } from "@maket/contracts";
import type { Effect, Event, Overview } from "@maket/contracts";
import { projectData } from "./config.ts";
import { emptyProject, env, EXAMPLE, git, maket, serve } from "./project.ts";
import type { Engine } from "./project.ts";

const run = promisify(execFile);
const pause = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const engines: Engine[] = [];
after(async () => {
  for (const engine of engines) await engine.stop();
});

const started = async (repo: string, home: string): Promise<Engine> => {
  const engine = await serve(repo, home);
  engines.push(engine);
  return engine;
};

/** The local API, as any client uses it. */
const api = (engine: Engine) => async (method: "GET" | "POST", path: string, body?: unknown): Promise<unknown> => {
  const response = await fetch(`${engine.url}${path}`, {
    method,
    headers: { authorization: `Bearer ${engine.token}`, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  assert.equal(response.status, 200, `${method} ${path}: ${await response.clone().text()}`);
  return response.json();
};

const overviewOf = async (engine: Engine): Promise<Overview> => OverviewSchema.parse(await api(engine)("GET", "/api/overview"));

const until = async <T>(ask: () => Promise<T>, isDone: (value: T) => boolean, what: string, seconds = 120): Promise<T> => {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await pause(50)) {
    const value = await ask();
    if (isDone(value)) return value;
  }
  throw new Error(`Waited more than ${seconds} seconds for: ${what}`);
};

const sendRequest = (engine: Engine): Promise<unknown> =>
  api(engine)("POST", "/api/changes", { text: readFileSync(join(EXAMPLE, "request.md"), "utf8") });

/** Answers a question with its recommendation, and approves the structure. */
const answerAll = async (engine: Engine, items: Overview["needsYou"]): Promise<void> => {
  for (const item of items.filter((i) => i.options.length > 0)) {
    await api(engine)("POST", `/api/items/${encodeURIComponent(item.id)}`, { answer: item.recommendation ?? "approve" });
  }
};

/** The task of each commit on main that Maket made for a task. */
const tasksOnMain = (repo: string): string[] =>
  git(repo, "log", "main", "--format=%(trailers:key=Maket-Task,valueonly)").split("\n").filter((line) => line !== "").sort();

/** Starts the service from the code in `repo`, adds notes with the tool and lists them. */
const useNotes = async (repo: string): Promise<string> => {
  const service = spawn(process.execPath, [join(repo, "service/src/main.ts")], { env: { ...process.env, NOTES_PORT: "0" }, stdio: ["ignore", "pipe", "inherit"] });
  try {
    const [line] = (await once(createInterface(service.stdout), "line")) as [string];
    const url = /http:\S+/.exec(line)?.[0];
    assert.ok(url !== undefined, line);
    const notes = async (...args: string[]): Promise<string> =>
      (await run(process.execPath, [join(repo, "cli/src/main.ts"), ...args], { env: { ...process.env, NOTES_URL: url } })).stdout;
    await notes("add", "Water the plants");
    await notes("add", "Call Ana");
    return await notes("list");
  } finally {
    service.kill();
  }
};

test("the example goes from a request to merged, tested code, through the API only", async () => {
  const { repo, home } = emptyProject();
  const engine = await started(repo, home);

  await sendRequest(engine);
  const waiting = await until(() => overviewOf(engine), (o) => o.needsYou.length === 2, "two items");
  assert.deepEqual(waiting.needsYou.map((i) => i.id), ["question:storage", "approval:structure"]);
  assert.equal(waiting.phase, "waiting-for-owner");
  await answerAll(engine, waiting.needsYou);
  const overview = await until(() => overviewOf(engine), (o) => o.phase === "closed" || o.phase === "stopped", "the end of the run");
  assert.equal(overview.phase, "closed");

  const cell = (part: string, f: string) => overview.parts.find((p) => p.id === part)!.features.find((x) => x.id === f)!;
  assert.deepEqual([cell("service", "notes.add").status, cell("service", "notes.list").status], ["works with a stand-in", "works with a stand-in"]);
  assert.equal(cell("service", "notes.add").note, "a file store");
  assert.deepEqual([cell("cli", "notes.add").status, cell("cli", "notes.list").status], ["done", "done"]);
  assert.deepEqual(overview.needsYou.map((i) => i.id), ["stand-in:memory-store"]);
  assert.deepEqual(overview.links, [{ contract: "notes-api", title: "Notes API", from: "service", to: "cli" }]);

  // The API has no list of tasks. The trace of a task has one line for each attempt.
  const attempts = async (task: string): Promise<number> =>
    TraceLineSchema.array().parse(await api(engine)("GET", `/api/trace/${task}`)).filter((l) => /^Attempt \d+:/.test(l.text)).length;
  assert.equal(await attempts("cli-notes"), 2);
  assert.equal(await attempts("service-notes"), 1);
  const cliTrace = TraceLineSchema.array().parse(await api(engine)("GET", "/api/trace/cli-notes")).map((l) => l.text).join("\n");
  assert.match(cliTrace, /These tests fail: \[notes\.list\/2\]/);
  const health = HealthSchema.parse(await api(engine)("GET", "/api/health"));
  assert.deepEqual([health.mergedTasks, health.firstTime], [3, 2]);
  assert.equal(health.tokensByRole.review, 4200);

  // The code on main works, and nothing else is left in the working copy.
  assert.equal(git(repo, "branch", "--show-current"), "main");
  assert.equal(await useNotes(repo), "1 Water the plants\n2 Call Ana\n");
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(git(repo, "ls-files", "maket/build"), "");
  assert.deepEqual(tasksOnMain(repo), ["cli-notes", "e2e-notes", "service-notes"]);
  const checked = await maket(home, "check", repo);
  assert.equal(checked.code, 0, checked.out);
});

// Restart

const readLog = (file: string): Event[] => {
  try {
    // The last line can be half written.
    return readFileSync(file, "utf8").split("\n").slice(0, -1).map((line) => EventSchema.parse(JSON.parse(line)));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
};

/** Kills the engine as soon as the log holds a new request that `isWanted` accepts. Gives the id of that request. */
const killAfter = async (engine: Engine, log: string, seen: Set<string>, isWanted: (e: Effect) => boolean): Promise<string> => {
  for (const end = Date.now() + 120_000; Date.now() < end; await pause(2)) {
    const found = readLog(log).flatMap((e) => (e.data.kind === "effect-requested" ? [e.data.request] : [])).find((r) => isWanted(r) && !seen.has(r.id));
    if (found !== undefined) {
      engine.child.kill("SIGKILL");
      await once(engine.child, "exit");
      seen.add(found.id);
      return found.id;
    }
    assert.equal(engine.child.exitCode, null, "The engine ended by itself.");
  }
  throw new Error("The request did not come.");
};

test("the run ends closed, with each task merged once, when the engine is killed at four moments", async () => {
  const { repo, home } = emptyProject();
  const { log } = await projectData(repo, env(home));
  const seen = new Set<string>();
  const moments: ((e: Effect) => boolean)[] = [
    (e) => e.kind === "run-session",
    (e) => e.kind === "verify-task",
    (e) => e.kind === "merge-task",
    (e) => e.kind === "close-change",
  ];

  let engine = await started(repo, home);
  await sendRequest(engine);
  const killed: string[] = [];
  for (const isWanted of moments) {
    // The owner's answers are needed once, after the first restart.
    const answering = until(() => overviewOf(engine).catch(() => null), (o) => o === null || o.needsYou.some((i) => i.options.length > 0), "an item")
      .then((o) => (o === null ? undefined : answerAll(engine, o.needsYou)), () => undefined);
    killed.push(await killAfter(engine, log, seen, isWanted));
    await answering.catch(() => undefined);
    engine = await started(repo, home);
  }
  assert.deepEqual(killed.map((id) => id.split(":")[0]), ["shape", "verify", "merge", "close"]);

  const last = await until(async () => {
    const o = await overviewOf(engine);
    await answerAll(engine, o.needsYou);
    return o;
  }, (o) => o.phase === "closed" || o.phase === "stopped", "the end of the run", 240);
  assert.equal(last.phase, "closed");
  assert.deepEqual(tasksOnMain(repo), ["cli-notes", "e2e-notes", "service-notes"]);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(await useNotes(repo), "1 Water the plants\n2 Call Ana\n");
  // Every event of the log has the next number.
  assert.deepEqual(readLog(log).map((e) => e.seq), readLog(log).map((_, i) => i + 1));
});
