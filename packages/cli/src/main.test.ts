import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { notesFiles } from "../../description/src/fixture.ts";
import { dataHome, ensureToken, projectData } from "./config.ts";
import { API_KEY, commandsIn, emptyProject, EXAMPLE, finishedProject, folder, git, MAIN, maket, root, serve, serveAgent, serveWith, shell, statusWith, until, useAgent, write } from "./project.ts";
import type { Engine } from "./project.ts";

const engines: Engine[] = [];
after(async () => {
  for (const engine of engines) await engine.stop();
});

// check

test("`check` on the finished example finds no problem and exits with 0", async () => {
  const { code, out } = await maket(root, "check", finishedProject());
  assert.equal(code, 0, out);
  assert.match(out, /No problems/);
});

test("`check` exits with 1 and names the file, when the command line tool imports from the service", async () => {
  const project = finishedProject();
  appendFileSync(join(project, "cli/src/main.ts"), `import { createMemoryStore } from "../../service/src/store.ts";\nvoid createMemoryStore;\n`);
  const { code, out } = await maket(root, "check", project);
  assert.equal(code, 1, out);
  assert.match(out, /cli\/src\/main\.ts: cli imports from service/);
});

test("`check` refuses a forbidden import in each language", async () => {
  const languages: [string, string, string][] = [
    ["cli/src/old.ts", `import "../../service/src/store.ts";`, "service/src/store.ts"],
    ["cli/Sources/Tool/Main.swift", "import Shelf", "service/Sources/Shelf/Shelf.swift"],
    ["cli/main.py", "import service.store", "service/store.py"],
  ];
  for (const [file, text, target] of languages) {
    const project = folder("language");
    for (const [path, page] of Object.entries(notesFiles)) write(project, join("maket/description", path), page);
    for (const path of ["cli/Package.swift", "service/Package.swift", target]) write(project, path, "");
    write(project, file, `${text}\n`);
    const { code, out } = await maket(root, "check", project);
    assert.deepEqual([code, out.split("\n").filter((line) => line.startsWith(`${file}: `)).length], [1, 1], out);
  }
});

