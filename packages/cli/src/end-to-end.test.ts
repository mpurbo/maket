import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { once } from "node:events";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createInterface } from "node:readline";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { ConversationViewSchema, CoverageViewSchema, DashboardSchema, EventSchema, GuideViewSchema, HealthSchema, PageViewSchema, TraceLineSchema } from "@maket/contracts";
import type { Dashboard, Description, Effect, Event, Task } from "@maket/contracts";
import { parseDescription } from "@maket/description";
import type { FakeStep } from "@maket/harness-fake";
import { notesFiles } from "../../description/src/fixture.ts";
import { projectData } from "./config.ts";
import { completeProject, emptyProject, env, EXAMPLE, folder, freePort, git, maket, serve, serveAgent, useAgent } from "./project.ts";
import type { Engine } from "./project.ts";
import * as terminal from "./text.ts";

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

const dashboardOf = async (engine: Engine): Promise<Dashboard> => DashboardSchema.parse(await api(engine)("GET", "/api/dashboard"));

const until = async <T>(ask: () => Promise<T>, isDone: (value: T) => boolean, what: string, seconds = 120): Promise<T> => {
  let last: T | undefined;
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await pause(50)) {
    last = await ask();
    if (isDone(last)) return last;
  }
  throw new Error(`Waited more than ${seconds} seconds for: ${what}\n${JSON.stringify(last)}`);
};

const sendRequest = (engine: Engine): Promise<unknown> =>
  api(engine)("POST", "/api/requests", { text: readFileSync(join(EXAMPLE, "request.md"), "utf8") });

/** Gives every question its recommended answer, and approves the structure. Does nothing when no proposal waits. */
const decideAll = async (engine: Engine, { decision }: Dashboard): Promise<void> => {
  if (decision === null) return;
  const answers = Object.fromEntries(decision.questions.map((q) => [q.id, q.choices.find((c) => c.isRecommended)!.name]));
  await api(engine)("POST", "/api/decisions", { request: decision.request, proposal: decision.proposal, answers, verdict: decision.approval === null ? null : "approved", text: null });
};

const isComplete = ({ request }: Dashboard): boolean => request?.steps.at(-1)?.state === "done";
const hasEnded = (d: Dashboard): boolean => isComplete(d) || d.request?.steps.some((s) => s.state === "stopped") === true;

/** The task of each commit on main that Maket made for a task. */
const tasksOnMain = (repo: string): string[] =>
  git(repo, "log", "main", "--format=%(trailers:key=Maket-Task,valueonly)").split("\n").filter((line) => line !== "").sort();

type Notes = (...args: string[]) => Promise<string>;

/** Starts the service from the code in `repo`, and gives `use` the command line tool. The version that keeps notes in memory ignores `file`. */
const withService = async <T>(repo: string, file: string, use: (notes: Notes) => Promise<T>): Promise<T> => {
  const service = spawn(process.execPath, [join(repo, "service/src/main.ts")], { env: { ...process.env, NOTES_PORT: "0", NOTES_FILE: file }, stdio: ["ignore", "pipe", "inherit"] });
  try {
    const [line] = (await once(createInterface(service.stdout), "line")) as [string];
    const url = /http:\S+/.exec(line)?.[0];
    assert.ok(url !== undefined, line);
    return await use(async (...args) => (await run(process.execPath, [join(repo, "cli/src/main.ts"), ...args], { env: { ...process.env, NOTES_URL: url } })).stdout);
  } finally {
    service.kill();
  }
};

/** Adds two notes and lists them. */
const useNotes = (repo: string, file = join(folder("notes"), "notes.json")): Promise<string> =>
  withService(repo, file, async (notes) => {
    await notes("add", "Water the plants");
    await notes("add", "Call Ana");
    return notes("list");
  });

