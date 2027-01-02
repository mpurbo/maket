import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PACKAGE_RULES } from "@maket/contracts";
import type { Role, SessionRequest, Toolchain } from "@maket/contracts";

export type ClaudeCodeSettings = {
  /** Null: "claude", found through PATH. */
  program: string | null;
  sandbox: boolean;
  /** More abilities, and more internet addresses, for building sessions. */
  tools: string[];
  hosts: string[];
  /** A role that is left out uses the default of Claude Code. */
  models: Partial<Record<Role, string>>;
  apiKey: boolean;
  /** Where Claude Code sends its own traces, or null. */
  traceUrl: string | null;
};

const READ = ["Read", "Grep", "Glob"];
const WRITE = ["Edit", "Write", "Bash"];
/** A path limits the file tools to the folder of the task. The sandbox limits the shell commands. */
const ALLOWED = ["Edit(./**)", "Write(./**)", "Bash"];

/** The registries of npm, Python and Rust. */
const HOSTS = ["registry.npmjs.org", "pypi.org", "files.pythonhosted.org", "index.crates.io", "static.crates.io"];
/** Where people keep keys. This is an extra, and not a protection to rely on. */
const KEYS = ["~/.ssh", "~/.aws", "~/.gnupg", "~/.config/gh", "~/Library/Keychains"];

const user = process.getuid?.() ?? 0;
/** Where package managers keep their files. All agents share it, and the person's own files of npm and pnpm stay out of reach. */
export const PACKAGES = join(realpathSync(tmpdir()), `maket-packages-${user}`);
/** pnpm always keeps its lock here. */
const PNPM_LOCKS = `${realpathSync("/tmp")}/pnpm-store-operation-locks-${user}`;

/**
 * The folder that macOS gives each account for temporary files. TMPDIR does not change it.
 * The libraries of Apple write a file there before they move it to its place, so Swift can't save anything without it.
 */
const accountTemporary = (): string => realpathSync(execFileSync("getconf", ["DARWIN_USER_TEMP_DIR"], { encoding: "utf8" }).trim());

/** These can't work in a sandbox, because tests in the simulator need a pseudo terminal. See docs/experiments/swift.md. */
const SIMULATOR_COMMANDS = ["xcodebuild *", "xcrun simctl *"];

/** What an agent gets in addition, because the commands of its part need it. */
const extrasFor = (toolchains: Toolchain[]): { folders: string[]; outside: object } => {
  if (process.platform !== "darwin" || toolchains.length === 0) return { folders: [], outside: {} };
  return { folders: [accountTemporary()], outside: toolchains.includes("simulator") ? { excludedCommands: SIMULATOR_COMMANDS } : {} };
};

const sandbox = (s: ClaudeCodeSettings, toolchains: Toolchain[]): object => {
  if (!s.sandbox) return { enabled: false };
  const { folders, outside } = extrasFor(toolchains);
  return {
    enabled: true, failIfUnavailable: true, allowUnsandboxedCommands: false, ...outside,
    filesystem: { denyRead: KEYS, allowWrite: [PACKAGES, PNPM_LOCKS, ...folders] },
    network: { allowedDomains: [...HOSTS, ...s.hosts], allowLocalBinding: true },
  };
};

/** Claude Code refuses a schema that names the standard it follows. */
const withoutStandard = (schema: unknown): unknown => {
  if (typeof schema !== "object" || schema === null) return schema;
  const { $schema: _, ...rest } = schema as Record<string, unknown>;
  return rest;
};

/** The arguments for one start. The prompt is not one of them, because every account of the computer can read arguments. */
export const argumentsFor = (r: SessionRequest, s: ClaudeCodeSettings, session: { id: string; isNew: boolean }): string[] => {
  const model = s.models[r.role];
  return [
    "-p", "--output-format", "stream-json", "--verbose",
    "--safe-mode", "--setting-sources", "", "--strict-mcp-config",
    "--permission-mode", "dontAsk", "--permission-prompts", "none",
    session.isNew ? "--session-id" : "--resume", session.id,
    "--json-schema", JSON.stringify(withoutStandard(r.resultSchema)),
    "--tools", (r.canWrite ? [...READ, ...WRITE, ...s.tools] : r.canRead === false ? [] : READ).join(","),
    ...(r.canWrite ? ["--allowedTools", ...ALLOWED, ...s.tools] : []),
    "--settings", JSON.stringify({ sandbox: sandbox(s, r.toolchains ?? []) }),
    ...(model === undefined ? [] : ["--model", model]),
    ...(r.budgetUsd === undefined ? [] : ["--max-budget-usd", String(r.budgetUsd)]),
  ];
};

const PASSED_ON = [
  "PATH", "HOME", "USER", "LOGNAME", "SHELL", "TMPDIR", "LANG", "TERM", "CLAUDE_CONFIG_DIR", "CLAUDE_CODE_OAUTH_TOKEN",
  "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "NODE_EXTRA_CA_CERTS",
];

/** Claude Code leaves the texts of prompts and answers out of its traces, unless other variables ask for them. */
const tracing = (url: string | null): Record<string, string> => (url === null ? {} : {
  CLAUDE_CODE_ENABLE_TELEMETRY: "1",
  CLAUDE_CODE_ENHANCED_TELEMETRY_BETA: "1",
  OTEL_TRACES_EXPORTER: "otlp",
  OTEL_EXPORTER_OTLP_PROTOCOL: "http/json",
  OTEL_EXPORTER_OTLP_ENDPOINT: url,
});

/** Everything that the program and the commands of its agent see. */
export const environmentFor = (env: Record<string, string | undefined>, s: ClaudeCodeSettings, r: Pick<SessionRequest, "traceParent">): Record<string, string> => ({
  ...Object.fromEntries([...PASSED_ON, ...(s.apiKey ? ["ANTHROPIC_API_KEY"] : [])].flatMap((name) => (env[name] === undefined ? [] : [[name, env[name]]]))),
  // Maket waits for the network and the plan limit itself, so the program gives up early.
  CLAUDE_CODE_MAX_RETRIES: "4",
  DISABLE_AUTOUPDATER: "1",
  ...PACKAGE_RULES,
  npm_config_cache: join(PACKAGES, "npm"),
  pnpm_config_store_dir: join(PACKAGES, "pnpm"),
  ...tracing(s.traceUrl),
  ...(r.traceParent === undefined ? {} : { TRACEPARENT: r.traceParent }),
});