test("`check` names the page whose header can't be read", async () => {
  const project = finishedProject();
  write(project, "maket/description/parts/cli/part.md", "---\ntitle: [Command line tool\n---\n");
  const { code, out } = await maket(root, "check", project);
  assert.equal(code, 1, out);
  assert.match(out, /parts\/cli\/part\.md: The YAML header can't be read/);
});

test("`check` prints form problems as notes, and ends with exit code 0", async () => {
  const project = finishedProject();
  const page = "maket/description/features/notes/add.md";
  const text = readFileSync(join(project, page), "utf8");
  writeFileSync(join(project, page), text.replace(/\n---\n[^]*$/, `\n---\n\nSee [this](nowhere.md).\n\n${"word ".repeat(401)}\n`));
  const { code, out } = await maket(root, "check", project);
  assert.equal(code, 0, out);
  assert.match(out, /^Note: features\/notes\/add\.md: The link to nowhere\.md leads nowhere$/m);
  assert.match(out, /^Note: features\/notes\/add\.md: The page has 403 words\./m);
  assert.match(out, /No problems/);
});

test("`check` prints a note for a guide that it can't read, and for other files beside it, and ends with exit code 0", async () => {
  const project = finishedProject();
  write(project, "maket/description/guide/guide.md", "# My own guide\n");
  write(project, "maket/description/guide/more.md", "More\n");
  const { code, out } = await maket(root, "check", project);
  assert.equal(code, 0, out);
  assert.match(out, /^Note: guide\/guide\.md: The Build Dashboard does not show this guide/m);
  assert.match(out, /^Note: guide\/more\.md: Maket does not know this file/m);
});

test("`check` says so when the project has no description, or does not exist", async () => {
  const empty = await maket(root, "check", folder("empty"));
  assert.equal(empty.code, 1);
  assert.match(empty.out, /has no description/);
  const missing = await maket(root, "check", join(root, "not-there"));
  assert.equal(missing.code, 1);
  assert.match(missing.out, /does not exist/);
});

test("`check` finds no problem in Maket's own description and code", async () => {
  const { code, out } = await maket(root, "check", join(import.meta.dirname, "../../.."));
  assert.equal(code, 0, out);
  assert.doesNotMatch(out, /were not checked/);
});

test("`check` does not load the server, so that it also works when the code of the engine can't be loaded", async () => {
  // Maket checks itself. A wrong import in a module of the engine must be reported, and must not stop the check.
  const program = `
    import { registerHooks } from "node:module";
    registerHooks({ resolve: (specifier, context, next) => {
      if (specifier === "@maket/server" || specifier === "@maket/runner") throw new Error("loaded " + specifier);
      return next(specifier, context);
    } });
    const { main } = await import(${JSON.stringify(pathToFileURL(MAIN).href)});
    process.exitCode = await main(["check", ${JSON.stringify(finishedProject())}], { out: console.log, err: console.error, env: process.env, ask: null });
  `;
  const { stdout } = await promisify(execFile)(process.execPath, ["--input-type=module", "-e", program]);
  assert.match(stdout, /No problems/);
});

// Commands

test("a folder that does not exist, or has no git repository, is named, and gets no run data", async () => {
  const home = folder("home");
  const missing = join(root, "not-there");
  for (const args of [["status", missing], ["serve", missing, "--simulated-agent", join(EXAMPLE, "script.ts")]]) {
    const { code, out } = await maket(home, ...args);
    assert.equal(code, 1, out);
    assert.ok(out.includes(`The folder ${missing} does not exist.`), out);
  }
  const { code, out } = await maket(home, "serve", folder("plain"), "--simulated-agent", join(EXAMPLE, "script.ts"));
  assert.equal(code, 1, out);
  assert.deepEqual(readdirSync(home), []);
});

test("an unknown command, or none, prints the list of commands and exits with 2", async () => {
  // `answer` was a command of milestone 1.
  for (const args of [["fly"], [], ["check"], ["answer", ".", "question:storage", "In a file"]]) {
    const { code, out } = await maket(root, ...args);
    assert.equal(code, 2, args.join(" "));
    assert.ok(out.includes(`node ${MAIN} <command>`), out);
    for (const command of ["serve", "request", "status", "decide", "ask", "retry", "limit", "trace", "check"]) assert.match(out, new RegExp(`^  ${command} <project>`, "m"), args.join(" "));
  }
});

test("`decide` with options that don't fit together prints the list of commands and exits with 2", async () => {
  const { repo, home } = emptyProject();
  for (const options of [
    [], ["--request", "r1", "--proposal", "one"], ["--request", "r1", "--approve"], ["--proposal", "1", "--approve"],
    ["--request", "r1", "--proposal", "1", "--approve", "--request-changes", "Use a database."],
    ["--request", "r1", "--proposal", "1", "--answer", "storage"],
    ["--request", "r1", "--proposal", "1", "--answer", "storage=In memory", "--answer", "storage=In a file"],
  ]) {
    const { code, out } = await maket(home, "decide", repo, ...options);
    assert.equal(code, 2, `${options.join(" ")}\n${out}`);
  }
});

// The real agent. A program that gives prepared output takes its place.

const LIMITED = 'Agents may change files only in the folder of their task. The tests that Maket runs are not limited in this way. See "Choose where Maket runs" in README.md.';
const NOT_LIMITED = "The sandbox is off, so commands of agents can reach everything that this account can reach.";

test("`serve` without a script starts the real agent", async () => {
  const { repo, home } = emptyProject();
  useAgent(home, "finished");
  const engine = await serveAgent(repo, home);
  engines.push(engine);
  await until(async () => engine.printed(), (out) => out.includes("Stop it with Ctrl+C"), "the start");
  assert.ok(engine.printed().includes(LIMITED), engine.printed());
  assert.ok(!engine.printed().includes(NOT_LIMITED));
  const status = await maket(home, "status", repo);
  assert.equal(status.code, 0, status.out);
  assert.doesNotMatch(status.out, /Simulated agent/);

  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  const { log } = await projectData(repo, { MAKET_HOME: home });
  await until(async () => readFileSync(log, "utf8"), (text) => text.includes('"session-ended"'), "the end of a session");
});

test("without the sandbox, `serve` says what the agents can reach", async () => {
  const { repo, home } = emptyProject();
  useAgent(home, "finished", { sandbox: false });
  const engine = await serveAgent(repo, home);
  engines.push(engine);
  await until(async () => engine.printed(), (out) => out.includes("Stop it with Ctrl+C"), "the start");
  assert.ok(engine.printed().includes(NOT_LIMITED) && !engine.printed().includes(LIMITED), engine.printed());
});

test("`serve` says how to sign in, and writes no run data", async () => {
  const { repo, home } = emptyProject();
  useAgent(home, "signed-out");
  const { code, out } = await maket(home, "serve", repo);
  assert.equal(code, 1, out);
  assert.match(out, /not signed in\. .*sign in\./);
  assert.deepEqual(readdirSync(home), ["settings.json"]);
});

test("`serve` says so when the agent is not installed, or the settings are wrong", async () => {
  const { repo, home } = emptyProject();
  const none = await maket(home, "serve", repo);
  assert.equal(none.code, 1, none.out);
  assert.match(none.out, /is not installed, or the setting "program" is wrong/);
  assert.deepEqual(readdirSync(home), []);

  useAgent(home, "finished", { sandbox: "no" });
  const { code, out } = await maket(home, "serve", repo);
  assert.equal(code, 1, out);
  assert.match(out, /settings\.json.*sandbox/s);
  assert.deepEqual(readdirSync(home), ["settings.json"]);
});

test("`serve` starts when the service of the agent can't be reached, and says so", async () => {
  const { repo, home } = emptyProject();
  useAgent(home, "finished");
  const engine = await serveAgent(repo, home, { TEST_CURL_EXIT: "7" });
  engines.push(engine);
  await until(async () => engine.printed(), (out) => out.includes("Stop it with Ctrl+C"), "the start");
  assert.match(engine.printed(), /can't be reached\. Maket starts, and waits when an agent needs it\./);
});

test("with an API key a request gets a limit of 20 dollars, `limit` changes it, and `limit none` removes it", async () => {
  const { repo, home } = emptyProject();
  // An agent that ends at once gives no proposal. After three tries no request is active, and nothing has a limit.
  useAgent(home, "slow", { apiKey: true });
  const engine = await serveAgent(repo, home, API_KEY);
  engines.push(engine);
  assert.match((await maket(home, "limit", repo, "5")).out, /No request is active/);
  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  const { log } = await projectData(repo, { MAKET_HOME: home });
  const limits = (): unknown[] => readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line).data).flatMap((d) => (d.kind === "change-requested" ? [d.limitUsd] : d.kind === "limit-set" ? [d.usd] : []));
  // The log also holds the command that was refused.
  assert.deepEqual(limits(), [5, 20]);
  for (const limit of ["40", "none"]) {
    const { code, out } = await maket(home, "limit", repo, limit);
    assert.equal(code, 0, out);
    assert.equal(commandsIn(out, "status").length, 1);
  }
  assert.deepEqual(limits(), [5, 20, 40, null]);
  for (const wrong of [["ten"], ["0"], ["-5"], [""], []]) assert.equal((await maket(home, "limit", repo, ...wrong)).code, 2, wrong.join());
});