test("the example goes from a request to merged, tested code, through the API only", async () => {
  const { repo, home } = emptyProject();
  const engine = await started(repo, home);

  await sendRequest(engine);
  const waiting = await until(() => dashboardOf(engine), (d) => d.decision !== null, "the decision");
  assert.equal(waiting.decision!.count, 2);
  assert.deepEqual(waiting.decision!.questions.map((q) => q.id), ["storage"]);
  assert.equal(waiting.decision!.approval?.counts, "2 new parts, 1 new contract, 2 new decisions");
  assert.deepEqual(waiting.decision!.approval?.decisions.map((d) => d.origin), [
    "Where it comes from: the recommended answer to “Where should notes be stored?”.", "Where it comes from: the agent decided this itself.",
  ]);
  assert.equal(waiting.structure.shows, "changes");
  await decideAll(engine, waiting);
  const end = await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  assert.ok(isComplete(end), end.request?.now);

  const box = (part: string) => end.structure.boxes.find((b) => b.id === part)!;
  assert.deepEqual([box("service").words, box("cli").words], ["Temporary solution", "Complete"]);
  assert.deepEqual(end.temporary.map((t) => t.id), ["memory-store"]);
  assert.equal(end.decision, null);
  // The first attempt of the command line tool had the same decision, and it is there once.
  assert.deepEqual(end.decidedAlone.map((d) => [d.title, d.who]), [
    ["Use the service on one computer only", "Decided in proposal 1"], ["The ids of notes are 1, 2, 3 and so on.", "Decided by the agent of “Save and list notes in the service”"],
    ["Without a command, the tool prints how to use it.", "Decided by the agent of “Add and list notes from the terminal”"],
  ]);
  assert.deepEqual(end.structure.lines.map(({ user, provider, contract }) => ({ user, provider, contract })), [{ user: "cli", provider: "service", contract: "notes-api" }]);

  // The trace of a task has one line for each attempt.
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

// The other answers

const proposal = (engine: Engine, number: number): Promise<Dashboard> =>
  until(() => dashboardOf(engine), (d) => d.decision?.proposal === number, `proposal ${number}`);

test('the answer "In a file" gives a second proposal, and notes that survive a restart', async () => {
  const { repo, home } = emptyProject();
  const engine = await started(repo, home);
  await sendRequest(engine);
  const { request } = (await proposal(engine, 1)).decision!;
  await api(engine)("POST", "/api/decisions", { request, proposal: 1, answers: { storage: "In a file" }, verdict: null, text: null });

  const second = await proposal(engine, 2);
  assert.deepEqual(second.decision!.kept, [{ question: "Where should notes be stored?", choice: "In a file" }]);
  assert.deepEqual(second.decision!.questions, []);
  assert.match(second.decision!.reason!, /“In a file”/);
  assert.equal(second.decision!.approval!.decisions.find((d) => d.title === "Keep the notes in a file")!.origin, "Where it comes from: your answer “In a file” to “Where should notes be stored?”.");
  await decideAll(engine, second);

  const end = await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  assert.ok(isComplete(end), end.request?.now);
  assert.deepEqual(end.temporary, []);
  assert.deepEqual(end.structure.boxes.flatMap((b) => b.features.map((f) => f.words)), ["Complete", "Complete", "Complete", "Complete"]);

  const file = join(folder("notes"), "notes.json");
  assert.equal(await useNotes(repo, file), "1 Water the plants\n2 Call Ana\n");
  assert.equal(await withService(repo, file, (notes) => notes("list")), "1 Water the plants\n2 Call Ana\n");
  assert.equal(git(repo, "status", "--porcelain"), "");
});

test("each entry of the source document is in the coverage list, from the proposal to the complete request", async () => {
  const { repo, home } = emptyProject();
  const engine = await started(repo, home);
  assert.equal((await maket(home, "request", repo, "--source", join(EXAMPLE, "requirements.md"))).code, 0);
  const statuses = async () => CoverageViewSchema.parse(await api(engine)("GET", "/api/coverage")).rows.map((r) => r.status);
  const LEFT_OUT = ["Later", "Later", "Dropped", "Not a requirement"];

  const first = (await proposal(engine, 1)).decision!;
  const { coverage: groups } = first.approval!;
  assert.deepEqual([groups!.included.length, groups!.later.map((r) => r.number)], [6, [7, 8]]);
  assert.deepEqual(await statuses(), ["Planned", "Planned", "Planned", "Planned", "Planned", "Rule", ...LEFT_OUT]);

  // With the other answer, entry 7 is in the proposal too.
  await api(engine)("POST", "/api/decisions", { request: first.request, proposal: 1, answers: { storage: "In a file" }, verdict: null, text: null });
  const second = await proposal(engine, 2);
  assert.deepEqual(second.decision!.approval!.coverage!.included.at(-1)?.where, [{ title: "List all notes, behaviour 3", to: "#/feature/notes.list" }]);
  await api(engine)("POST", "/api/decisions", { request: first.request, proposal: 2, answers: {}, verdict: "approved", text: null });
  const end = await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  assert.ok(isComplete(end), end.request?.now);
  assert.deepEqual(await statuses(), ["Complete", "Complete", "Complete", "Complete", "Complete", "Rule", "Complete", ...LEFT_OUT.slice(1)]);
  assert.match(git(repo, "show", `main:maket/sources/${first.request}/coverage.md`), /\| 7 \| Notes are still there after a restart of the service\. \| In the description \| \[List all notes\]/);
});

test("the notice of the reader is in proposal 2, and the request is still completed", async () => {
  const { repo, home } = emptyProject();
  const engine = await started(repo, home);
  await sendRequest(engine);
  const first = (await proposal(engine, 1)).decision!;
  // The reader understood the first proposal.
  assert.deepEqual([first.pages.flatMap((p) => p.notes), first.unclear], [[], []]);
  await api(engine)("POST", "/api/decisions", { request: first.request, proposal: 1, answers: { storage: "In a file" }, verdict: null, text: null });

  const second = await proposal(engine, 2);
  // The page was not clear before the rewrite and after it, and the owner reads it once.
  const notes = second.decision!.pages.flatMap((p) => p.notes.map((note) => [p.to, note]));
  assert.equal(notes.length, 1);
  assert.equal(notes[0]![0], "#/feature/notes.list");
  assert.match(notes[0]![1]!, /^Not clear: .* could not answer: What happens when something goes wrong\?$/);
  assert.deepEqual(second.decision!.unclear, []);
  const agents = readLog((await projectData(repo, env(home))).log).flatMap(({ data: d }) =>
    (d.kind === "effect-requested" && d.request.kind === "run-session" ? [d.request.role] : []));
  assert.deepEqual(agents, ["shape", "read", "shape", "read", "shape", "read"]);

  await decideAll(engine, second);
  const end = await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  assert.ok(isComplete(end), end.request?.now);
  assert.ok(HealthSchema.parse(await api(engine)("GET", "/api/health")).tokensByRole.read > 0);
});

test("each address that status prints leads to a page", async () => {
  const { repo, home } = emptyProject();
  const engine = await started(repo, home);
  await sendRequest(engine);
  await proposal(engine, 1);
  const { out } = await maket(home, "status", repo);
  const found = [...out.matchAll(/http:\/\/\S+/g)].map((m) => new URL(m[0]));
  // The conversation, and then the overview, three features, a contract and two parts.
  assert.equal(found.length, 8);

  // The browser finds the page of an address with this file.
  const file = await fetch(`${engine.url}/route.js`, { headers: { authorization: `Bearer ${engine.token}` } });
  const { routeOf } = await import(`data:text/javascript,${encodeURIComponent(await file.text())}`) as { routeOf: (hash: string) => { view: string; id?: string } };
  for (const address of found) {
    assert.deepEqual([address.origin, address.searchParams.get("token")], [engine.url, engine.token]);
    const { view, id } = routeOf(address.hash);
    if (address === found[0]) {
      assert.equal(view, "conversation");
      assert.equal(ConversationViewSchema.parse(await api(engine)("GET", "/api/conversation")).entries.length, 2);
      continue;
    }
    assert.equal(view, "page", address.hash);
    const page = PageViewSchema.parse(await api(engine)("GET", `/api/page/${encodeURIComponent(id!)}`));
    assert.equal(page.mark, "New", address.hash);
  }
});

test('after "Request changes" the example proposes the same again, and can still be approved', async () => {
  const { repo, home } = emptyProject();
  const engine = await started(repo, home);
  await sendRequest(engine);
  const first = await proposal(engine, 1);
  await api(engine)("POST", "/api/decisions", { request: first.decision!.request, proposal: 1, answers: {}, verdict: "changes-requested", text: "Use a database." });

  const second = await proposal(engine, 2);
  assert.deepEqual(second.structure, first.structure);
  assert.match(second.decision!.reason!, /“Use a database\.”/);
  assert.equal(second.decision!.questions[0]!.again, "You did not answer it for proposal 1.");
  await decideAll(engine, second);
  await until(() => dashboardOf(engine), (d) => d.request?.tasks !== null, "the tasks");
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

test("the example is built through the adapter of the real agent, also when its plan limit is reached", async () => {
  const { repo, home } = emptyProject();
  const shared = folder("shared");
  const traced: string[] = [];
  const receiver = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    traced.push(...[...Buffer.concat(chunks).toString("utf8").matchAll(/"name":"([^"]+)","kind":1/g)].map((m) => m[1]!));
    res.end();
  }).listen(0, "127.0.0.1");
  after(() => receiver.close());
  await once(receiver, "listening");
  useAgent(home, "example", { sharedFolder: shared, traceUrl: `http://127.0.0.1:${(receiver.address() as AddressInfo).port}` });
  const engine = await serveAgent(repo, home, { MAKET_AFTER_RESET_MS: "0" });
  engines.push(engine);
  await sendRequest(engine);
  const waiting = await until(() => dashboardOf(engine), (d) => d.decision !== null, "the decision");
  assert.equal(waiting.simulated, null);
  await decideAll(engine, waiting);
  const end = await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  assert.ok(isComplete(end), end.request?.now);

  const events = readLog((await projectData(repo, env(home))).log);
  // One building session reached the limit. After the reset, the same session continued.
  const [limited, ...more] = events.flatMap((e) => (e.data.kind === "session-ended" && e.data.outcome === "interrupted" ? [{ ...e.data, at: e.at }] : []));
  assert.ok(limited !== undefined && more.length === 0);
  assert.equal(limited.cause, "limit");
  const session = events.flatMap((e) => (e.data.kind === "session-started" && e.data.effect === limited.effect ? [e.data.session] : []))[0]!;
  const continued = events.flatMap((e) => (e.data.kind === "effect-requested" && e.data.request.kind === "run-session" && e.data.request.resume !== undefined ? [{ at: e.at, ...e.data.request.resume }] : []));
  assert.deepEqual(continued.map((c) => [c.session, c.because]), [[session, "interrupted"]]);
  assert.ok(Date.parse(continued[0]!.at) >= Date.parse(limited.until!), `${continued[0]!.at} is before ${limited.until}`);

  const attempts = (task: string): number => events.filter(({ data: d }) => d.kind === "effect-requested" && d.request.kind === "prepare-task" && d.request.task === task).length;
  assert.deepEqual(["service-notes", "cli-notes", "e2e-notes"].map(attempts), [1, 2, 1]);
  assert.deepEqual(tasksOnMain(repo), ["cli-notes", "e2e-notes", "service-notes"]);
  assert.equal(await useNotes(repo), "1 Water the plants\n2 Call Ana\n");
  await until(async () => traced, (names) => names.includes("request"), "the trace of the request");
  assert.deepEqual(["session build", "verify task", "task", "request"].map((name) => traced.filter((t) => t === name).length), [5, 4, 3, 1]);
  assert.doesNotMatch(engine.printed(), /traces/);
  // The copy in the shared folder is the same code, and works without the project.
  const copy = join(shared, basename(repo));
  assert.ok(end.request!.now.includes(copy), end.request!.now);
  assert.equal(await useNotes(copy), "1 Water the plants\n2 Call Ana\n");
  assert.equal(git(repo, "status", "--porcelain"), "");
});

/** A second request on the finished example. The agent of its first task also builds and tests the behaviour of the second task. */
const builtTooMuch = (): FakeStep[] => {
  const page = "features/notes/add.md";
  const more = [5, 6].map((id) => `  - { id: ${id}, part: service, text: "If the text ${id === 5 ? "has more than 200 characters" : "holds a line break"}, the service answers 400 and saves nothing." }\n`).join("");
  const task = (id: string, behaviour: string, needs: string[]): Task => ({ id, title: `Build ${id}`, part: "service", behaviours: [behaviour], paths: ["service/**"], needs, steps: 2 });
  const api = readFileSync(join(EXAMPLE, "files/service/src/api.ts"), "utf8");
  const saves = "  return { status: 201,";
  const text = notesFiles[page];
  assert.ok(text !== undefined && api.includes(saves));
  const refuses = (behaviour: string, name: string, text: string): string => `
test("[${behaviour}] ${name} is refused, and nothing is saved", () => {
  const store = createMemoryStore();
  assert.equal(answer(store, { method: "POST", path: "/notes", body: { text: ${text} } }).status, 400);
  assert.deepEqual(store.all(), []);
});
`;
  const built = { summary: "Done", decisions: [], standIns: [] };
  return [
    { role: "shape", task: null, attempt: 1, result: { files: [{ path: page, text: text.replace(/\n---\n/, `\n${more}---\n`) }], questions: [] } },
    { role: "plan", task: null, attempt: 1, result: { tasks: [task("long-text", "notes.add/5", []), task("line-breaks", "notes.add/6", ["long-text"])] } },
    {
      role: "build", task: "long-text", attempt: 1, result: built,
      files: {
        "service/src/api.ts": api.replace(saves, `  if (text.length > 200 || text.includes("\\n")) return { status: 400, body: { error: "The text is too long or has a line break." } };\n${saves}`),
        "service/test/refused.test.ts": `import assert from "node:assert/strict";
import { test } from "node:test";
import { answer } from "../src/api.ts";
import { createMemoryStore } from "../src/store.ts";
${refuses("notes.add/5", "a long text", '"a".repeat(201)')}${refuses("notes.add/6", "a text with a line break", '"Buy\\nmilk"')}`,
      },
    },
    // Nothing is left to do, so this agent changes no file.
    { role: "build", task: "line-breaks", attempt: 1, result: built },
    { role: "guide", task: null, attempt: 1, result: { title: "Operate Notes", intro: "", start: [{ text: "Show how the tool is used.", run: "node --version" }], test: [], stop: [], configure: [], problems: [] } },
  ];
};

test("a behaviour that an earlier task of the request has built already is accepted, because its tests fail on the code from before the request", async () => {
  const { repo, home, data } = await completeProject();
  const script = join(folder("script"), "script.ts");
  writeFileSync(script, `export const script = ${JSON.stringify(builtTooMuch())};\n`);
  const engine = await serve(repo, home, "--simulated-agent", script);
  engines.push(engine);
  await api(engine)("POST", "/api/requests", { text: "Refuse long texts and line breaks." });

  const reportOf = async (task: string) => readLog(data.log).flatMap((e) => (e.data.kind === "task-verified" && e.data.effect === `verify:${task}:1` ? [e.data.report] : []))[0];
  const report = await until(() => reportOf("line-breaks"), (r) => r !== undefined, "the checks of the second task");
  assert.deepEqual(report, { ok: true, problems: [], proven: ["notes.add/6"] });
  const end = await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  assert.ok(isComplete(end), end.request?.now);
  // The guide of the first request is replaced.
  assert.deepEqual(guideOnMain(repo).start.map((s) => s.run), ["node --version"]);
});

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
    // The owner's decision is needed once, after the first restart.
    const answering = until(() => dashboardOf(engine).catch(() => null), (d) => d === null || d.decision !== null, "a decision")
      .then((d) => (d === null ? undefined : decideAll(engine, d)), () => undefined);
    killed.push(await killAfter(engine, log, seen, isWanted));
    await answering.catch(() => undefined);
    engine = await started(repo, home);
  }
  assert.deepEqual(killed.map((id) => id.split(":")[0]), ["shape", "verify", "merge", "close"]);

  const last = await until(async () => {
    const d = await dashboardOf(engine);
    await decideAll(engine, d);
    return d;
  }, hasEnded, "the end of the run", 240);
  assert.ok(isComplete(last), last.request?.now);
  assert.deepEqual(tasksOnMain(repo), ["cli-notes", "e2e-notes", "service-notes"]);
  assert.equal(git(repo, "status", "--porcelain"), "");
  assert.equal(await useNotes(repo), "1 Water the plants\n2 Call Ana\n");
  // Every event of the log has the next number.
  assert.deepEqual(readLog(log).map((e) => e.seq), readLog(log).map((_, i) => i + 1));
});

