import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import type { Readiness } from "@maket/contracts";
import type { ClaudeCodeSettings } from "./arguments.ts";
import { answers, readiness } from "./ready.ts";

const root = mkdtempSync(join(tmpdir(), "maket-ready-"));
after(() => rmSync(root, { recursive: true, force: true }));

const EMAIL = "someone@example.com";
const plain: ClaudeCodeSettings = { program: process.execPath, sandbox: true, tools: [], hosts: [], models: {}, apiKey: false, traceUrl: null };

/** What check() says about a small program that has this version and this answer to `auth status`. */
const ask = (o: { version?: string; status?: object; code?: number; settings?: Partial<ClaudeCodeSettings>; env?: Record<string, string>; reach?: () => Promise<boolean> } = {}): Promise<Readiness> => {
  const script = join(mkdtempSync(join(root, "p-")), "program.js");
  const status = { loggedIn: true, authMethod: "claude.ai", email: EMAIL, loginExpiresAt: "2027-01-08T00:56:10.842Z", ...o.status };
  writeFileSync(script, `
    if (process.argv[2] === "--version") console.log(${JSON.stringify(o.version ?? "2.1.302 (Claude Code)")});
    else { console.log(${JSON.stringify(JSON.stringify(status, null, 2))}); console.error(${JSON.stringify(EMAIL)}); process.exitCode = ${o.code ?? 0}; }
  `);
  return readiness({ settings: { ...plain, ...o.settings }, env: { PATH: process.env["PATH"], ...o.env }, reach: o.reach ?? (async () => true), programArgs: [script] });
};
const reasonOf = async (answer: Promise<Readiness>): Promise<string> => {
  const r = await answer;
  assert.ok(!r.ready);
  assert.ok(!JSON.stringify(r).includes(EMAIL));
  assert.equal(r.until, null);
  assert.equal(r.cause, r.reason.includes("can't be reached") ? "network" : "harness");
  return r.reason;
};

test("a program that is installed, new enough, signed in and has a network is ready until its sign-in ends", async () => {
  assert.deepEqual(await ask(), { ready: true, signInEndsAt: "2027-01-08T00:56:10.842Z", isPlan: true });
  assert.deepEqual(await ask({ status: { loginExpiresAt: null } }), { ready: true, isPlan: true });
  // What another way to sign in costs is not known.
  assert.deepEqual(await ask({ status: { loginExpiresAt: null, authMethod: "console" } }), { ready: true });
});

test("a missing program is named", async () => {
  const wrong = 'Claude Code is not installed, or the setting "program" is wrong.';
  assert.equal(await reasonOf(ask({ settings: { program: "/nowhere/claude" } })), wrong);
  assert.equal(await reasonOf(ask({ version: "Something else" })), wrong);
});

test("a program that is too old is named with both versions", async () => {
  for (const version of ["2.1.301", "2.0.999", "1.9.400"]) assert.match(await reasonOf(ask({ version: `${version} (Claude Code)` })), new RegExp(`${version.replaceAll(".", "\\.")}.*2\\.1\\.302`));
  for (const version of ["2.1.1000", "2.2.0", "3.0.0"]) assert.ok((await ask({ version })).ready, version);
});

test("nobody is signed in", async () => {
  assert.equal(await reasonOf(ask({ status: { loggedIn: false }, code: 1 })), "Claude Code is not signed in. Start claude in this account and sign in.");
});

test("an API key that the settings ask for must be there, and then nobody has to sign in", async () => {
  assert.equal(await reasonOf(ask({ settings: { apiKey: true } })), "The settings ask for an API key, but ANTHROPIC_API_KEY is not set.");
  assert.deepEqual(await ask({ settings: { apiKey: true }, env: { ANTHROPIC_API_KEY: "k" }, status: { loggedIn: false }, code: 1 }), { ready: true });
});

test("a service that does not answer, or not within 5 seconds, can't be reached", { timeout: 15_000 }, async () => {
  const wanted = "The service of Claude Code can't be reached.";
  assert.equal(await reasonOf(ask({ reach: async () => false })), wanted);
  assert.equal(await reasonOf(ask({ reach: async () => { throw new Error("no network"); } })), wanted);
  const began = Date.now();
  // The limit of 5 seconds does not keep the process alive. In Maket, the program that asks the service does.
  const alive = setInterval(() => {}, 1000);
  try {
    assert.equal(await reasonOf(ask({ reach: () => new Promise(() => {}) })), wanted);
  } finally {
    clearInterval(alive);
  }
  assert.ok(Date.now() - began >= 4900);
});

test("any answer of the service counts, also an error, and also through a proxy", async () => {
  const seen: (string | undefined)[] = [];
  const server = createServer((request, response) => {
    seen.push(request.url);
    response.writeHead(404).end();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;
  const env = { PATH: process.env["PATH"] };
  try {
    assert.equal(await answers(`http://127.0.0.1:${port}/`, env), true);
    assert.equal(await answers("http://service.example/", { ...env, http_proxy: `http://127.0.0.1:${port}` }), true);
    assert.deepEqual(seen, ["/", "http://service.example/"]);
  } finally {
    server.close();
  }
  assert.equal(await answers(`http://127.0.0.1:${port}/`, env), false);
});