test("the setting for the battery decides whether an agent starts", { skip: process.platform === "darwin" ? false : "Maket reads the battery only on macOS" }, async () => {
  const { repo, home } = emptyProject();
  useAgent(home, "example", { batteryPercent: 60 });
  engines.push(await serveAgent(repo, home, { TEST_BATTERY: "Now drawing from 'Battery Power' 50%; discharging" }));
  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  const { log } = await projectData(repo, { MAKET_HOME: home });
  const reasons = async (): Promise<string[]> => readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line).data).flatMap((d) => (d.kind === "harness-waits" ? [d.reason] : []));
  assert.match((await until(reasons, (r) => r.length > 0, "the battery"))[0]!, /at 50 percent.*below 60 percent/);
});

test("the owner is told when the sign-in ends while Maket runs", async () => {
  const { repo, home } = emptyProject();
  useAgent(home, "example");
  engines.push(await serveAgent(repo, home));
  // From here on, nobody is signed in.
  useAgent(home, "signed-out");
  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  const { log } = await projectData(repo, { MAKET_HOME: home });
  const told = async (): Promise<string[]> => readFileSync(log, "utf8").trim().split("\n").map((line) => JSON.parse(line).data).flatMap((d) => (d.kind === "effect-requested" && d.request.kind === "notify" ? [d.request.text] : []));
  assert.match((await until(told, (t) => t.length > 0, "the notification"))[0]!, /^Maket waits, because the agent can't be started\. .*not signed in/);
});

test("the run data can be read only by its owner", async () => {
  const { repo, home } = emptyProject();
  const { dir } = await projectData(repo, { MAKET_HOME: home });
  mkdirSync(dir);
  for (const open of [home, dir]) chmodSync(open, 0o755);
  engines.push(await serve(repo, home));
  assert.deepEqual([home, dir].map((path) => statSync(path).mode & 0o777), [0o700, 0o700]);
});

test("a script that does not exist is named", async () => {
  const { repo, home } = emptyProject();
  const script = join(root, "no-script.ts");
  const { code, out } = await maket(home, "serve", repo, "--simulated-agent", script);
  assert.equal(code, 1, out);
  assert.equal(out.trim(), `The script ${script} does not exist.`);
});

test("request changes with a text that begins with a hyphen is sent unchanged", async () => {
  const { repo, home } = emptyProject();
  engines.push(await serve(repo, home));
  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  const [approve] = commandsIn(await statusWith(home, repo, "Action required"), "decide");
  const id = /--request (\S+)/.exec(approve!)![1]!;
  const sent = await maket(home, "decide", repo, "--request", id, "--proposal", "1", "--request-changes", "- Use a database.\n- Use colours.");
  assert.equal(sent.code, 0, sent.out);
  assert.match(await statusWith(home, repo, "Changes requested"), /Changes requested: - Use a database\.\n\s*- Use colours\./);
});

test("a question from the terminal is answered, and status shows it with the proposal that still waits", async () => {
  const { repo, home } = emptyProject();
  engines.push(await serve(repo, home));
  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  const [ask] = commandsIn(await statusWith(home, repo, "Action required"), "ask");
  const id = /--request (\S+)/.exec(ask!)![1]!;
  const options = ["--request", id, "--proposal", "1"];
  const sent = await maket(home, "ask", repo, ...options, "- Why is there a service?");
  assert.equal(sent.code, 0, sent.out);
  const out = await statusWith(home, repo, "Without a service, the system would have one part");
  assert.match(out, /Your questions about this proposal \(1\):\n- - Why is there a service\?/);
  assert.match(out, /Do you approve this proposal\?/);
  const refused = await maket(home, "ask", repo, "--request", id, "--proposal", "2", "Why?");
  assert.deepEqual([refused.code, refused.out.trim()], [1, "Proposal 2 does not wait for a decision. Proposal 1 does."]);
  for (const wrong of [options, ["Why?"], ["--request", id, "Why?"], ["--request", id, "--proposal", "one", "Why?"], [...options, "Why", "this?"]]) {
    const { code, out: text } = await maket(home, "ask", repo, ...wrong);
    assert.equal(code, 2, `${wrong.join(" ")}\n${text}`);
  }
});

test("`request --source` sends a document, with or without a request in a file", async () => {
  const { repo, home } = emptyProject();
  engines.push(await serve(repo, home));
  const dir = folder("documents");
  write(dir, "picture.png", "\u0089PNG\r\n\u0000");
  write(dir, "large.md", "word\n\n".repeat(400_000));
  const refused = async (...args: string[]): Promise<string> => {
    const { code, out } = await maket(home, "request", repo, ...args);
    assert.equal(code, 1, out);
    return out.trim();
  };
  assert.match(await refused("--source", join(dir, "missing.md")), /missing\.md/);
  assert.equal(await refused("--source", join(dir, "picture.png")), "Maket can read only text, such as Markdown.");
  assert.match(await refused("--source", join(dir, "large.md")), /^The document has 2,400,000 characters\. Maket accepts at most 200,000\./);
  assert.match((await maket(home, "status", repo)).out, /No request yet/);
  for (const wrong of [[], ["a.md", "b.md"], ["--source"], ["--sources", "a.md"]]) assert.equal((await maket(home, "request", repo, ...wrong)).code, 2, wrong.join(" "));

  const sent = await maket(home, "request", repo, "--source", join(EXAMPLE, "requirements.md"));
  assert.equal(sent.code, 0, sent.out);
  assert.match(await statusWith(home, repo, "Action required"), /^Request: Build what the source document requirements\.md describes\.$/m);
});

test("`request` with a file and a source document keeps the text of the file, and the document ends in the main branch", async () => {
  const { repo, home } = emptyProject();
  engines.push(await serve(repo, home));
  const sent = await maket(home, "request", repo, "--source", join(EXAMPLE, "requirements.md"), join(EXAMPLE, "request.md"));
  assert.equal(sent.code, 0, sent.out);
  const waiting = await statusWith(home, repo, "Action required");
  assert.match(waiting, /^Request: Save short notes from the terminal and list them later\.$/m);
  await shell(home, commandsIn(waiting, "decide")[0]!);
  const id = /--request (\S+)/.exec(commandsIn(waiting, "decide")[0]!)![1]!;
  await statusWith(home, repo, "Complete (done)");
  assert.equal(git(repo, "show", `main:maket/sources/${id}/requirements.md`).trim(), readFileSync(join(EXAMPLE, "requirements.md"), "utf8").trim());
});

test("`serve` refuses a folder that is not a git repository with a branch main", async () => {
  const { code, out } = await maket(folder("home"), "serve", folder("plain"), "--simulated-agent", join(EXAMPLE, "script.ts"));
  assert.equal(code, 1);
  assert.match(out, /git repository/);
});

test("a second `serve` for the same project is refused, and the log of the first stays in order", async () => {
  const { repo, home } = emptyProject();
  const engine = await serve(repo, home);
  engines.push(engine);
  assert.equal((await maket(home, "request", repo, join(EXAMPLE, "request.md"))).code, 0);

  // Once with another port, and once with the port that is in use.
  for (const port of ["0", new URL(engine.url).port]) {
    const second = await maket(home, "serve", repo, "--port", port, "--simulated-agent", join(EXAMPLE, "script.ts"));
    assert.equal(second.code, 1, second.out);
    assert.match(second.out, /Maket already runs for this project/);
  }
  await until(() => maket(home, "status", repo), (s) => s.out.includes("Action required (2)"), "the decision");
  await engine.stop();

  const { log } = await projectData(repo, { MAKET_HOME: home });
  const numbers = readFileSync(log, "utf8").trim().split("\n").map((line) => (JSON.parse(line) as { seq: number }).seq);
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1));
  // The first engine has stopped, so the project can be served again.
  const again = await serve(repo, home);
  engines.push(again);
  assert.match((await maket(home, "status", repo)).out, /Action required \(2\)/);
});