test("[request.build/8] parts are merged one after the other when their test commands do nothing without tests", async () => {
  const { repo, home } = emptyProject();
  const script = join(folder("guarded"), "script.ts");
  // The form that a real agent wrote: without a test file the command succeeds, and writes no report.
  writeFileSync(script, `
    import { script as steps } from ${JSON.stringify(pathToFileURL(join(EXAMPLE, "script.ts")).href)};
    const guarded = (f) => ({ ...f, text: f.text.replace(/test: '(.* "([a-z0-9]+)[/].*)'/g, (_, command, dir) => \`test: 'if find \${dir} -name "*.test.ts" 2>/dev/null | grep -q .; then \${command}; fi'\`) });
    export const script = steps.map((s) => (s.role === "shape" ? { ...s, result: { ...s.result, files: s.result.files.map(guarded) } } : s));
  `);
  const engine = await serve(repo, home, "--simulated-agent", script);
  engines.push(engine);
  await sendRequest(engine);
  await decideAll(engine, await until(() => dashboardOf(engine), (d) => d.decision !== null, "a decision"));
  const end = await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  const events = readLog((await projectData(repo, env(home))).log).map((e) => e.data);
  assert.deepEqual(events.filter((d) => d.kind === "merge-refused"), []);
  assert.ok(isComplete(end), end.request?.now);
  for (const part of ["service", "cli"]) assert.match(readFileSync(join(repo, `maket/description/parts/${part}/part.md`), "utf8"), /if find /);
});

