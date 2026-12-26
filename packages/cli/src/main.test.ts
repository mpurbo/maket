import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { appendFileSync, existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:net";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { after, test } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { dataHome, ensureToken, projectData } from "./config.ts";
import { emptyProject, EXAMPLE, finishedProject, folder, MAIN, maket, root, serve, write } from "./project.ts";
import type { Engine } from "./project.ts";

const engines: Engine[] = [];
after(async () => {
  for (const engine of engines) await engine.stop();
});

/** Asks again until `isDone` accepts the answer. */
const until = async <T>(ask: () => Promise<T>, isDone: (value: T) => boolean, what: string): Promise<T> => {
  for (let i = 0; i < 600; i += 1) {
    const value = await ask();
    if (isDone(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Waited too long for: ${what}`);
};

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

test("`check` names the page whose header can't be read", async () => {
  const project = finishedProject();
  write(project, "maket/description/parts/cli/part.md", "---\ntitle: [Command line tool\n---\n");
  const { code, out } = await maket(root, "check", project);
  assert.equal(code, 1, out);
  assert.match(out, /parts\/cli\/part\.md: The YAML header can't be read/);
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
    process.exitCode = await main(["check", ${JSON.stringify(finishedProject())}], { out: console.log, err: console.error, env: process.env });
  `;
  const { stdout } = await promisify(execFile)(process.execPath, ["--input-type=module", "-e", program]);
  assert.match(stdout, /No problems/);
});

// Commands

test("an unknown command, or none, prints the list of commands and exits with 2", async () => {
  for (const args of [["fly"], [], ["check"], ["answer", "."]]) {
    const { code, out } = await maket(root, ...args);
    assert.equal(code, 2, args.join(" "));
    for (const command of ["maket serve", "maket change", "maket status", "maket answer", "maket trace", "maket check"]) assert.ok(out.includes(command), `${args.join(" ")}: ${command}`);
  }
});

test("`serve` without a script says that this version needs one", async () => {
  const { repo, home } = emptyProject();
  const { code, out } = await maket(home, "serve", repo);
  assert.equal(code, 2);
  assert.match(out, /--fake <script>/);
});

test("`serve` refuses a folder that is not a git repository with a branch main", async () => {
  const { code, out } = await maket(folder("home"), "serve", folder("plain"), "--fake", join(EXAMPLE, "script.ts"));
  assert.equal(code, 1);
  assert.match(out, /git repository/);
});

test("a second `serve` for the same project is refused, and the log of the first stays in order", async () => {
  const { repo, home } = emptyProject();
  const engine = await serve(repo, home);
  engines.push(engine);
  assert.equal((await maket(home, "change", repo, join(EXAMPLE, "request.md"))).code, 0);

  // Once with another port, and once with the port that is in use.
  for (const port of ["0", new URL(engine.url).port]) {
    const second = await maket(home, "serve", repo, "--port", port, "--fake", join(EXAMPLE, "script.ts"));
    assert.equal(second.code, 1, second.out);
    assert.match(second.out, /Maket already runs for this project/);
  }
  await until(() => maket(home, "status", repo), (s) => s.out.includes("approval:structure"), "the two items");
  await engine.stop();

  const { log } = await projectData(repo, { MAKET_HOME: home });
  const numbers = readFileSync(log, "utf8").trim().split("\n").map((line) => (JSON.parse(line) as { seq: number }).seq);
  assert.deepEqual(numbers, numbers.map((_, i) => i + 1));
  // The first engine has stopped, so the project can be served again.
  const again = await serve(repo, home);
  engines.push(again);
  assert.match((await maket(home, "status", repo)).out, /approval:structure/);
});

test("`serve` on a port that another program uses says so, ends, and leaves the project free", async () => {
  const { repo, home } = emptyProject();
  const other = createServer().listen(0, "127.0.0.1");
  await once(other, "listening");
  try {
    const port = String((other.address() as AddressInfo).port);
    const refused = await maket(home, "serve", repo, "--port", port, "--fake", join(EXAMPLE, "script.ts"));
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
  const { code, out } = await maket(home, "status", repo);
  assert.equal(code, 1);
  assert.match(out, /Maket does not run for this project\. Start it with: maket serve/);
});

test("`change`, `status`, `answer` and `trace` use the engine that `serve` started", async () => {
  const { repo, home } = emptyProject();
  const engine = await serve(repo, home);
  engines.push(engine);

  const before = await maket(home, "status", repo);
  assert.equal(before.code, 0, before.out);
  assert.match(before.out, /No change has been requested yet/);

  const sent = await maket(home, "change", repo, join(EXAMPLE, "request.md"));
  assert.equal(sent.code, 0, sent.out);
  const again = await maket(home, "change", repo, join(EXAMPLE, "request.md"));
  assert.equal(again.code, 1);
  assert.match(again.out, /Another request is active/);

  const waiting = await until(() => maket(home, "status", repo), (s) => s.out.includes("approval:structure"), "the two items");
  assert.match(waiting.out, /question:storage: Where should notes be stored\?/);
  assert.match(waiting.out, /In memory for now \(recommended\), In a file/);
  assert.match(waiting.out, /Notes service \(service\)/);
  assert.match(waiting.out, /Add a note: planned/);
  assert.match(waiting.out, /Command line tool uses Notes API, which Notes service provides/);
  assert.match(waiting.out, /New part: cli/);

  assert.equal((await maket(home, "answer", repo, "question:storage", "In memory for now")).code, 0);
  const twice = await maket(home, "answer", repo, "question:storage", "In a file");
  assert.equal(twice.code, 1);
  assert.match(twice.out, /already has an answer/);
  assert.equal((await maket(home, "answer", repo, "approval:structure", "approve")).code, 0);

  const trace = await until(() => maket(home, "trace", repo, "service-notes"), (t) => t.out.includes("The agent builds the task"), "the build of the service");
  assert.match(trace.out, /^Attempt 1: prepare a clean folder\n {2}The folder is ready\n {4}The agent builds the task/);
  assert.match((await maket(home, "trace", repo, "no-such-task")).out, /Nothing has happened to the task no-such-task/);

  await engine.stop();
  assert.equal(engine.child.exitCode, 0);
  assert.equal((await maket(home, "status", repo)).code, 1);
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