test("`serve` on a port that another program uses says so, ends, and leaves the project free", async () => {
  const { repo, home } = emptyProject();
  const other = createServer().listen(0, "127.0.0.1");
  await once(other, "listening");
  try {
    const port = String((other.address() as AddressInfo).port);
    const refused = await maket(home, "serve", repo, "--port", port, "--simulated-agent", join(EXAMPLE, "script.ts"));
    assert.equal(refused.code, 1, refused.out);
    assert.match(refused.out, new RegExp(`The port ${port} is in use\\. Choose another one with --port`));
  } finally {
    other.close();
  }
  const engine = await serve(repo, home);
  engines.push(engine);
  assert.equal((await maket(home, "status", repo)).code, 0);
});

test("a command that needs the engine says how to start it, when it does not run", async () => {
  const { repo, home } = emptyProject();
  const never = await maket(home, "status", repo);
  assert.equal(never.code, 1);
  assert.match(never.out, /Maket does not run for this project\. Start it with:/);
  assert.deepEqual(commandsIn(never.out, "serve"), [`node ${MAIN} serve ${repo}`]);

  const engine = await serve(repo, home);
  await engine.stop();
  const later = await maket(home, "status", repo);
  assert.equal(later.code, 1);
  assert.deepEqual(commandsIn(later.out, "serve"), [`node ${MAIN} serve ${repo} --simulated-agent ${join(EXAMPLE, "script.ts")} --port 0`]);
});

