import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { test } from "node:test";
import { resultSchemas } from "@maket/contracts";
import type { SessionRequest, Toolchain } from "@maket/contracts";
import { argumentsFor, environmentFor, PACKAGES } from "./arguments.ts";
import type { ClaudeCodeSettings } from "./arguments.ts";

const id = "0b8f6c1e-3a52-4c0e-9d5b-6a1f2e7c4d10";
const request: SessionRequest = {
  id: "build:a:1", role: "build", task: "a", attempt: 1, cwd: "/tmp/project", prompt: "Build the part that adds notes",
  resultSchema: resultSchemas.build, canWrite: true, timeLimitMs: 1000,
};
const plain: ClaudeCodeSettings = { program: null, sandbox: true, tools: [], hosts: [], models: {}, apiKey: false, traceUrl: null };
const after = (args: string[], name: string): string | undefined => args[args.indexOf(name) + 1];
const sandboxOf = (s: ClaudeCodeSettings, toolchains?: Toolchain[]) =>
  JSON.parse(after(argumentsFor({ ...request, ...(toolchains === undefined ? {} : { toolchains }) }, s, { id, isNew: true }), "--settings")!).sandbox;

test("only a building session can write, and nobody skips the permission checks", () => {
  const [read, write] = [false, true].map((canWrite) => argumentsFor({ ...request, canWrite }, { ...plain, tools: ["WebFetch"] }, { id, isNew: true }));
  assert.equal(after(read!, "--tools"), "Read,Grep,Glob");
  assert.equal(after(write!, "--tools"), "Read,Grep,Glob,Edit,Write,Bash,WebFetch");
  assert.ok(!read!.includes("--allowedTools"));
  const at = write!.indexOf("--allowedTools");
  assert.deepEqual(write!.slice(at + 1, at + 6), ["Edit(./**)", "Write(./**)", "Bash", "WebFetch", write![at + 5]]);
  assert.match(write![at + 5]!, /^--/);
  for (const args of [read!, write!]) {
    assert.equal(after(args, "--permission-mode"), "dontAsk");
    assert.equal(after(args, "--permission-prompts"), "none");
    assert.ok(!args.some((a) => /bypass|dangerously|^--bare$/.test(a)));
    assert.ok(!args.some((a) => a.includes(request.prompt)));
  }
});

test("a session that may not read gets no tools at all", () => {
  const args = argumentsFor({ ...request, canWrite: false, canRead: false }, { ...plain, tools: ["WebFetch"] }, { id, isNew: true });
  assert.equal(after(args, "--tools"), "");
  assert.ok(!args.includes("--allowedTools"));
});

test("a new session gets its id, and an old one is continued", () => {
  const [isNew, isOld] = [true, false].map((n) => argumentsFor(request, plain, { id, isNew: n }));
  assert.deepEqual([after(isNew!, "--session-id"), isNew!.includes("--resume")], [id, false]);
  assert.deepEqual([after(isOld!, "--resume"), isOld!.includes("--session-id")], [id, false]);
});

test("the schema of the result is passed on without the name of its standard, which Claude Code refuses", () => {
  const { $schema, ...rest } = request.resultSchema as Record<string, unknown>;
  assert.ok(typeof $schema === "string");
  for (const isNew of [true, false]) assert.deepEqual(JSON.parse(after(argumentsFor(request, plain, { id, isNew }), "--json-schema")!), rest);
});

test("the model and the budget are named only when they are known", () => {
  const args = argumentsFor(request, plain, { id, isNew: true });
  assert.ok(!args.includes("--model") && !args.includes("--max-budget-usd"));
  const more = argumentsFor({ ...request, budgetUsd: 1.5 }, { ...plain, models: { build: "haiku", review: "opus" } }, { id, isNew: true });
  assert.deepEqual([after(more, "--model"), after(more, "--max-budget-usd")], ["haiku", "1.5"]);
});

test("the sandbox allows the registries and the hosts of the settings", () => {
  const sandbox = sandboxOf({ ...plain, hosts: ["example.org"] });
  assert.equal(sandbox.enabled && sandbox.failIfUnavailable && !sandbox.allowUnsandboxedCommands, true);
  assert.ok(["registry.npmjs.org", "example.org"].every((h) => sandbox.network.allowedDomains.includes(h)));
  assert.ok(["~/.ssh", "~/.aws", "~/.gnupg", "~/.config/gh", "~/Library/Keychains"].every((f) => sandbox.filesystem.denyRead.includes(f)));
});

test("package managers keep their files in a folder of Maket that the sandbox allows, and not in those of the account", () => {
  const { allowWrite } = sandboxOf(plain).filesystem;
  assert.equal(allowWrite.length, 2);
  assert.ok(allowWrite.includes(PACKAGES));
  assert.match(allowWrite[1], /\/pnpm-store-operation-locks-\d+$/);
  const env = environmentFor({ PATH: "/bin" }, plain, {});
  for (const name of ["npm_config_cache", "pnpm_config_store_dir"]) assert.ok(env[name]?.startsWith(`${PACKAGES}/`), name);
});