test("Ctrl+C ends a check that would run for minutes, and the next start repeats it", async () => {
  const { repo, home } = emptyProject();
  // The fraction makes the command different from every other one on this computer.
  const command = `sleep 300.${process.pid}`;
  const slowFolder = folder("slow");
  const [script, seen] = ["script.ts", "env.txt"].map((name) => join(slowFolder, name)) as [string, string];
  writeFileSync(script, `
    import { script as steps } from ${JSON.stringify(pathToFileURL(join(EXAMPLE, "script.ts")).href)};
    const slow = (f) => ({ ...f, text: f.text.replace(/test: '.*'/g, "test: 'env > ${seen}; ${command}'") });
    export const script = steps.map((s) => (s.role === "shape" ? { ...s, result: { ...s.result, files: s.result.files.map(slow) } } : s));
  `);
  const running = (): Promise<string[]> => run("pgrep", ["-f", `^${command}$`]).then((r) => r.stdout.trim().split("\n"), () => []);
  const { log } = await projectData(repo, env(home));

  const first = await serve(repo, home, "--simulated-agent", script);
  engines.push(first);
  await sendRequest(first);
  await decideAll(first, await until(() => dashboardOf(first), (d) => d.decision !== null, "a decision"));
  assert.equal((await until(running, (pids) => pids.length > 0, "the check")).length, 1);
  // A command of the project follows the same rules for packages as an agent.
  const variables = readFileSync(seen, "utf8").split("\n");
  for (const rule of ["npm_config_ignore_scripts=true", "npm_config_registry=https://registry.npmjs.org/", "pnpm_config_ignore_scripts=true", "pnpm_config_registry=https://registry.npmjs.org/"]) assert.ok(variables.includes(rule), rule);
  const began = Date.now();
  first.child.kill("SIGINT");
  await once(first.child, "exit");
  assert.ok(Date.now() - began < 10_000, `${Date.now() - began} ms`);
  assert.deepEqual(await running(), []);
  // Nothing says that the task failed.
  assert.deepEqual(readLog(log).filter((e) => e.data.kind === "task-verified" || e.data.kind === "effect-failed"), []);

  const second = await serve(repo, home, "--simulated-agent", script);
  engines.push(second);
  assert.equal((await until(running, (pids) => pids.length > 0, "the check after a new start")).length, 1);
  assert.deepEqual((await dashboardOf(second)).request?.now.includes("failed"), false);
  // This is what a terminal window sends when it is closed. Nobody reads the output any more.
  second.child.stdout!.destroy();
  second.child.kill("SIGHUP");
  await once(second.child, "exit");
  assert.deepEqual([second.child.exitCode, existsSync((await projectData(repo, env(home))).addressFile)], [0, false]);
  assert.deepEqual(await running(), []);
});