test("the start command in a message has no script when the last start had none", async () => {
  const { repo, home } = emptyProject();
  useAgent(home, "finished");
  await (await serveAgent(repo, home)).stop();
  assert.deepEqual(commandsIn((await maket(home, "status", repo)).out, "serve"), [`node ${MAIN} serve ${repo} --port 0`]);

  // A start file of milestone 1b, with the port that was usual then, and one with the usual port of now.
  const { startFile } = await projectData(repo, { MAKET_HOME: home });
  for (const [last, options] of [[{ script: "/a/script.ts", port: 4317 }, " --simulated-agent /a/script.ts --port 4317"], [{ script: null, port: 4747 }, ""]] as const) {
    writeFileSync(startFile, JSON.stringify(last));
    assert.deepEqual(commandsIn((await maket(home, "status", repo)).out, "serve"), [`node ${MAIN} serve ${repo}${options}`]);
  }
});

test("every command in a message runs in a shell, also when the path of the project holds a space and a quote", async () => {
  const { repo, home } = emptyProject(`it's my "notes"`);
  const first = await serve(repo, home);
  engines.push(first);
  await first.stop();

  const [start] = commandsIn((await maket(home, "status", repo)).out, "serve");
  const engine = await serveWith(home, start!);
  engines.push(engine);

  const sent = await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  assert.equal(sent.code, 0, sent.out);
  const [status] = commandsIn(sent.out, "status");
  const decisions = async (proposal: number): Promise<string[]> => {
    const { out } = await until(() => shell(home, status!), (s) => s.out.includes(`Approval of proposal ${proposal}`), `proposal ${proposal}`);
    return commandsIn(out, "decide");
  };

  const [approve, inAFile, change, ...more] = await decisions(1);
  assert.deepEqual(more, []);
  assert.match(change!, /--request-changes 'Write here what should change\.'$/);
  const changed = await shell(home, change!);
  assert.equal(changed.code, 0, changed.out);
  assert.equal(commandsIn(changed.out, "status")[0], status);
  await decisions(2);
  // These belong to the first proposal, which no longer waits.
  for (const old of [approve!, inAFile!]) assert.equal((await shell(home, old)).code, 1);

  assert.equal((await shell(home, (await decisions(2))[1]!)).code, 0);
  const last = await shell(home, (await decisions(3))[0]!);
  assert.equal(last.code, 0, last.out);

  // The first proposal of the next request has the same number. The old command must not approve it.
  await statusWith(home, repo, "  Complete. ");
  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  await statusWith(home, repo, "Action required");
  const old = await shell(home, approve!);
  assert.equal(old.code, 1, old.out);
  assert.match(old.out, /This decision is for another request/);
  await statusWith(home, repo, "Action required");
});