test("without a toolchain the sandbox is the one of milestone 3b", () => {
  const user = process.getuid?.() ?? 0;
  const expected = {
    enabled: true, failIfUnavailable: true, allowUnsandboxedCommands: false,
    filesystem: { denyRead: ["~/.ssh", "~/.aws", "~/.gnupg", "~/.config/gh", "~/Library/Keychains"], allowWrite: [PACKAGES, `${realpathSync("/tmp")}/pnpm-store-operation-locks-${user}`] },
    network: { allowedDomains: ["registry.npmjs.org", "pypi.org", "files.pythonhosted.org", "index.crates.io", "static.crates.io"], allowLocalBinding: true },
  };
  assert.deepEqual(sandboxOf(plain), expected);
  assert.deepEqual(sandboxOf(plain, []), expected);
});

const onlyOnMac = process.platform === "darwin" ? {} : { skip: "Swift and the simulator get more only on macOS" };
const temporary = (): string => realpathSync(execFileSync("getconf", ["DARWIN_USER_TEMP_DIR"], { encoding: "utf8" }).trim());

test("swift may write to the temporary folder of the account, and runs nothing outside", onlyOnMac, () => {
  const now = sandboxOf(plain);
  assert.deepEqual(sandboxOf(plain, ["swift"]), { ...now, filesystem: { ...now.filesystem, allowWrite: [...now.filesystem.allowWrite, temporary()] } });
});

test("the simulator also has the two excluded commands", onlyOnMac, () => {
  const expected = { ...sandboxOf(plain, ["swift"]), excludedCommands: ["xcodebuild *", "xcrun simctl *"] };
  assert.deepEqual(sandboxOf(plain, ["simulator"]), expected);
  assert.deepEqual(sandboxOf(plain, ["swift", "simulator"]), expected);
});

test("a toolchain changes nothing when the sandbox is off", () => {
  assert.deepEqual(sandboxOf({ ...plain, sandbox: false }, ["swift", "simulator"]), { enabled: false });
});

test("a setting turns the sandbox off", () => {
  assert.deepEqual(sandboxOf({ ...plain, sandbox: false }), { enabled: false });
});

test("an API key is passed on only when the settings ask for it", () => {
  const env = { PATH: "/bin", ANTHROPIC_API_KEY: "k", CLAUDECODE: "1", GITHUB_TOKEN: "t" };
  assert.deepEqual(["ANTHROPIC_API_KEY", "CLAUDECODE", "GITHUB_TOKEN"].map((n) => n in environmentFor(env, plain, {})), [false, false, false]);
  assert.equal(environmentFor(env, { ...plain, apiKey: true }, {})["ANTHROPIC_API_KEY"], "k");
});

test("the environment holds the sign-in, the proxy and the rules for packages, and the parent trace when there is one", () => {
  const env = environmentFor({ PATH: "/bin", HOME: "/h", CLAUDE_CONFIG_DIR: "/c", HTTPS_PROXY: "http://p", LANG: undefined }, plain, { traceParent: "00-1-2-01" });
  assert.deepEqual([env["PATH"], env["HOME"], env["CLAUDE_CONFIG_DIR"], env["HTTPS_PROXY"], "LANG" in env], ["/bin", "/h", "/c", "http://p", false]);
  assert.deepEqual([env["pnpm_config_ignore_scripts"], env["pnpm_config_registry"]], ["true", "https://registry.npmjs.org/"]);
  assert.deepEqual([env["npm_config_ignore_scripts"], env["npm_config_registry"], env["DISABLE_AUTOUPDATER"], env["CLAUDE_CODE_MAX_RETRIES"]], ["true", "https://registry.npmjs.org/", "1", "4"]);
  assert.equal(env["TRACEPARENT"], "00-1-2-01");
  assert.ok(!("TRACEPARENT" in environmentFor({}, plain, {})));
});

test("Claude Code sends its own traces only when the settings name an address for them", () => {
  const names = ["CLAUDE_CODE_ENABLE_TELEMETRY", "CLAUDE_CODE_ENHANCED_TELEMETRY_BETA", "OTEL_TRACES_EXPORTER", "OTEL_EXPORTER_OTLP_PROTOCOL", "OTEL_EXPORTER_OTLP_ENDPOINT"];
  const env = environmentFor({}, { ...plain, traceUrl: "http://127.0.0.1:4318" }, {});
  assert.deepEqual(names.map((n) => env[n]), ["1", "1", "otlp", "http/json", "http://127.0.0.1:4318"]);
  const without = environmentFor(Object.fromEntries(names.map((n) => [n, "x"])), plain, {});
  assert.deepEqual(names.filter((n) => n in without), []);
});
