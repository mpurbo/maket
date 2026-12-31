import { realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { Cause, SessionEvent } from "@maket/contracts";

/** What is known from the lines so far. `cwd` is the working folder of the session. `messages` holds the new tokens of each message, for a session that ends without a result. */
export type Reading = { cwd: string; messages: Record<string, number>; limitedUntil: string | null; isLimited: boolean; lastError: string | null };
export const begin = (cwd: string): Reading => ({ cwd, messages: {}, limitedUntil: null, isLimited: false, lastError: null });

type Data = Record<string, unknown>;

const isData = (v: unknown): v is Data => typeof v === "object" && v !== null && !Array.isArray(v);
const dataIn = (v: unknown): Data => (isData(v) ? v : {});
const listIn = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const textIn = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v : null);
const numberIn = (v: unknown): number => (typeof v === "number" ? v : 0);

const parse = (line: string): Data | null => {
  try {
    const value: unknown = JSON.parse(line);
    return isData(value) ? value : null;
  } catch {
    return null;
  }
};

/** How much is kept of a refused action, and of the error output of a program. */
const MAX_ACTION = 200;
const MAX_REPORT = 200;
const MAX_REASON = 2000;

/** Errors that only a person can solve, and errors that end by themselves. */
const PERSON = ["model_not_found", "authentication_failed", "billing_error", "oauth_org_not_allowed", "account_on_hold", "cloud_credential_error"];
const SERVICE = ["overloaded", "server_error"];
const NO_CONVERSATION = "No conversation found";

const LOST = "The agent no longer knows this session.";
const LIMIT = "The usage limit of the plan is reached.";

const timeOf = (seconds: unknown): string | null => (typeof seconds === "number" ? new Date(seconds * 1000).toISOString() : null);

const interrupted = (cause: Cause, reason: string, until: string | null = null): SessionEvent =>
  ({ kind: "ended", outcome: "interrupted", cause, reason, ...(until === null ? {} : { until }) });

/** Tokens that were read from the cache are left out, because they are many and cheap. The cost contains them. */
const newTokens = (usage: Data): number =>
  numberIn(usage["input_tokens"]) + numberIn(usage["cache_creation_input_tokens"]) + numberIn(usage["output_tokens"]);

const tokensOfMessages = (r: Reading): number => Object.values(r.messages).reduce((a, b) => a + b, 0);

/** The tokens of the messages. Their cost is not known. */
const usageOfMessages = (r: Reading): SessionEvent[] => {
  const tokens = tokensOfMessages(r);
  return tokens === 0 ? [] : [{ kind: "usage", tokens }];
};

/**
 * What this start of the program used. `total_cost_usd` and `modelUsage` also hold what the session used before it was continued,
 * and `usage` holds zeros when the budget was reached. An older version may not have the field with the exact numbers.
 */
const usageOf = (r: Reading, result: Data): SessionEvent => {
  const exact = result["model_usage_since_last_result"];
  if (isData(exact)) {
    const models = Object.values(exact).map(dataIn);
    const add = (...fields: string[]): number => models.reduce((sum, m) => fields.reduce((s, f) => s + numberIn(m[f]), sum), 0);
    return { kind: "usage", tokens: add("inputTokens", "cacheCreationInputTokens", "outputTokens"), costUsd: add("costUSD") };
  }
  const cost = result["total_cost_usd"];
  return { kind: "usage", tokens: newTokens(dataIn(result["usage"])) || tokensOfMessages(r), ...(typeof cost === "number" ? { costUsd: cost } : {}) };
};

const deniedIn = (result: Data): SessionEvent[] => listIn(result["permission_denials"]).map((d) => {
  const { tool_name: name, tool_input: input } = dataIn(d);
  const { file_path, command, url, path, pattern } = dataIn(input);
  const about = [file_path, command, url, path, pattern].map(textIn).find((t) => t !== null);
  return { kind: "denied", action: [textIn(name) ?? "An action", ...(about === undefined ? [] : [about])].join(" ").slice(0, MAX_ACTION) };
});

/** How a session ended whose result is an error. */
const errorEnd = (r: Reading, result: Data): SessionEvent => {
  const text = textIn(result["result"]) ?? (listIn(result["errors"]).map(textIn).filter((t) => t !== null).join("\n") || "The agent failed and gave no reason.");
  const startup = result["startup_failure_reason"];
  if (startup === "resume_target_not_found" || text.includes(NO_CONVERSATION)) return interrupted("lost", LOST);
  if (typeof startup === "string") return interrupted("harness", text);
  if (r.lastError === "rate_limit") return interrupted("limit", text);
  if (r.lastError !== null && PERSON.includes(r.lastError)) return interrupted("harness", text);
  if (r.lastError !== null && SERVICE.includes(r.lastError)) return interrupted("network", text);
  // The service does not name every error. The task is not at fault when access is refused, or when the service itself fails.
  const status = numberIn(result["api_error_status"]);
  if (r.lastError === null || r.lastError === "unknown") {
    if (status === 401 || status === 403) return interrupted("harness", text);
    if (status >= 500) return interrupted("network", text);
  }
  // "success" with an error means that the service gave the error. Without a status there was no answer at all.
  const hadNoAnswer = result["subtype"] === "success" && typeof result["api_error_status"] !== "number";
  if (hadNoAnswer && (r.lastError === null || r.lastError === "unknown")) return interrupted("network", text);
  return { kind: "ended", outcome: "failed", reason: text };
};