test("`status` shows what the Build Dashboard shows, before a request, while a proposal waits and at the end", async () => {
  const { repo, home } = emptyProject();
  const engine = await serve(repo, home);
  engines.push(engine);
  assert.match(engine.printed(), /Open the Build Dashboard: http:/);

  const before = await maket(home, "status", repo);
  assert.equal(before.code, 0, before.out);
  assert.match(before.out, /Simulated agent\. A script returns prepared results/);
  assert.match(before.out, /No request yet\. Write your request in a file\. Then run:/);
  assert.deepEqual(commandsIn(before.out, "request"), [`node ${MAIN} request ${repo} request.md`]);
  assert.doesNotMatch(before.out, /Action required|Temporary solutions|Failed tasks/);

  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  const again = await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  assert.equal(again.code, 1);
  assert.match(again.out, /Another request is active/);

  const waiting = await statusWith(home, repo, "Action required (2)");
  assert.match(waiting, /Question about proposal 1: Where should notes be stored\?/);
  assert.match(waiting, /In memory \(recommended\): Notes are lost when the service stops\. This is a temporary solution\./);
  assert.match(waiting, /In a file: Notes are kept when the service stops\./);
  assert.match(waiting, /2 new parts, 1 new contract, 2 new decisions/);
  assert.match(waiting, /Notes service: New, 2 features/);
  assert.match(waiting, /Uses: Notes API of Notes service/);
  // The diagram is part of the approval, and stands there only once.
  assert.equal(waiting.match(/Notes service: New/g)?.length, 1);

  const [approve] = commandsIn(waiting, "decide");
  const wrong = await shell(home, approve!.replace("--proposal 1", "--proposal 7"));
  assert.equal(wrong.code, 1);
  assert.match(wrong.out, /proposal 1/i);
  assert.equal((await shell(home, approve!)).code, 0);

  const trace = await until(() => maket(home, "trace", repo, "service-notes"), (t) => t.out.includes("The agent builds the task"), "the build of the service");
  assert.match(trace.out, /^Attempt 1: prepare a clean folder\n {2}The folder is ready\n {4}The agent builds the task/);
  assert.match((await maket(home, "trace", repo, "no-such-task")).out, /Nothing has happened to the task no-such-task/);

  const end = await statusWith(home, repo, "Complete. All tasks");
  assert.match(end, /3 of 3 tasks complete/);
  assert.match(end, /Where should notes be stored\? In memory/);
  assert.match(end, /Notes service: Temporary solution/);
  assert.match(end, /Temporary solutions \(1\)/);
  assert.match(end, /Notes are stored in memory/);
  assert.equal(commandsIn(end, "request").length, 1);
  assert.deepEqual(commandsIn(end, "decide"), []);
  assert.equal((await maket(home, "retry", repo)).code, 1);

  await engine.stop();
  assert.equal(engine.child.exitCode, 0);
  assert.equal((await maket(home, "status", repo)).code, 1);
});

