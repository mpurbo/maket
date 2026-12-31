import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import type { IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { AgentsViewSchema, ConversationViewSchema, CoverageViewSchema, DashboardSchema, GuideViewSchema, HealthSchema, PageViewSchema, TraceLineSchema } from "@maket/contracts";
import type { Covered, Dashboard, SessionEvent } from "@maket/contracts";
import type { Ports, Runner } from "@maket/runner";
import { createRunner } from "@maket/runner";
import { dashboard } from "@maket/views";
import type { Answer as AgentAnswer, Memory } from "../../runner/src/memory.ts";
import { answers, built, memory, milestone1bLog, milestone1Log, milestone2Log, milestone3aLog, operates, runnerFor, shaped, withGuide } from "../../runner/src/memory.ts";
import { createEventNotifier, startServer } from "./index.ts";

const TOKEN = "a-secret-token";
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

const publicDir = mkdtempSync(join(tmpdir(), "maket-web-"));
writeFileSync(join(publicDir, "index.html"), "<!doctype html><title>Maket</title>");
writeFileSync(join(publicDir, "app.js"), "// the page");
writeFileSync(join(publicDir, "icon.svg"), "<svg/>");
after(() => rmSync(publicDir, { recursive: true, force: true }));

type Started = { runner: Runner; port: number; url: string; notifications: ReturnType<typeof createEventNotifier> };
type Answer = { status: number; headers: IncomingHttpHeaders; text: string };
type Call = { method?: string; headers?: Record<string, string>; body?: string };

const closers: (() => Promise<void>)[] = [];
after(async () => {
  for (const close of closers) await close();
});

const start = async (ports: (m: Memory) => Partial<Ports> = () => ({}), limitUsd: () => Promise<number | null> = async () => null, answer: AgentAnswer = answers()): Promise<Started> => {
  const notifications = createEventNotifier();
  const m = memory({ answer, ports: (own) => ({ notifier: notifications, ...ports(own) }) });
  let clock = Date.parse("2026-12-24T10:00:00.000Z");
  return serving(createRunner({ ports: m.ports, repo: m.repo, now: () => new Date((clock += 1000)) }), notifications, limitUsd);
};

const serving = async (runner: Runner, notifications: Started["notifications"], limitUsd: () => Promise<number | null> = async () => null): Promise<Started> => {
  await runner.start();
  const server = await startServer({ runner, port: 0, token: TOKEN, publicDir, notifications, isSimulated: true, notice: "Another project", program: "/opt/maket/main.ts", project: "/tmp/my notes", limitUsd });
  closers.push(async () => {
    await server.close();
    await runner.stop();
  });
  return { runner, port: Number(new URL(server.url).port), url: server.url, notifications };
};

/** One request with exactly these headers. `fetch` can't set Host or Origin. */
const call = (port: number, path: string, o: Call = {}): Promise<Answer> =>
  new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method: o.method ?? "GET", headers: { host: `127.0.0.1:${port}`, ...o.headers } }, (res) => {
      let text = "";
      res.setEncoding("utf8").on("data", (d: string) => { text += d; }).on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, text }));
    });
    req.on("error", reject);
    req.end(o.body);
  });