/** The guide that Maket saved in the main branch. */
const guideOnMain = (repo: string) => {
  const { value } = parseDescription({ ...notesFiles, "guide/guide.md": git(repo, "show", "main:maket/description/guide/guide.md") }) as { value: Description };
  assert.ok(value.guide !== undefined);
  return value.guide;
};

test("the example has a checked guide in main", async () => {
  const { repo } = await completeProject();
  const guide = guideOnMain(repo);
  assert.deepEqual([guide.checked?.passed, guide.warning, guide.temporary.map((t) => t.title)], [true, false, ["Notes are stored in memory"]]);
  assert.equal(git(repo, "log", "-1", "--format=%s", "main"), "Guide: how to operate Notes");
});

/** The script of the example, with one guide for each attempt. `change` is code that gets the good guide as \`g\`, and gives the list of guides. */
const scriptWithGuides = (change: string): string => {
  const file = join(folder("script"), "script.ts");
  writeFileSync(file, `
    import { script as steps } from ${JSON.stringify(pathToFileURL(join(EXAMPLE, "script.ts")).href)};
    const guides = (g) => ${change};
    export const script = steps.flatMap((s) => (s.role === "guide" ? guides(s.result).map((result, i) => ({ ...s, attempt: i + 1, result })) : [s]));
  `);
  return file;
};

