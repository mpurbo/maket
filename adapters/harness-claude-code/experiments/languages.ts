// An experiment of milestone 4. Started by hand: node languages.ts <language>:<case> [more]. It starts the real Claude Code and costs money.
// It shows how an agent runs the tests of Go, Rust, Kotlin and Flutter in the sandbox. The programs are found through PATH.
// The results stand in docs/experiments/languages.md.
import { spawn, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { PACKAGES, argumentsFor, environmentFor } from "../src/arguments.ts";
import type { ClaudeCodeSettings } from "../src/arguments.ts";

/** For all experiments of milestone 4 together. */
const MOST_USD = 30;
const BUDGET_USD = 0.5;
const KOTLIN = "2.5.0";

const home = join(realpathSync(tmpdir()), "maket-experiments");
mkdirSync(home, { recursive: true });
const sumFile = join(home, "spent-milestone-4.json");
const spent = (): number => (existsSync(sumFile) ? (JSON.parse(readFileSync(sumFile, "utf8")) as number) : 0);

type Sandbox = { enabled: boolean; enableWeakerNetworkIsolation?: boolean; excludedCommands?: string[]; filesystem?: Record<string, string[]>; network?: Record<string, unknown> };
type Language = { files: Record<string, string>; env: Record<string, string>; hosts: string[]; commands: string[] };
const at = (name: string): string => join(PACKAGES, name);

const LANGUAGES: Record<string, Language> = {
  go: {
    files: {
      "go.mod": "module example.com/notes\n\ngo 1.27\n",
      "greeting/greeting.go": `package greeting\n\nimport "github.com/google/uuid"\n\nfunc Greet() int { return len(uuid.NewString()) }\n`,
      "greeting/greeting_test.go": `package greeting\n\nimport "testing"\n\nfunc TestGreeting(t *testing.T) {\n\tt.Run("[notes.greet/1] greets", func(t *testing.T) {\n\t\tif Greet() != 36 {\n\t\t\tt.Fatal(Greet())\n\t\t}\n\t})\n}\n`,
    },
    env: { GOPATH: at("go"), GOCACHE: at("go-build"), GOTELEMETRY: "off" },
    hosts: ["proxy.golang.org", "sum.golang.org"],
    commands: ["go get github.com/google/uuid", "go test -json ./..."],
  },
  rust: {
    files: {
      "Cargo.toml": `[package]\nname = "greeting"\nversion = "0.1.0"\nedition = "2024"\n`,
      "src/lib.rs": `pub fn greet() -> String { itoa::Buffer::new().format(36).to_string() }\n#[cfg(test)]\nmod tests {\n    #[test] fn notes_greet_1__greets() { assert_eq!(super::greet(), "36"); }\n}\n`,
      ".config/nextest.toml": `[profile.maket.junit]\npath = "report.xml"\n`,
    },
    env: { CARGO_HOME: at("cargo") },
    hosts: [],
    commands: ["cargo add itoa", "cargo nextest run --profile maket"],
  },
  kotlin: {
    files: {
      "settings.gradle.kts": `pluginManagement { repositories { gradlePluginPortal(); mavenCentral() } }\nrootProject.name = "notes"\n`,
      "build.gradle.kts": `plugins { kotlin("jvm") version "${KOTLIN}" }\nrepositories { mavenCentral() }\ndependencies { testImplementation(kotlin("test")) }\ntasks.test { useJUnitPlatform() }\n`,
      "src/main/kotlin/Greeting.kt": `package notes\n\nfun greet() = "hello"\n`,
      "src/test/kotlin/GreetingTest.kt": `package notes\n\nimport kotlin.test.*\n\nclass GreetingTest {\n  @Test fun notes_greet_1__greets() = assertEquals("hello", greet())\n}\n`,
    },
    env: { GRADLE_USER_HOME: at("gradle") },
    hosts: ["services.gradle.org", "downloads.gradle.org", "plugins.gradle.org", "plugins-artifacts.gradle.org", "repo.maven.apache.org", "repo1.maven.org", "dl.google.com"],
    commands: ["gradle test", "gradle --no-daemon test --rerun-tasks"],
  },
  flutter: {
    files: {
      "pubspec.yaml": `name: notes\nenvironment:\n  sdk: ^3.8.0\ndependencies:\n  flutter:\n    sdk: flutter\ndev_dependencies:\n  flutter_test:\n    sdk: flutter\n`,
      "test/notes_test.dart": `import 'package:flutter/widgets.dart';\nimport 'package:flutter_test/flutter_test.dart';\nvoid main() {\n  testWidgets('[notes.greet/1] shows the name', (t) async {\n    await t.pumpWidget(const Text('harbour', textDirection: TextDirection.ltr));\n    expect(find.text('harbour'), findsOneWidget);\n  });\n}\n`,
    },
    env: { PUB_CACHE: at("pub"), FLUTTER_SUPPRESS_ANALYTICS: "true" },
    hosts: ["pub.dev"],
    commands: ["flutter pub add intl", "flutter test --file-reporter json:report.json"],
  },
};

const flutterRoot = (): string => dirname(dirname(realpathSync(execFileSync("which", ["flutter"], { encoding: "utf8" }).trim())));
/** The JVM does not read HTTPS_PROXY, and each start has its own port. So Gradle reads the variable itself, before it loads anything. */
const INIT = `def proxy = System.getenv("HTTPS_PROXY")
if (proxy) {
  def url = new URI(proxy)
  for (kind in ["http", "https"]) {
    System.setProperty(kind + ".proxyHost", url.host)
    System.setProperty(kind + ".proxyPort", url.port.toString())
    if (url.userInfo) {
      System.setProperty(kind + ".proxyUser", url.userInfo.split(":")[0])
      System.setProperty(kind + ".proxyPassword", url.userInfo.split(":", 2)[1])
    }
  }
}
`;
const gradleFiles = (): void => {
  mkdirSync(at("gradle/init.d"), { recursive: true });
  mkdirSync(at("tmp"), { recursive: true });
  writeFileSync(at("gradle/init.d/maket-proxy.gradle"), INIT);
  writeFileSync(at("gradle/gradle.properties"), `org.gradle.daemon=false\nkotlin.compiler.execution.strategy=in-process\norg.gradle.jvmargs=-Xmx2g -Djava.io.tmpdir=${at("tmp")}\n`);
};
const WRAPPER = [
  `p="\${HTTPS_PROXY#*//}"`, `a="\${p%@*}"`, `h="\${p##*@}"`,
  `JAVA_OPTS="-Djdk.http.auth.tunneling.disabledSchemes= -Dhttps.proxyHost=\${h%:*} -Dhttps.proxyPort=\${h##*:} -Dhttps.proxyUser=\${a%%:*} -Dhttps.proxyPassword=\${a#*:}" ./gradlew test --rerun-tasks`,
].join("; ");
/** A copy of Flutter for the agents. On APFS, a clone needs no space and no time to speak of. */
const cloneFlutter = (): void => {
  rmSync(at("flutter"), { recursive: true, force: true });
  const began = Date.now();
  execFileSync("cp", ["-c", "-R", flutterRoot(), at("flutter")]);
  console.log(`Flutter was cloned in ${((Date.now() - began) / 1000).toFixed(1)} seconds.`);
};
const SHAPE = `echo "$HTTPS_PROXY" | sed -E 's#//[^@/]*@#//(a name and a password)@#'; touch ${flutterRoot()}/bin/cache/maket-probe && echo the folder of Flutter can be changed`;
/** What each case adds to the sandbox of today, and the folders for packages. */
const CASES: Record<string, { change: () => (s: Sandbox) => Sandbox; env?: Record<string, string>; before?: () => void; commands?: string[] }> = {
  packages: { change: () => (s) => s },
  shape: { change: () => (s) => s, commands: [SHAPE] },
  // Ways to trust certificates without the service of macOS
  "certificate-file": { change: () => (s) => s, env: { SSL_CERT_FILE: "/etc/ssl/cert.pem", DART_VM_OPTIONS: "--root-certs-file=/etc/ssl/cert.pem" } },
  trust: { change: () => (s) => ({ ...s, enableWeakerNetworkIsolation: true }) },
  "excluded-download": { change: () => (s) => ({ ...s, excludedCommands: ["go get *", "go mod download *", "go mod tidy *"] }) },
  gradle: { change: () => (s) => s, before: gradleFiles },
  // The package tool of Dart reads no file with certificates. These commands only download.
  "excluded-pub": {
    change: () => (s) => ({ ...s, excludedCommands: ["flutter pub get *", "flutter pub add *", "dart pub get *", "dart pub add *"] }),
    commands: ["flutter pub add intl", "flutter pub get", "flutter test --no-pub --file-reporter json:report.json"],
  },
  /** The same, and the script of Flutter does not lock its own folder. */
  "without-lock": {
    change: () => (s) => ({ ...s, excludedCommands: ["flutter pub get *", "flutter pub add *", "dart pub get *", "dart pub add *"] }), env: { FLUTTER_ALREADY_LOCKED: "true" },
    commands: ["flutter pub add intl", "flutter test --no-pub --file-reporter json:report.json"],
  },
  clone: { change: () => (s) => ({ ...s, enableWeakerNetworkIsolation: true }), before: cloneFlutter, env: { PATH: `${at("flutter")}/bin:${process.env["PATH"]}` } },
  wrapper: { change: () => (s) => s, before: gradleFiles, commands: [WRAPPER] },
};

const project = (name: string, files: Record<string, string>): string => {
  const repo = join(mkdtempSync(join(home, `${name.replace(":", "-")}-`)), "repo");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  }
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: repo });
  if (name === "kotlin:wrapper") execFileSync("gradle", ["wrapper", "--no-daemon", "-q"], { cwd: repo, env: { ...process.env, GRADLE_USER_HOME: join(home, "gradle-outside") } });
  return repo;
};

