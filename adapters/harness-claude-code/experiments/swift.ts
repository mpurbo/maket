// An experiment of milestone 4. Started by hand: node swift.ts <case> [more cases]. It starts the real Claude Code and costs money.
// It shows how an agent runs Swift tests and tests in the iOS simulator, with each setting of the sandbox.
// The results stand in docs/experiments/swift.md.
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import type { Toolchain } from "@maket/contracts";
import { argumentsFor, environmentFor } from "../src/arguments.ts";
import type { ClaudeCodeSettings } from "../src/arguments.ts";

/** For all experiments of milestone 4 together. */
const MOST_USD = 30;
const BUDGET_USD = 0.5;
const DEVICE = "maket-experiment";

const home = join(realpathSync(tmpdir()), "maket-experiments");
mkdirSync(home, { recursive: true });
const sumFile = join(home, "spent-milestone-4.json");
const spent = (): number => (existsSync(sumFile) ? (JSON.parse(readFileSync(sumFile, "utf8")) as number) : 0);

const FILES: Record<string, string> = {
  ".gitignore": ".build\n.derived\n*.xcresult\n*.xml\n",
  "Package.swift": `// swift-tools-version: 6.0
import PackageDescription
let package = Package(
  name: "Notes",
  platforms: [.iOS(.v17), .macOS(.v14)],
  products: [.library(name: "Notes", targets: ["Greeting", "Store"])],
  targets: [
    .target(name: "Store"),
    .target(name: "Greeting", dependencies: ["Store"]),
    .testTarget(name: "GreetingTests", dependencies: ["Greeting"]),
  ]
)
`,
  "Sources/Store/Store.swift": `public struct Store: Sendable {
  public init() {}
  public func name() -> String { "harbour" }
}
`,
  "Sources/Greeting/Greeting.swift": `import Store
public func greet() -> String { "Hello, \\(Store().name())" }
`,
  "Tests/GreetingTests/GreetingTests.swift": `import Testing
#if canImport(UIKit)
import UIKit
#endif
@testable import Greeting

@Test func \`[notes.greet/1] greets with the name\`() { #expect(greet() == "Hello, harbour") }

@Test func \`[notes.greet/2] knows the platform\`() {
  #if canImport(UIKit)
  #expect(UIImage(systemName: "star") != nil)
  #else
  #expect(Bool(true))
  #endif
}
`,
};

const git = (dir: string, ...args: string[]): void => { execFileSync("git", ["-c", "user.name=probe", "-c", "user.email=", ...args], { cwd: dir }); };