const resultEvents = (r: Reading, result: Data): SessionEvent[] => {
  const used = [...deniedIn(result), usageOf(r, result)];
  if (result["subtype"] === "error_max_budget_usd") return [...used, interrupted("budget", "The agent used all of its share of the spending limit.")];
  // Without a structured result, the runner asks for a repair.
  const isFinished = (result["subtype"] === "success" && result["is_error"] !== true) || result["subtype"] === "error_max_structured_output_retries";
  return [...used, isFinished ? { kind: "ended", outcome: "finished", result: result["structured_output"] ?? null } : errorEnd(r, result)];
};

/** The path without symbolic links. The last parts of a path that does not exist yet stay as they are. */
const realPath = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    const parent = dirname(path);
    return parent === path ? path : join(realPath(parent), basename(path));
  }
};

/** A path below the working folder as a relative one, and another path as it is. The working folder itself gives an empty text. */
const shownPath = (path: string, cwd: string): string => {
  const below = (from: string, to: string): string | null => {
    const way = relative(from, to);
    return way === ".." || way.startsWith(`..${sep}`) || isAbsolute(way) ? null : way;
  };
  const full = resolve(cwd, path);
  return below(cwd, full) ?? below(realPath(cwd), realPath(full)) ?? path;
};

/** What the agent does with a tool, in one line. */
const reportOf = (cwd: string, tool: Data): SessionEvent[] => {
  const name = textIn(tool["name"]);
  if (name === null) return [];
  const input = dataIn(tool["input"]);
  const [file, command, pattern, path] = [input["file_path"], input["command"], input["pattern"], input["path"]].map(textIn);
  const about = (): string => {
    if (name === "Read" && file) return `Reads ${shownPath(file, cwd)}`;
    if ((name === "Write" || name === "Edit") && file) return `Changes ${shownPath(file, cwd)}`;
    if (name === "Bash" && command) return `Runs ${command}`;
    if ((name === "Grep" || name === "Glob") && pattern) return `Searches for ${pattern} in ${(path ? shownPath(path, cwd) : "") || "the project"}`;
    return name === "StructuredOutput" ? "Writes its result" : `Uses ${name}`;
  };
  return [{ kind: "activity", summary: about().replace(/\s*[\r\n]+\s*/g, " ").trim().slice(0, MAX_REPORT) }];
};

type Read = { reading: Reading; events: SessionEvent[]; isOver: boolean };

const limitReached = (r: Reading, until: string | null): Read => ({
  reading: { ...r, isLimited: true, limitedUntil: until },
  events: [{ kind: "limited", ...(until === null ? {} : { until }) }, ...usageOfMessages(r), interrupted("limit", LIMIT, until)],
  isOver: true,
});

/** What one line of output means. A line that is not known gives no event. After `isOver`, the program has nothing more to say. */
export const readLine = (r: Reading, line: string): Read => {
  const data = parse(line);
  const known = (reading: Reading): Read => ({ reading, events: [], isOver: false });
  switch (data?.["type"]) {
    case "assistant": {
      const { id, usage, content } = dataIn(data["message"]);
      const lastError = textIn(data["error"]);
      return {
        ...known({ ...r, lastError, messages: typeof id === "string" ? { ...r.messages, [id]: newTokens(dataIn(usage)) } : r.messages }),
        events: listIn(content).map(dataIn).filter((c) => c["type"] === "tool_use").flatMap((c) => reportOf(r.cwd, c)),
      };
    }
    case "rate_limit_event": {
      const info = dataIn(data["rate_limit_info"]);
      return info["status"] === "rejected" ? limitReached(r, timeOf(info["resetsAt"])) : known(r);
    }
    case "system": {
      if (data["subtype"] !== "api_retry") return known(r);
      const limit = data["usage_limit"];
      return isData(limit) ? limitReached(r, timeOf(limit["resets_at"])) : known({ ...r, lastError: textIn(data["error"]) });
    }
    case "result":
      return { reading: r, events: resultEvents(r, data), isOver: true };
    default:
      return known(r);
  }
};

/** What the end of the program means when no result came. */
export const readEnd = (r: Reading, { exitCode, stderr, wasStopped }: { exitCode: number | null; stderr: string; wasStopped: boolean }): SessionEvent[] => {
  const end = (): SessionEvent => {
    if (wasStopped) return { kind: "ended", outcome: "stopped", reason: "The agent was stopped." };
    if (stderr.includes(NO_CONVERSATION)) return interrupted("lost", LOST);
    return interrupted("harness", stderr.trim().slice(-MAX_REASON) || `The program of the agent ended without a result${exitCode === null ? "" : `, with the exit code ${exitCode}`}.`);
  };
  return [...usageOfMessages(r), end()];
};