test("`retry --complete-without-guide` completes a request whose guide does not work, and is refused when no guide waits", async () => {
  const { repo, home } = emptyProject();
  const script = join(folder("scripts"), "script.ts");
  // The second step of the guide has no command, in each of the three attempts.
  writeFileSync(script, `import { script as all } from ${JSON.stringify(join(EXAMPLE, "script.ts"))};
const wrong = (result) => ({ ...result, test: [{ text: "List all notes." }] });
export const script = all.flatMap((s) => (s.role === "guide" ? [1, 2, 3].map((attempt) => ({ ...s, attempt, result: wrong(s.result) })) : [s]));
`);
  engines.push(await serve(repo, home, "--simulated-agent", script));
  const early = await maket(home, "retry", repo, "--complete-without-guide");
  assert.deepEqual([early.code, early.out.trim()], [1, "Nothing waits for this answer."]);
  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  await shell(home, commandsIn(await statusWith(home, repo, "Action required"), "decide")[0]!);

  const out = await statusWith(home, repo, "The guide does not work");
  assert.match(out, /Maket waits, because the guide does not work\.[^]*Action is required\. All tasks are built and tested\./);
  assert.match(out, /Step 2 of the last guide: List all notes\./);
  const [again, without] = commandsIn(out, "retry");
  assert.match(again!, / --item guide$/);
  assert.match(without!, / --complete-without-guide$/);
  assert.equal((await maket(home, "retry", repo, "--complete-without-guide", "--item", "guide")).code, 2);
  const sent = await shell(home, without!);
  assert.equal(sent.code, 0, sent.out);
  assert.match(sent.out, /^Maket completes the request without a checked guide\./);
  assert.match(await statusWith(home, repo, "  Complete. "), /Guide: Operate Notes \(not checked\)/);
  assert.match(git(repo, "show", "main:maket/description/guide/guide.md"), /This guide was not checked\. Step 2 failed:/);
});