test("the example goes from a document to a checked guide", async () => {
  const { repo, home } = emptyProject();
  const engine = await started(repo, home);
  assert.equal((await maket(home, "request", repo, "--source", join(EXAMPLE, "requirements.md"))).code, 0);
  const first = (await proposal(engine, 1)).decision!;
  assert.equal((await maket(home, "ask", repo, "--request", first.request, "--proposal", "1", "Why is there a service?")).code, 0);
  const answered = await until(() => dashboardOf(engine), (d) => d.decision?.asked[0]?.state === "answered", "the answer");
  assert.equal(answered.decision!.proposal, 1);
  await decideAll(engine, answered);
  const end = await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  assert.ok(isComplete(end), end.request?.now);

  const get = api(engine);
  const coverage = CoverageViewSchema.parse(await get("GET", "/api/coverage"));
  assert.deepEqual(coverage.rows.map((r) => r.status), ["Complete", "Temporary solution", "Complete", "Temporary solution", "Complete", "Rule", "Later", "Later", "Dropped", "Not a requirement"]);
  const guide = GuideViewSchema.parse(await get("GET", "/api/guide"));
  assert.deepEqual([guide.state, guide.warning, guide.temporary.length], ["Checked", null, 1]);
  assert.deepEqual(git(repo, "ls-tree", "-r", "--name-only", "main:maket/sources").split("\n"), [`${first.request}/coverage.md`, `${first.request}/requirements.md`]);
  const talk = ConversationViewSchema.parse(await get("GET", "/api/conversation"));
  assert.deepEqual(talk.entries.map((e) => e.title), ["Request", "Proposal 1", "Question about proposal 1", "Answer", "Approved", "Complete"]);
  const checked = await maket(home, "check", repo);
  assert.equal(checked.code, 0, checked.out);
});

/** The steps that a person reads in the file, below its header: a command, what they should see, and whether the command keeps running. */
const stepsOnPage = (text: string): { run: string; expect: string | null; stays: boolean }[] =>
  text.replace(/^---\n[^]*?\n---\n/, "").split(/^(?=\d+\. )/m).slice(1).flatMap((step) => {
    const blockAfter = (words: RegExp): string | null => words.exec(step)?.[1]?.replace(/^ {3}/gm, "") ?? null;
    const run = blockAfter(/```sh\n([^]*?)\n {3}```/);
    return run === null ? [] : [{ run, expect: blockAfter(/You should see:\n\n {3}```\n([^]*?)\n {3}```/), stays: step.includes("This command keeps running.") }];
  });