/** A worktree of a small Swift project, as a task of Maket has one. The package is in `folder`, or at the top. */
const project = (name: string, folder = "."): string => {
  const dir = mkdtempSync(join(home, `swift-${name}-`));
  const repo = join(dir, "repo");
  for (const [path, text] of Object.entries(FILES)) {
    const file = join(repo, path === ".gitignore" ? "." : folder, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  git(repo, "init", "-q", "-b", "main");
  git(repo, "add", "-A");
  git(repo, "commit", "-qm", "start");
  git(repo, "worktree", "add", "-q", "-b", "task", join(dir, "work"));
  return join(dir, "work");
};

/** The id of the device that these experiments use. The devices of the person stay as they are. */
const device = (): string => {
  const list = JSON.parse(execFileSync("xcrun", ["simctl", "list", "devices", "available", "-j"], { encoding: "utf8" })) as { devices: Record<string, { name: string; udid: string }[]> };
  const found = Object.values(list.devices).flat().find((d) => d.name === DEVICE);
  return found?.udid ?? execFileSync("xcrun", ["simctl", "create", DEVICE, "com.apple.CoreSimulator.SimDeviceType.iPhone-17e"], { encoding: "utf8" }).trim();
};

const id = device();
const SWIFT = "swift test --xunit-output r.xml";
const SWIFT_OPEN = "swift test --disable-sandbox --xunit-output r.xml";
/** The build system that Swift used before 6.4. */
const SWIFT_NATIVE = `${SWIFT_OPEN} --build-system native`;
const SIMULATOR = `xcodebuild test -scheme Notes -destination id=${id} -derivedDataPath .derived -resultBundlePath a.xcresult`;
/** Xcode starts a sandbox of its own for Package.swift, and macOS does not allow one inside another. */
const SIMULATOR_OPEN = `${SIMULATOR.replace("a.xcresult", "b.xcresult")} -IDEPackageSupportDisableManifestSandbox=1 -IDEPackageSupportDisablePluginExecutionSandbox=1`;

type Sandbox = { enabled: boolean; excludedCommands?: string[]; filesystem?: Record<string, string[]>; network?: Record<string, unknown> };
const FOLDERS = ["~/Library/Developer", "~/Library/Caches/org.swift.swiftpm", "~/Library/org.swift.swiftpm", "~/Library/Caches/com.apple.dt.Xcode"];
const withLookup = (names: string[]) => (s: Sandbox): Sandbox => ({
  ...s, network: { ...s.network, allowMachLookup: names }, filesystem: { ...s.filesystem, allowWrite: [...(s.filesystem?.["allowWrite"] ?? []), ...FOLDERS] },
});

/** The folders that macOS gives each account. TMPDIR does not change them. The libraries of Apple write a file there first, and then move it to its place. */
const own = (name: string): string => realpathSync(execFileSync("getconf", [name], { encoding: "utf8" }).trim());
const SAVING = [join(own("DARWIN_USER_TEMP_DIR"), "TemporaryItems")];
/** The new build system of Swift makes its temporary folders here, with these names. */
const BUILDING = [join(own("DARWIN_USER_TEMP_DIR"), "swbuild.tmp.**")];
const CACHE = own("DARWIN_USER_CACHE_DIR");
const withFolders = (folders: string[], change = (s: Sandbox): Sandbox => s) => (s: Sandbox): Sandbox => {
  const changed = change(s);
  return { ...changed, filesystem: { ...changed.filesystem, allowWrite: [...(changed.filesystem?.["allowWrite"] ?? []), ...folders] } };
};

const withSocket = (path: string, change: (s: Sandbox) => Sandbox) => (s: Sandbox): Sandbox => {
  const changed = change(s);
  return { ...changed, network: { ...changed.network, allowUnixSockets: [path] } };
};

/** What each case changes in the settings that Maket uses today, and the commands that the agent runs. */
const CASES: Record<string, { isOn: boolean; change: (s: Sandbox) => Sandbox; commands: string[]; folder?: string; toolchains?: Toolchain[] }> = {
  now: { isOn: true, change: (s) => s, commands: [SWIFT, SWIFT_OPEN, SWIFT_NATIVE, SIMULATOR] },
  lookup: { isOn: true, change: withLookup(["com.apple.CoreSimulator.*"]), commands: [SWIFT_OPEN, SWIFT_NATIVE, SIMULATOR] },
  "lookup-all": { isOn: true, change: withLookup(["*"]), commands: [SWIFT_OPEN, SWIFT_NATIVE, SIMULATOR] },
  saving: { isOn: true, change: withFolders(SAVING), commands: [SWIFT_OPEN, SWIFT_NATIVE, SIMULATOR] },
  "saving-lookup": { isOn: true, change: withFolders(SAVING, withLookup(["com.apple.CoreSimulator.*"])), commands: [SWIFT_OPEN, SIMULATOR] },
  "saving-cache-lookup": { isOn: true, change: withFolders([...SAVING, CACHE], withLookup(["com.apple.CoreSimulator.*"])), commands: [SWIFT_OPEN, SIMULATOR] },
  "saving-cache-lookup-all": { isOn: true, change: withFolders([...SAVING, CACHE], withLookup(["*"])), commands: [SWIFT_OPEN, SIMULATOR] },
  building: { isOn: true, change: withFolders([...SAVING, ...BUILDING]), commands: [SWIFT_OPEN] },
  "all-temporary": { isOn: true, change: withFolders([own("DARWIN_USER_TEMP_DIR"), CACHE], withLookup(["com.apple.CoreSimulator.*"])), commands: [SWIFT_OPEN, SIMULATOR, SIMULATOR_OPEN] },
  "all-temporary-lookup-all": { isOn: true, change: withFolders([own("DARWIN_USER_TEMP_DIR"), CACHE], withLookup(["*"])), commands: [SIMULATOR_OPEN] },
  // The test runner in the simulator talks to xcodebuild through a socket in a folder whose name changes at each start.
  socket: { isOn: true, change: withSocket("/private/var/tmp/com.apple.launchd.*", withFolders([own("DARWIN_USER_TEMP_DIR"), CACHE], withLookup(["com.apple.CoreSimulator.*"]))), commands: [SWIFT_OPEN, SIMULATOR_OPEN] },
  "socket-folder": { isOn: true, change: withSocket("/private/var/tmp", withFolders([own("DARWIN_USER_TEMP_DIR"), CACHE], withLookup(["com.apple.CoreSimulator.*"]))), commands: [SWIFT_OPEN, SIMULATOR_OPEN] },
  /** The proposal: Swift tests in the sandbox, and only the simulator outside. */
  chosen: { isOn: true, change: (s) => ({ ...withFolders([own("DARWIN_USER_TEMP_DIR")])(s), excludedCommands: ["xcodebuild *", "xcrun simctl *"] }), commands: [SWIFT_OPEN, SIMULATOR] },
  excluded: { isOn: true, change: (s) => ({ ...s, excludedCommands: ["xcodebuild *", "xcrun simctl *"] }), commands: [SWIFT_OPEN, SWIFT_NATIVE, SIMULATOR] },
  /** What Maket sets since milestone 4a, with the package in a folder. The agent changes the folder in a call of its own. */
  folder: { isOn: true, change: (s) => s, commands: ["cd ios", SIMULATOR], folder: "ios", toolchains: ["simulator"] },
  off: { isOn: false, change: (s) => s, commands: [SWIFT, SIMULATOR] },
};

type Line = { type: string; total_cost_usd?: number; is_error?: boolean; message?: { content?: { type: string; id?: string; tool_use_id?: string; input?: { command?: string }; content?: unknown; is_error?: boolean }[] } };

const run = async (name: string): Promise<void> => {
  const one = CASES[name];
  if (one === undefined) throw new Error(`The cases are: ${Object.keys(CASES).join(", ")}.`);
  if (spent() > MOST_USD) throw new Error(`The experiments have used ${spent().toFixed(2)} dollars. No more starts.`);
  const cwd = project(name, one.folder);
  const settings: ClaudeCodeSettings = { program: null, sandbox: one.isOn, tools: [], hosts: [], models: { build: "haiku" }, apiKey: false, traceUrl: null };
  const schema = { type: "object", properties: { done: { type: "boolean" } }, required: ["done"], additionalProperties: false };
  const args = argumentsFor({ role: "build", canWrite: true, cwd, prompt: "", resultSchema: schema, budgetUsd: BUDGET_USD, ...(one.toolchains === undefined ? {} : { toolchains: one.toolchains }) } as unknown as Parameters<typeof argumentsFor>[0], settings, { id: randomUUID(), isNew: true });
  const at = args.indexOf("--settings") + 1;
  const { sandbox } = JSON.parse(args[at]!) as { sandbox: Sandbox };
  args[at] = JSON.stringify({ sandbox: one.change(sandbox) });
  // Only these commands are allowed, so that an agent without a sandbox can't do anything else.
  args.splice(args.indexOf("--allowedTools") + 1, 3, ...one.commands.map((c) => `Bash(${c})`));
  const tools = args.indexOf("--tools") + 1;
  args[tools] = "Bash";

  const prompt = `Run these commands with the tool Bash, one call for each command, in this order, with a timeout of 300000 ms. Write each command exactly as it stands here, without a redirection. Run each one once, also when the one before failed. Do nothing else. Then return done.\n\n${one.commands.map((c, i) => `${i + 1}. ${c}`).join("\n")}`;
  console.log(`\n=== ${name}\nfolder: ${cwd}\nsandbox: ${args[at]}`);
  const began = Date.now();
  const starts = new Map<string, { command: string; at: number }>();
  let cost: number | null = null;
  await new Promise<void>((resolve) => {
    const child = spawn("claude", args, { cwd, env: environmentFor(process.env, settings, {}), stdio: ["pipe", "pipe", "inherit"] });
    child.stdin.end(prompt);
    const raw: string[] = [];
    createInterface({ input: child.stdout }).on("line", (text) => {
      raw.push(text);
      const line = JSON.parse(text) as Line;
      if (line.type === "result") cost = line.total_cost_usd ?? null;
      for (const c of line.message?.content ?? []) {
        if (c.type === "tool_use" && c.input?.command !== undefined) starts.set(c.id!, { command: c.input.command, at: Date.now() });
        const start = c.type === "tool_result" ? starts.get(c.tool_use_id!) : undefined;
        if (start !== undefined) {
          const out = typeof c.content === "string" ? c.content : JSON.stringify(c.content);
          console.log(`\n$ ${start.command}\n${c.is_error === true ? "FAILED" : "ok"} after ${((Date.now() - start.at) / 1000).toFixed(1)} seconds\n${out.length > 2400 ? `${out.slice(0, 900)}\n[...]\n${out.slice(-1500)}` : out}`);
        }
      }
    });
    child.on("close", (exit) => {
      writeFileSync(sumFile, JSON.stringify(spent() + (cost ?? BUDGET_USD)));
      writeFileSync(join(cwd, "..", "session.jsonl"), raw.join("\n"));
      console.log(`\nexit ${exit}, ${((Date.now() - began) / 1000).toFixed(0)} seconds, cost ${cost ?? "not known"}, sum ${spent().toFixed(4)}`);
      resolve();
    });
  });
};

for (const name of process.argv.slice(2)) await run(name);