type Line = { type: string; total_cost_usd?: number; message?: { content?: { type: string; id?: string; tool_use_id?: string; input?: { command?: string }; content?: unknown; is_error?: boolean }[] } };

const run = async (name: string): Promise<void> => {
  const [language, kind] = name.split(":") as [string, string];
  const [l, c] = [LANGUAGES[language], CASES[kind]];
  if (l === undefined || c === undefined) throw new Error(`The languages are ${Object.keys(LANGUAGES).join(", ")}, and the cases ${Object.keys(CASES).join(", ")}.`);
  if (spent() > MOST_USD) throw new Error(`The experiments have used ${spent().toFixed(2)} dollars. No more starts.`);
  const commands = [...(c.commands ?? l.commands)];
  c.before?.();
  const cwd = project(name, l.files);
  const settings: ClaudeCodeSettings = { program: null, sandbox: true, tools: [], hosts: l.hosts, models: { build: "haiku" }, apiKey: false, traceUrl: null };
  const schema = { type: "object", properties: { done: { type: "boolean" } }, required: ["done"], additionalProperties: false };
  const args = argumentsFor({ role: "build", canWrite: true, cwd, prompt: "", resultSchema: schema, budgetUsd: BUDGET_USD } as unknown as Parameters<typeof argumentsFor>[0], settings, { id: randomUUID(), isNew: true });
  const place = args.indexOf("--settings") + 1;
  args[place] = JSON.stringify({ sandbox: c.change()((JSON.parse(args[place]!) as { sandbox: Sandbox }).sandbox) });
  args[args.indexOf("--tools") + 1] = "Bash";
  const prompt = `Run these commands with the tool Bash, one call for each command, in this order, with a timeout of 400000 ms. Write each command exactly as it stands here. Run each one once, also when the one before failed. Do nothing else. Then return done.\n\n${commands.map((x, i) => `${i + 1}. ${x}`).join("\n")}`;
  console.log(`\n=== ${name}\nsandbox: ${args[place]}`);
  const starts = new Map<string, { command: string; at: number }>();
  let cost: number | null = null;
  const pass = (names: string[]): Record<string, string> => Object.fromEntries(names.flatMap((n) => (process.env[n] === undefined ? [] : [[n, process.env[n]!]])));
  await new Promise<void>((resolve) => {
    const child = spawn("claude", args, { cwd, env: { ...environmentFor(process.env, settings, {}), ...pass(["JAVA_HOME", "RUSTUP_HOME"]), ...l.env, ...c.env }, stdio: ["pipe", "pipe", "inherit"] });
    child.stdin.end(prompt);
    createInterface({ input: child.stdout }).on("line", (text) => {
      const line = JSON.parse(text) as Line;
      if (line.type === "result") cost = line.total_cost_usd ?? null;
      for (const x of line.message?.content ?? []) {
        if (x.type === "tool_use" && x.input?.command !== undefined) starts.set(x.id!, { command: x.input.command, at: Date.now() });
        const start = x.type === "tool_result" ? starts.get(x.tool_use_id!) : undefined;
        if (start === undefined) continue;
        const out = typeof x.content === "string" ? x.content : JSON.stringify(x.content);
        console.log(`\n$ ${start.command}\n${x.is_error === true ? "FAILED" : "ok"} after ${((Date.now() - start.at) / 1000).toFixed(1)} seconds\n${out.length > 1600 ? `${out.slice(0, 800)}\n[...]\n${out.slice(-800)}` : out}`);
      }
    });
    child.on("close", (exit) => {
      writeFileSync(sumFile, JSON.stringify(spent() + (cost ?? BUDGET_USD)));
      console.log(`\nexit ${exit}, cost ${cost ?? "not known"}, sum ${spent().toFixed(4)}`);
      resolve();
    });
  });
  rmSync(dirname(cwd), { recursive: true, force: true });
};

for (const name of process.argv.slice(2)) await run(name);