test("a person who does only what the guide says sees what it says", async () => {
  const { repo } = await completeProject();
  const clone = join(folder("clone"), "notes");
  git(repo, "clone", "--quiet", repo, clone);
  const steps = stepsOnPage(readFileSync(join(clone, "maket/description/guide/guide.md"), "utf8"));
  assert.deepEqual(steps.map((s) => s.stays), [true, false, false]);
  const port = await freePort();
  const environment = { ...process.env, NOTES_PORT: String(port), NOTES_URL: `http://127.0.0.1:${port}` };
  const windows: ChildProcess[] = [];
  try {
    for (const step of steps) {
      // Each command in a terminal window of its own.
      const window = spawn("sh", ["-c", `exec ${step.run}`], { cwd: clone, env: environment, stdio: ["ignore", "pipe", "pipe"] });
      let seen = "";
      for (const output of [window.stdout, window.stderr]) output.setEncoding("utf8").on("data", (text: string) => { seen += text; });
      if (step.stays) windows.push(window);
      else await once(window, "close");
      await until(async () => seen, (text) => text.includes(step.expect!), `${step.run} prints ${step.expect}`, 20);
      assert.equal(window.exitCode, step.stays ? null : 0, step.run);
    }
  } finally {
    for (const window of windows) window.kill("SIGINT");
  }
});

test("the terminal shows the same questions, coverage, agents and guide as the Build Dashboard", async () => {
  const { repo, home } = emptyProject();
  const script = join(folder("script"), "script.ts");
  writeFileSync(script, `
    import { script as steps } from ${JSON.stringify(pathToFileURL(join(EXAMPLE, "script.ts")).href)};
    export const script = steps.map((s) => (s.role === "answer" ? { ...s, delayMs: 4000, reports: ["Reads the page Notes API"] } : s));
  `);
  const engine = await serve(repo, home, "--simulated-agent", script);
  engines.push(engine);
  await maket(home, "request", repo, "--source", join(EXAMPLE, "requirements.md"));
  const { decision } = await proposal(engine, 1);
  const status = async (): Promise<string> => (await maket(home, "status", repo)).out;
  const has = (out: string, ...texts: string[]): void => { for (const text of texts) assert.ok(out.includes(text), `${text}\n\n${out}`); };

  const { included, later, dropped, notRequired } = decision!.approval!.coverage!;
  const { title, hint } = terminal.coverageText(decision!.approval!.coverage!);
  has(await status(), title, hint!, ...[...included, ...later, ...dropped, ...notRequired].map((r) => `- ${r.number}. ${r.text}`), ...later.map((r) => r.why!));

  await maket(home, "ask", repo, "--request", decision!.request, "--proposal", "1", "Why is there a service?");
  const during = await until(() => dashboardOf(engine), (d) => d.agents.rows.some((r) => r.reports.length > 0), "the report of the agent");
  assert.deepEqual([during.agents.rows.map((r) => r.title), during.decision!.asked.map((q) => [q.text, q.state])], [["Answers your question"], [["Why is there a service?", "open"]]]);
  has(await status(), "Answers your question", "Reads the page Notes API", "- Why is there a service?", terminal.ASKED.open);

  const after = await until(() => dashboardOf(engine), (d) => d.decision?.asked[0]?.state === "answered", "the answer");
  const [first] = after.decision!.asked[0]!.answer!;
  assert.ok(first?.kind === "paragraph");
  has(await status(), first.text.map((t) => t.text).join(""));

  await decideAll(engine, after);
  const end = await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  has(await status(), `Guide: ${end.guide!.title} (${end.guide!.state.toLowerCase()})`, end.guide!.file, "#/guide", "#/coverage", "#/conversation");
});

test("a guide that fails twice is corrected", async () => {
  const { repo, home } = emptyProject();
  const { log } = await projectData(repo, env(home));
  const engine = await serve(repo, home, "--simulated-agent", scriptWithGuides(`[
    { ...g, start: [{ ...g.start[0], run: "node service/main.ts" }] },
    { ...g, test: [g.test[0], { ...g.test[1], expect: "1: Buy milk" }] },
    g,
  ]`));
  engines.push(engine);
  await sendRequest(engine);
  await decideAll(engine, await until(() => dashboardOf(engine), (d) => d.decision !== null, "a decision"));
  const end = await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  assert.ok(isComplete(end), end.request?.now);
  const checks = readLog(log).flatMap((e) => (e.data.kind === "guide-checked" ? [e.data] : []));
  assert.deepEqual(checks.map((c) => c.failed?.step ?? null), [1, 3, null]);
  assert.match(checks[0]!.problems[0]!.what, /^`node service\/main\.ts` ended, but it must keep running\. It printed:\n[^]*Cannot find module/);
  assert.match(checks[1]!.problems[0]!.what, /^`node cli\/src\/main\.ts list` did not print "1: Buy milk"\. It printed:\n1 Buy milk/);
  assert.equal(guideOnMain(repo).checked?.passed, true);
});