test("the old names `change` and `--fake` still work", async () => {
  const { repo, home } = emptyProject();
  engines.push(await serve(repo, home, "--fake"));
  const sent = await maket(home, "change", repo, join(EXAMPLE, "request.md"));
  assert.equal(sent.code, 0, sent.out);
});

test("when main has commits that the request lacks, the printed git commands solve it, and `retry` completes the request", async () => {
  const { repo, home } = emptyProject("my notes");
  engines.push(await serve(repo, home));
  await maket(home, "request", repo, join(EXAMPLE, "request.md"));
  const [approve] = commandsIn(await statusWith(home, repo, "Action required (2)"), "decide");
  assert.equal((await shell(home, approve!)).code, 0);
  // The branch of the request starts at main when the proposal is saved. A commit after that moment is missing in it.
  await statusWith(home, repo, "tasks complete");
  write(repo, "NOTICE.txt", "A file of the owner\n");
  git(repo, "add", "NOTICE.txt");
  git(repo, "commit", "--quiet", "-m", "Add a notice");

  const refused = await statusWith(home, repo, "The main branch could not be updated.");
  assert.match(refused, /Action required \(1\)/);
  const commands = refused.split("\n").map((line) => line.trim()).filter((line) => line.startsWith("git "));
  assert.equal(commands.length, 3, refused);
  for (const command of commands) assert.equal((await shell(home, command)).code, 0, command);
  const [retry] = commandsIn(refused, "retry");
  assert.equal((await shell(home, retry!)).code, 0);
  await statusWith(home, repo, "Complete. All tasks");
  assert.equal(git(repo, "show", "main:NOTICE.txt"), "A file of the owner");
});

// Where the data is

test("the data is in MAKET_HOME, and otherwise in the usual folder of the system", () => {
  assert.equal(dataHome({ MAKET_HOME: "/data/maket" }, "darwin", "/Users/ana"), "/data/maket");
  assert.equal(dataHome({}, "darwin", "/Users/ana"), "/Users/ana/Library/Application Support/Maket");
  assert.equal(dataHome({}, "linux", "/home/ana"), "/home/ana/.local/share/maket");
  assert.equal(dataHome({ XDG_DATA_HOME: "/home/ana/data" }, "linux", "/home/ana"), "/home/ana/data/maket");
});

test("each project has its own folder, named after the project and a short hash of its path", async () => {
  const [one, two] = [folder("notes"), folder("notes")];
  const home = folder("home");
  const [a, b] = [await projectData(one, { MAKET_HOME: home }), await projectData(two, { MAKET_HOME: home })];
  assert.match(a.dir.slice(home.length + 1), /^notes-\w+-[0-9a-f]{8}$/);
  assert.notEqual(a.dir, b.dir);
  assert.deepEqual(await projectData(join(one, "."), { MAKET_HOME: home }), a);
});

test("the token is made once, and only the owner can read its file", async () => {
  const { tokenFile } = await projectData(folder("notes"), { MAKET_HOME: folder("home") });
  assert.ok(!existsSync(tokenFile));
  const token = await ensureToken(tokenFile);
  assert.ok(token.length >= 32);
  assert.equal(await ensureToken(tokenFile), token);
  assert.equal(readFileSync(tokenFile, "utf8").trim(), token);
  assert.equal(statSync(tokenFile).mode & 0o777, 0o600);
});