const bearer = { authorization: `Bearer ${TOKEN}` };
const post = (port: number, path: string, body: unknown, headers: Record<string, string> = bearer): Promise<Answer> =>
  call(port, path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

/** The cookie that the first route gives. */
const signIn = async (port: number): Promise<string> => {
  const answer = await call(port, `/?token=${TOKEN}`);
  return String(answer.headers["set-cookie"]?.[0]).split(";")[0]!;
};

/** Sends a request and waits until the run waits for the approval of the structure. */
const requestChange = async (s: Started): Promise<void> => {
  assert.equal((await post(s.port, "/api/requests", { text: "Save notes" })).status, 200);
  await s.runner.idle();
};

test("a request without the token gets 401", async () => {
  const { port } = await start();
  for (const path of ["/", "/app.js", "/api/dashboard", "/api/agents", "/api/health", "/api/stream"]) {
    assert.equal((await call(port, path)).status, 401, path);
  }
  assert.equal((await call(port, "/api/dashboard", { headers: { authorization: "Bearer wrong" } })).status, 401);
  assert.equal((await call(port, "/?token=wrong")).status, 401);
  assert.equal((await post(port, "/api/requests", { text: "Save notes" }, {})).status, 401);
});

test("the address with the token sets a cookie that scripts and other sites can't use, and leads to the page", async () => {
  const { port } = await start();
  const answer = await call(port, `/?token=${TOKEN}`);
  assert.equal(answer.status, 302);
  assert.equal(answer.headers.location, "/");
  const cookie = String(answer.headers["set-cookie"]?.[0]);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  assert.ok(!answer.text.includes(TOKEN));

  const page = await call(port, "/", { headers: { cookie: cookie.split(";")[0]! } });
  assert.equal(page.status, 200);
  assert.match(String(page.headers["content-type"]), /text\/html/);
  assert.match(page.text, /<title>Maket<\/title>/);
});

test("a request with a wrong Host gets 403", async () => {
  const { port } = await start();
  for (const host of ["example.com", `example.com:${port}`, "127.0.0.1:1", `localhost.example.com:${port}`]) {
    assert.equal((await call(port, "/api/dashboard", { headers: { ...bearer, host } })).status, 403, host);
  }
  assert.equal((await call(port, "/api/dashboard", { headers: { ...bearer, host: `localhost:${port}` } })).status, 200);
});

test("a POST from another website gets 403 and sends no command, also with a valid cookie", async () => {
  const s = await start();
  const cookie = await signIn(s.port);
  const before = s.runner.events(0).length;
  const answer = await post(s.port, "/api/requests", { text: "Save notes" }, { cookie, origin: "https://example.com" });
  assert.equal(answer.status, 403);
  await s.runner.idle();
  assert.equal(s.runner.events(0).length, before);
  assert.equal(s.runner.snapshot().change, null);

  const own = await post(s.port, "/api/requests", { text: "Save notes" }, { cookie, origin: `http://127.0.0.1:${s.port}` });
  assert.equal(own.status, 200);
});

test("the trace of a task and the health of the run match their schemas", async () => {
  const s = await start();
  await requestChange(s);
  await post(s.port, "/api/decisions", await approval(s));
  await s.runner.idle();

  const trace = await call(s.port, "/api/trace/cli-notes", { headers: bearer });
  assert.equal(trace.status, 200);
  const lines = TraceLineSchema.array().parse(JSON.parse(trace.text));
  assert.equal(lines[0]?.text, "Attempt 1: prepare a clean folder");

  const health = await call(s.port, "/api/health", { headers: bearer });
  assert.equal(health.status, 200);
  assert.equal(HealthSchema.parse(JSON.parse(health.text)).mergedTasks, 3);
});

test("a second request while another one is active gives 409", async () => {
  const s = await start();
  await requestChange(s);
  const second = await post(s.port, "/api/requests", { text: "Something else" });
  assert.equal(second.status, 409);
  assert.equal(JSON.parse(second.text).reason, "Another request is active.");
});

test("a body that is not the expected JSON gives 400 and sends no command", async () => {
  const s = await start();
  const wrong = [
    await call(s.port, "/api/requests", { method: "POST", headers: bearer, body: "{" }),
    await post(s.port, "/api/requests", { text: "  " }),
    await post(s.port, "/api/requests", { words: "Save notes" }),
  ];
  assert.deepEqual(wrong.map((a) => a.status), [400, 400, 400]);
  assert.equal(s.runner.events(0).length, 0);
});

test("the stream delivers `changed` after a command, and `notify` with the text of a notification", async () => {
  const s = await start();
  const controller = new AbortController();
  const response = await fetch(`${s.url}/api/stream`, { headers: bearer, signal: controller.signal });
  assert.equal(response.status, 200);
  assert.match(String(response.headers.get("content-type")), /text\/event-stream/);
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let seen = "";
  const until = async (pattern: RegExp): Promise<void> => {
    while (!pattern.test(seen)) {
      const { done, value } = await reader.read();
      if (done) throw new Error(`The stream ended. It held: ${seen}`);
      seen += value;
    }
  };
  try {
    await requestChange(s);
    await until(/event: changed\ndata: \d+\n\n/);
    // The run now waits for the approval, and says so.
    await until(/event: notify\ndata: "Maket waits for your decision on proposal 1\."\n\n/);
  } finally {
    controller.abort();
  }
});

test("50 reports in a moment give at most 2 events, and the last state is told", async () => {
  let release = (): void => {};
  const released = new Promise<void>((done) => { release = done; });
  let report = (): void => {};
  const mayReport = new Promise<void>((done) => { report = done; });
  const s = await start(({ ports }) => {
    const busy = {
      ...ports.harness.shape,
      run: async function* (): AsyncIterable<SessionEvent> {
        yield { kind: "started", session: "s-1" };
        await mayReport;
        for (let i = 1; i <= 50; i += 1) yield { kind: "activity", summary: `Reads file ${i}` };
        await released;
        yield { kind: "ended", outcome: "failed", reason: "Enough" };
      },
    };
    return { harness: { ...ports.harness, shape: busy } };
  });
  await post(s.port, "/api/requests", { text: "Save notes" });
  const controller = new AbortController();
  const response = await fetch(`${s.url}/api/stream`, { headers: bearer, signal: controller.signal });
  let seen = "";
  const reading = (async () => { for await (const text of response.body!.pipeThrough(new TextDecoderStream())) seen += text; })().catch(() => {});
  const told = (): number => seen.split("event: agents\n").length - 1;
  const lastReport = async (): Promise<string | undefined> => {
    const answer = await call(s.port, "/api/agents", { headers: bearer });
    return AgentsViewSchema.parse(JSON.parse(answer.text)).rows[0]?.reports.at(-1)?.text;
  };
  try {
    while (!seen.includes("connected")) await pause(5);
    report();
    while (told() === 0) await pause(5);
    await pause(1300);
    assert.equal(told(), 2);
    assert.equal(await lastReport(), "Reads file 50");
    assert.equal((await dashboardOf(s)).agents.rows[0]?.title, "Writes proposal 1");
    await pause(1100);
    assert.equal(told(), 2);
  } finally {
    controller.abort();
    release();
    await reading;
  }
});

test("a path that leaves the folder of the page gives 404", async () => {
  const { port } = await start();
  for (const path of ["/..%2f..%2fpackage.json", "/../../package.json", "/%2e%2e/package.json", "/missing.js", "/api/unknown", "/sub/app.js", "/%E0%A4%A"]) {
    assert.equal((await call(port, path, { headers: bearer })).status, 404, path);
  }
  assert.equal((await call(port, "/app.js", { headers: bearer })).status, 200);
});

test("the icon of the browser tab has the type of a picture", async () => {
  const { port } = await start();
  const icon = await call(port, "/icon.svg", { headers: bearer });
  assert.deepEqual([icon.status, icon.headers["content-type"]], [200, "image/svg+xml"]);
});

test("the addresses of milestone 1 are gone", async () => {
  const { port } = await start();
  assert.equal((await call(port, "/api/overview", { headers: bearer })).status, 404);
  for (const path of ["/api/changes", "/api/items/approval%3Astructure", "/api/looked"]) assert.equal((await post(port, path, { text: "Save notes", answer: "approve" })).status, 404, path);
});

test("a method that a route does not know gives 405", async () => {
  const { port } = await start();
  assert.equal((await call(port, "/api/dashboard", { method: "POST", headers: bearer })).status, 405);
  assert.equal((await call(port, "/api/requests", { headers: bearer })).status, 405);
});

test("the dashboard can show the recorded logs of milestone 1", async () => {
  const shown = async (name: Parameters<typeof milestone1Log>[0]) => {
    const runner = runnerFor(memory({ log: milestone1Log(name), ...(name === "complete" ? { main: Object.fromEntries(shaped.files.map((f) => [f.path, f.text])) } : {}) }));
    await runner.start();
    await runner.idle();
    const { main, shown: description, required, warnings } = await runner.views();
    assert.ok(description.ok);
    const d = dashboard({ main: main.ok ? main.value : null, shown: description.value, required, warnings, problems: [], snapshot: runner.snapshot(), live: runner.live(), sessionMs: runner.sessionMs, isSimulated: true, notice: null, program: "/opt/maket/main.ts", project: "/tmp/notes", now: new Date().toISOString(), events: runner.events(0), readiness: runner.readiness() });
    assert.deepEqual(DashboardSchema.parse(d), d);
    await runner.stop();
    return d;
  };
  const complete = await shown("complete");
  assert.deepEqual(complete.structure.boxes.map((b) => [b.title, b.words]), [["Command line tool", "Complete"], ["Notes service", "Temporary solution"]]);
  assert.deepEqual([complete.request?.decided.length, complete.temporary.map((t) => [t.title, t.effect])], [1, [["Used instead of a file store", null]]]);
  for (const [name, selected] of [["waiting", null], ["one-answer", "In memory for now"]] as const) {
    const { decision, structure } = await shown(name);
    assert.deepEqual([decision?.count, decision?.questions[0]?.selected, decision?.questions[0]?.choices.map((c) => c.effect)], [2, selected, [null, null]], name);
    assert.deepEqual([decision?.approval?.counts, structure.boxes.map((b) => b.words)], ["2 new parts, 1 new contract", ["New, 2 features", "New, 2 features"]], name);
  }
});

test("the recorded logs of all earlier milestones give a conversation", async () => {
  const logs = [
    milestone1Log("complete"), milestone1Log("one-answer"), milestone1Log("waiting"),
    ...[milestone1bLog, milestone2Log, milestone3aLog].flatMap((log) => [log("complete"), log("building"), log("waiting")]),
  ];
  for (const [i, log] of logs.entries()) {
    const runner = runnerFor(memory({ log }));
    const s = await serving(runner, createEventNotifier());
    const answer = await call(s.port, "/api/conversation", { headers: bearer });
    const view = ConversationViewSchema.parse(JSON.parse(answer.text));
    const titles = view.entries.map((e) => e.title);
    const proposals = log.filter((e) => e.data.kind === "phase-changed" && e.data.phase === "shaping").map((_, n) => `Proposal ${n + 1}`);
    assert.deepEqual(titles.filter((t) => t.startsWith("Proposal")), proposals, `log ${i}`);
    assert.deepEqual([titles[0], titles.filter((t) => t === "Approved").length === 0], ["Request", view.canDecide], `log ${i}: ${titles.join(", ")}`);
    assert.ok(view.entries.some((e) => e.items.includes("The agent asks: Where should notes be stored?")), `log ${i}`);
  }
});

// The addresses for the Build Dashboard

/** The decision that approves the proposal that waits. */
const approval = async (s: Started) => ({ request: (await dashboardOf(s)).decision!.request, proposal: 1, answers: {}, verdict: "approved", text: null });
const dashboardOf = async (s: Started): Promise<Dashboard> => {
  const answer = await call(s.port, "/api/dashboard", { headers: bearer });
  assert.equal(answer.status, 200, answer.text);
  return DashboardSchema.parse(JSON.parse(answer.text));
};
/** The end of the change is refused once. */
const refusesOnce = (): ((m: Memory) => Partial<Ports>) => {
  let times = 0;
  return ({ ports }) => ({ workspace: { ...ports.workspace, closeChange: async () => (++times === 1 ? { problems: [{ where: "README.md", what: "It has changes" }] } : ports.workspace.closeChange()) } });
};

test("[request.decide/7] a decision is accepted once, and a second one is refused with a reason", async () => {
  const s = await start();
  await requestChange(s);
  const body = await approval(s);
  assert.equal((await post(s.port, "/api/decisions", body)).status, 200);
  const second = await post(s.port, "/api/decisions", body);
  assert.equal(second.status, 409);
  assert.match(JSON.parse(second.text).reason, /No proposal waits for a decision/);
});

test("the text of a decision reaches the log unchanged, with the name of the client", async () => {
  const s = await start();
  await requestChange(s);
  const approve = await approval(s);
  const text = "Use \"one\" part.\n<b>$HOME</b> 'x'";
  assert.equal((await post(s.port, "/api/decisions", { ...approve, verdict: "changes-requested", text })).status, 200);
  const event = s.runner.events(0).map((e) => e.data).find((d) => d.kind === "decision-sent");
  assert.deepEqual(event, { kind: "decision-sent", request: approve.request, proposal: 1, answers: {}, verdict: "changes-requested", text, by: "cli" });
});

test("[request.ask/4] a question is answered while the proposal waits, and a second one at the same time is refused with a reason", async () => {
  let finish = (): void => {};
  const answered = new Promise<void>((done) => { finish = done; });
  const s = await start(({ ports }) => ({ harness: { ...ports.harness, answer: { ...ports.harness.answer, run: async function* (r) {
    await answered;
    yield* ports.harness.answer.run(r);
  } } } }));
  await requestChange(s);
  const { request } = await approval(s);
  const question = { request, proposal: 1, text: "Why \"two\" parts?\n<b>$HOME</b>" };
  for (const body of [{ ...question, by: "somebody" }, { request, proposal: 1 }, { request, text: "Why?" }, { ...question, proposal: "1" }, []]) {
    assert.equal((await post(s.port, "/api/questions", body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await post(s.port, "/api/questions", question)).status, 200);
  const second = await post(s.port, "/api/questions", { ...question, text: "And?" });
  assert.deepEqual([second.status, JSON.parse(second.text)], [409, { reason: "An agent still answers your last question." }]);
  assert.deepEqual((await dashboardOf(s)).decision?.asked, [{ number: 1, text: question.text, state: "open", answer: null }]);
  finish();
  await s.runner.idle();
  const { decision } = await dashboardOf(s);
  assert.deepEqual([decision?.proposal, decision?.asked.map((q) => q.state)], [1, ["answered"]]);
});

test("a decision that does not have the expected form gives 400 and sends no command", async () => {
  const s = await start();
  await requestChange(s);
  const before = s.runner.events(0).length;
  const approve = await approval(s);
  const { proposal: _proposal, ...withoutProposal } = approve;
  const { request: _request, ...withoutRequest } = approve;
  for (const body of [withoutProposal, withoutRequest, { ...approve, by: "somebody" }, { ...approve, answers: { storage: 1 } }, { ...approve, verdict: "yes" }, { ...approve, proposal: "1" }, []]) {
    assert.equal((await post(s.port, "/api/decisions", body)).status, 400, JSON.stringify(body));
  }
  assert.equal(s.runner.events(0).length, before);
});

test("the dashboard passes its schema before a request, while a proposal waits and at the end", async () => {
  const s = await start();
  const empty = await dashboardOf(s);
  assert.deepEqual([empty.title, empty.request, empty.notice, empty.structure.boxes], ["This project has no description yet", null, "Another project", []]);
  assert.match(empty.simulated!, /Simulated agent/);
  assert.equal(empty.commands.request, "node /opt/maket/main.ts request '/tmp/my notes' request.md");

  await requestChange(s);
  const waiting = await dashboardOf(s);
  assert.deepEqual([waiting.title, waiting.notice, waiting.decision?.proposal, waiting.structure.shows], ["Notes", null, 1, "changes"]);
  assert.equal(waiting.decision?.approval?.counts, "2 new parts, 1 new contract");

  await post(s.port, "/api/decisions", await approval(s));
  await s.runner.idle();
  const end = await dashboardOf(s);
  assert.deepEqual([end.decision, end.request?.steps.map((x) => x.state), end.structure.boxes.map((b) => b.words)], [null, ["done", "done", "done", "done", "done"], ["Complete", "Complete"]]);
});

test("a request can have a source document, which is read and numbered", async () => {
  const s = await start();
  const source = { name: "my requirements.md", text: "# Tool\n\n- add\n- list\n" };
  for (const wrong of [{ text: "Save notes", source: "x" }, { text: "Save notes", source: { name: "a.md" } }, { source }, { text: " ", source }, { text: "Save notes", document: source }]) {
    assert.equal((await post(s.port, "/api/requests", wrong)).status, 400, JSON.stringify(wrong));
  }
  const refused = await post(s.port, "/api/requests", { text: "Save notes", source: { name: "a.md", text: "---" } });
  assert.deepEqual([refused.status, JSON.parse(refused.text)], [409, { reason: "The document has no text." }]);
  assert.equal(s.runner.events(0).length, 0);

  assert.equal((await post(s.port, "/api/requests", { text: "Save notes", source })).status, 200);
  await s.runner.idle();
  assert.deepEqual(s.runner.snapshot().source, { name: "my-requirements.md", text: source.text, entries: [{ number: 1, text: "add", under: ["Tool"] }, { number: 2, text: "list", under: ["Tool"] }] });
  const view = ConversationViewSchema.parse(JSON.parse((await call(s.port, "/api/conversation", { headers: bearer })).text));
  assert.deepEqual(view.entries[0]?.notes.map((line) => line.map((piece) => piece.text).join("")), ["With the source document my-requirements.md, which has 2 entries."]);
});

test("the coverage of a source document has an address, which gives 404 for a request without one", async () => {
  const coverage: Covered[] = [{ entry: 1, status: "included", where: ["notes.add/3"] }, { entry: 2, status: "later", why: "Not now." }];
  const s = await start((m) => ({ harness: { ...m.ports.harness, shape: { ...m.ports.harness.shape, run: (r) => ({ async *[Symbol.asyncIterator](): AsyncIterator<SessionEvent> {
    yield { kind: "started", session: r.id };
    yield { kind: "ended", outcome: "finished", result: { ...shaped, coverage } };
  } }) } } }));
  const get = () => call(s.port, "/api/coverage", { headers: bearer });
  const none = await get();
  assert.deepEqual([none.status, none.text], [404, "The last request has no source document.\n"]);
  assert.equal((await post(s.port, "/api/requests", { text: "Save notes", source: { name: "a.md", text: "- add\n- share\n" } })).status, 200);
  await s.runner.idle();
  const view = CoverageViewSchema.parse(JSON.parse((await get()).text));
  assert.deepEqual([view.title, view.rows.map((r) => [r.number, r.status])], ["a.md", [[1, "Planned"], [2, "Later"]]]);
  assert.equal(view.folder, `maket/sources/${s.runner.snapshot().change!.id}`);
  assert.deepEqual((await dashboardOf(s)).decision?.approval?.coverage?.later.map((r) => r.why), ["Not now."]);
  assert.equal((await post(s.port, "/api/coverage", {})).status, 405);
});

test("the guide has an address, which gives 404 without a guide", async () => {
  const s = await start();
  const get = () => call(s.port, "/api/guide", { headers: bearer });
  assert.deepEqual([(await get()).status, (await get()).text], [404, "This project has no guide yet. An agent writes it when a request is built.\n"]);
  assert.equal((await dashboardOf(s)).guide, null);

  const { port } = await serving(runnerFor(memory({ main: withGuide })), createEventNotifier());
  const view = GuideViewSchema.parse(JSON.parse((await call(port, "/api/guide", { headers: bearer })).text));
  assert.deepEqual([view.title, view.project, view.folder, view.chapters.length], ["Operate Notes", "Notes", "cd '/tmp/my notes'", 3]);
  assert.equal((await post(port, "/api/guide", {})).status, 405);
});

test("an extra answer is recorded with the text that the server shows, and can be taken back", async () => {
  const s = await start();
  await requestChange(s);
  const request = s.runner.snapshot().change!.id;
  const body = { request, about: "proposal:1:approval", says: "not-needed", isOn: true };
  const isOn = async () => (await dashboardOf(s)).decision?.approval?.subject.isOn;
  assert.equal(await isOn(), false);
  assert.equal((await post(s.port, "/api/feedback", body)).status, 200);
  assert.equal(await isOn(), true);
  assert.deepEqual(s.runner.snapshot().feedback, [{ about: "proposal:1:approval", says: "not-needed", text: "Approval of proposal 1" }]);
  assert.deepEqual(HealthSchema.parse(JSON.parse((await call(s.port, "/api/health", { headers: bearer })).text)).feedback, [{ says: "You didn't need to tell me", about: "Approval of proposal 1", request: "Save notes" }]);
  assert.equal((await post(s.port, "/api/feedback", { ...body, isOn: false })).status, 200);
  assert.equal(await isOn(), false);
  // The proposal still waits.
  assert.equal((await dashboardOf(s)).decision?.proposal, 1);
});

test("an extra answer about something that is not shown is refused, and a wrong body gives 400", async () => {
  const s = await start();
  await requestChange(s);
  const request = s.runner.snapshot().change!.id;
  const body = { request, about: "proposal:1:approval", says: "not-needed", isOn: true };
  const before = s.runner.events(0).length;
  for (const wrong of [{ about: "proposal:2:approval" }, { about: "" }, { says: "should-have-told" }]) {
    const answer = await post(s.port, "/api/feedback", { ...body, ...wrong });
    assert.deepEqual([answer.status, JSON.parse(answer.text)], [409, { reason: "This is no longer shown, so nothing was recorded." }]);
  }
  // A client can't choose the text.
  for (const wrong of [{ ...body, text: "Mine" }, { ...body, isOn: "yes" }, { ...body, says: "no" }, {}, null]) assert.equal((await post(s.port, "/api/feedback", wrong)).status, 400);
  assert.equal(s.runner.events(0).length, before);
  const other = await post(s.port, "/api/feedback", { ...body, request: "c0" });
  assert.deepEqual([other.status, JSON.parse(other.text)], [409, { reason: "This request is not shown any more." }]);
});

test("the conversation has an address, which gives 404 before the first request", async () => {
  const s = await start();
  assert.equal((await call(s.port, "/api/conversation", { headers: bearer })).status, 404);
  await requestChange(s);
  const view = ConversationViewSchema.parse(JSON.parse((await call(s.port, "/api/conversation", { headers: bearer })).text));
  assert.deepEqual([view.project, view.canDecide, view.entries.map((e) => e.title)], ["Notes", true, ["Request", "Proposal 1"]]);
  assert.ok(view.entries[1]!.items.includes("2 new parts: Command line tool, Notes service"), view.entries[1]!.items.join("\n"));
  assert.equal((await post(s.port, "/api/conversation", {})).status, 405);
});

test("a page has an address, and a wrong one gives 404", async () => {
  const s = await start();
  await requestChange(s);
  const page = await call(s.port, "/api/page/feature%3Anotes.add", { headers: bearer });
  assert.equal(page.status, 200, page.text);
  const view = PageViewSchema.parse(JSON.parse(page.text));
  assert.deepEqual([view.kind, view.title, view.mark], ["Feature", "Add a note", "New"]);
  assert.equal((await call(s.port, "/api/page/overview", { headers: bearer })).status, 200);
  for (const path of ["/api/page/feature%3Ax", "/api/page/%2e%2e", "/api/page/a/b", "/api/page/", "/api/page", "/api/page/%zz"]) assert.equal((await call(s.port, path, { headers: bearer })).status, 404, path);
  assert.equal((await call(s.port, "/api/page/feature%3Ax", { headers: bearer })).text, "This page does not exist, or it was removed.\n");
  assert.deepEqual([(await call(s.port, "/api/page/overview")).status, (await post(s.port, "/api/page/overview", {})).status], [401, 405]);
});

test("a description that can't be read is shown as problems, and has no pages", async () => {
  const s = await start(({ ports: { workspace } }) => ({ workspace: { ...workspace, description: async () => ({ "system.md": "No header" }) } }));
  const d = await dashboardOf(s);
  assert.equal(d.title, "The description can't be read");
  assert.deepEqual([d.purpose, d.problems], ["", ["system.md: The page does not start with a YAML header between two lines of ---"]]);
  assert.equal((await call(s.port, "/api/page/overview", { headers: bearer })).status, 404);
});

test("retry is refused when nothing was refused, and otherwise continues the run", async () => {
  const s = await start(refusesOnce());
  const early = await post(s.port, "/api/retry", {});
  assert.deepEqual([early.status, JSON.parse(early.text).reason], [409, "There is nothing to try again."]);
  await requestChange(s);
  assert.equal((await post(s.port, "/api/retry", {})).status, 409);
  await post(s.port, "/api/decisions", await approval(s));
  await s.runner.idle();
  assert.deepEqual((await dashboardOf(s)).retries.map((r) => [r.item, r.text, r.reasons, r.wayOut]), [["close:1", "The main branch could not be updated.", ["README.md: It has changes"], null]]);

  assert.equal((await post(s.port, "/api/retry", {})).status, 200);
  await s.runner.idle();
  const end = await dashboardOf(s);
  assert.deepEqual([end.retries, s.runner.snapshot().change?.phase], [[], "closed"]);
  assert.equal((await post(s.port, "/api/retry", {})).status, 409);
});

test("the guide that does not work waits for one of two answers", async () => {
  const wrong = { ...operates, test: [{ text: "List all notes." }] };
  const s = await start(undefined, undefined, answers({ "guide:1": wrong, "guide:2": wrong, "guide:3": wrong }));
  await requestChange(s);
  const early = await post(s.port, "/api/retry", { answer: "complete without a checked guide" });
  assert.deepEqual([early.status, JSON.parse(early.text).reason], [409, "Nothing waits for this answer."]);
  await post(s.port, "/api/decisions", await approval(s));
  await s.runner.idle();
  const [waits] = (await dashboardOf(s)).retries;
  assert.deepEqual([waits?.item, waits?.other?.answer, waits?.guide?.step?.number], ["guide", "complete without a checked guide", 2]);
  for (const body of [{ answer: 1 }, { item: "guide", answer: null }]) assert.equal((await post(s.port, "/api/retry", body)).status, 400);
  assert.equal((await post(s.port, "/api/retry", { item: "guide", answer: "yes" })).status, 409);
  assert.equal((await post(s.port, "/api/retry", { answer: "complete without a checked guide" })).status, 200);
  await s.runner.idle();
  const end = await dashboardOf(s);
  assert.deepEqual([s.runner.snapshot().change?.phase, end.retries, end.guide?.state], ["closed", [], "Not checked"]);
});

test("retry answers the item that it names, and refuses one that is not open", async () => {
  const [missing, tried] = [new Set(["service-notes", "cli-notes"]), new Set<string>()];
  // Both tasks report once that something is missing.
  const s = await start(({ ports: { harness } }) => ({
    harness: {
      ...harness,
      build: {
        ...harness.build,
        run: (r) => (!missing.has(r.task!) ? harness.build.run(r) : (async function* (): AsyncIterable<SessionEvent> {
          yield { kind: "started", session: r.id };
          yield { kind: "ended", outcome: "finished", result: { ...built, missing: [{ what: "The program ffmpeg", why: "It converts sound" }] } };
        })()),
        resume: (r, session, message) => {
          tried.add(r.task!);
          return harness.build.resume(r, session, message);
        },
      },
    },
  }));
  await requestChange(s);
  await post(s.port, "/api/decisions", await approval(s));
  await s.runner.idle();
  const open = async (): Promise<string[]> => (await dashboardOf(s)).retries.map((r) => r.item);
  assert.deepEqual((await open()).sort(), ["missing:cli-notes", "missing:service-notes"]);

  const other = await post(s.port, "/api/retry", { item: "missing:e2e-notes" });
  assert.deepEqual([other.status, JSON.parse(other.text).reason], [409, "missing:e2e-notes does not wait to be tried again."]);
  for (const body of [{ item: 1 }, { items: ["missing:cli-notes"] }]) assert.equal((await post(s.port, "/api/retry", body)).status, 400);
  assert.equal((await post(s.port, "/api/retry", { item: "missing:cli-notes" })).status, 200);
  await s.runner.idle();
  assert.deepEqual([await open(), [...tried]], [["missing:service-notes"], ["cli-notes"]]);
  assert.equal((await post(s.port, "/api/retry", { item: "missing:cli-notes" })).status, 409);
  assert.equal((await post(s.port, "/api/retry", {})).status, 200);
  await s.runner.idle();
  assert.equal(s.runner.snapshot().change?.phase, "closed");
});

test("a new request gets the limit of the settings", async () => {
  let limit: number | null = 20;
  const s = await start(refusesOnce(), async () => limit);
  await requestChange(s);
  assert.equal(s.runner.snapshot().cost.limitUsd, 20);
  // A change of the settings counts from the next request on.
  limit = null;
  await post(s.port, "/api/decisions", await approval(s));
  await s.runner.idle();
  assert.equal(s.runner.snapshot().cost.limitUsd, 20);
  await post(s.port, "/api/retry", {});
  await s.runner.idle();
  await requestChange(s);
  assert.equal(s.runner.snapshot().cost.limitUsd, null);
});

test("the limit of the open request can be changed, and a limit that is no positive number gives 400", async () => {
  const s = await start();
  const early = await post(s.port, "/api/limit", { usd: 5 });
  assert.deepEqual([early.status, /No request is active/.test(JSON.parse(early.text).reason)], [409, true]);
  await requestChange(s);
  for (const [usd, status] of [[5, 200], [2.5, 200], [null, 200], [0, 400], [-1, 400], ["5", 400], [undefined, 400]] as const) {
    assert.equal((await post(s.port, "/api/limit", { usd })).status, status, String(usd));
  }
  assert.equal((await post(s.port, "/api/limit", { usd: 5, by: "somebody" })).status, 400);
  assert.equal(s.runner.snapshot().cost.limitUsd, null);
  assert.deepEqual(s.runner.events(0).flatMap((e) => (e.data.kind === "limit-set" ? [[e.data.usd, e.data.by]] : [])), [[5, "cli"], [5, "cli"], [2.5, "cli"], [null, "cli"]]);
});

test("the dashboard holds the time of the request, and the end of the sign-in", async () => {
  const signInEndsAt = new Date(Date.now() + 86_400_000).toISOString();
  const s = await start(({ ports: { harness } }) => ({ harness: { ...harness, build: { ...harness.build, check: async () => ({ ready: true, signInEndsAt, isPlan: true }) } } }));
  await requestChange(s);
  const d = await dashboardOf(s);
  assert.deepEqual([d.signIn, d.request?.time !== null], [{ endsAt: signInEndsAt, isSoon: true }, true]);
});

test("an address that sends a command accepts only its method, no other website and no client without the token", async () => {
  const s = await start();
  const cookie = await signIn(s.port);
  for (const path of ["/api/requests", "/api/decisions", "/api/questions", "/api/feedback", "/api/retry", "/api/limit"]) {
    assert.equal((await post(s.port, path, { text: "Save notes" }, { cookie, origin: "https://example.com" })).status, 403, path);
    assert.equal((await post(s.port, path, {}, {})).status, 401, path);
    assert.equal((await call(s.port, path, { headers: bearer })).status, 405, path);
  }
  assert.equal((await post(s.port, "/api/dashboard", {})).status, 405);
  assert.equal(s.runner.events(0).length, 0);
});

test("a message about the token names the command serve in words, and no command that can't be copied", async () => {
  const { port } = await start();
  for (const path of ["/", "/?token=wrong"]) {
    const { text } = await call(port, path);
    assert.match(text, /Open the address that the command serve printed in the terminal\./);
    assert.doesNotMatch(text, /maket serve/);
  }
});