test("the engine is killed during the check of the guide: its service ends, and the request is completed", async () => {
  const { repo, home } = emptyProject();
  const mark = join(folder("mark"), "port.txt");
  // Only the first check waits here.
  const script = scriptWithGuides(`[{ ...g, test: [{ text: "Wait.", run: ${JSON.stringify(`test -e ${mark} || { echo "$NOTES_PORT" > ${mark}; sleep 60; }`)} }, ...g.test] }]`);
  const first = await serve(repo, home, "--simulated-agent", script);
  engines.push(first);
  await sendRequest(first);
  await decideAll(first, await until(() => dashboardOf(first), (d) => d.decision !== null, "a decision"));
  await until(async () => existsSync(mark) && readFileSync(mark, "utf8") !== "", (isThere) => isThere, "the check of the guide");
  const address = `http://127.0.0.1:${readFileSync(mark, "utf8").trim()}/notes`;
  assert.equal((await fetch(address)).status, 200);
  first.child.kill("SIGKILL");
  await once(first.child, "exit");
  await until(() => fetch(address).then(() => false, () => true), (isGone) => isGone, "the end of the service", 5);

  const second = await serve(repo, home, "--simulated-agent", script);
  engines.push(second);
  const end = await until(() => dashboardOf(second), hasEnded, "the end of the run");
  assert.ok(isComplete(end), end.request?.now);
  assert.equal(guideOnMain(repo).checked?.passed, true);
});

test("git status in the project shows nothing of Maket while a request runs", async () => {
  const { repo, home } = emptyProject();
  const engine = await started(repo, home);
  await sendRequest(engine);
  const waits = await until(() => dashboardOf(engine), (d) => d.decision !== null, "a decision");
  assert.equal(git(repo, "status", "--porcelain"), "");
  // The folder is there, so git has something to ignore.
  assert.notEqual(git(repo, "status", "--porcelain", "--ignored"), "");
  await decideAll(engine, waits);
  await until(() => dashboardOf(engine), hasEnded, "the end of the run");
  assert.equal(git(repo, "status", "--porcelain"), "");
});

test("the terminal shows the same waits, cost and times as the Build Dashboard", async () => {
  const { repo, home } = emptyProject();
  const engine = await started(repo, home);
  // The texts of the Build Dashboard, as a browser gets them.
  const response = await fetch(`${engine.url}/words.js`, { headers: { authorization: `Bearer ${engine.token}` } });
  assert.equal(response.status, 200);
  const browser = await import(`data:text/javascript,${encodeURIComponent(await response.text())}`) as Pick<typeof terminal, "costText" | "timeText" | "waitText" | "signInText" | "DECISIONS" | "ASKED" | "coverageText" | "agoText" | "silentText">;
  assert.equal(browser.DECISIONS, terminal.DECISIONS);
  assert.deepEqual(browser.ASKED, terminal.ASKED);
  for (const [included, later] of [[6, 4], [1, 1], [2, 0]] as const) {
    const row = { number: 1, text: "", under: [], status: "Later" as const, where: [], why: "" };
    const groups = { included: Array(included).fill(row), later: Array(later).fill(row), dropped: [], notRequired: [] };
    assert.deepEqual(browser.coverageText(groups), terminal.coverageText(groups));
  }

  for (const limitUsd of [null, 20]) for (const isPlan of [true, false]) {
    assert.equal(browser.costText({ usd: 3.2, limitUsd, isPlan }), terminal.costText({ usd: 3.2, limitUsd, isPlan }));
  }
  for (const [worked, stoodStill] of [[0, 0], [1, 1], [61, 120], [1500, 59]] as const) {
    const time = { workedMs: worked * 60_000, stoodStillMs: stoodStill * 60_000 };
    assert.equal(browser.timeText(time), terminal.timeText(time));
  }
  const now = new Date(2026, 11, 27, 10, 0);
  for (const until of [null, new Date(2026, 11, 27, 14, 5), new Date(2026, 11, 28, 9, 30), new Date(2026, 11, 27, 9, 0)]) {
    const wait = { text: "Maket waits.", until: until?.toISOString() ?? null };
    assert.equal(browser.waitText(wait, now), terminal.waitText(wait, now));
  }
  for (const ms of [0, 5000, 60_000, 299_999, 300_000, 3_600_000]) {
    assert.equal(browser.agoText(ms), terminal.agoText(ms));
    for (const limit of [1, 45]) assert.equal(browser.silentText(ms, limit), terminal.silentText(ms, limit));
  }
  for (const signIn of [null, { endsAt: now.toISOString(), isSoon: true }, { endsAt: now.toISOString(), isSoon: false }]) {
    assert.equal(browser.signInText(signIn), terminal.signInText(signIn));
  }
});
