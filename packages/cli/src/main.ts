#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { commandLine, DashboardSchema, TraceLineSchema, WITHOUT_GUIDE } from "@maket/contracts";
import type { DecisionBody, QuestionBody, RequestBody } from "@maket/contracts";
import { readSource } from "@maket/description";
import { checkProject } from "./check.ts";
import { clientFor, NotRunning, pageAddressFor } from "./client.ts";
import type { Answer } from "./client.ts";
import { lastStart, PROGRAM, projectData } from "./config.ts";
import { dashboardText, dollars, traceText } from "./text.ts";
import type { Command } from "./text.ts";

const DEFAULT_PORT = 4747;

const USAGE = `Maket builds software from a request with coding agents, and shows you its structure.

Each command starts with: ${commandLine("node", PROGRAM)} <command>

  serve <project> [--simulated-agent <script>] [--port ${DEFAULT_PORT}]
      Start Maket for a project, and print the address of the Build Dashboard. With --simulated-agent, a script
      returns prepared results, and no real agent starts
  request <project> [<file>] [--source <document>]
      Send the request in a file. With --source, Maket reads a document, such as a list of requirements, and gives
      each entry a number. Without a file, the request is to build what the document describes
  status <project>
      Show what the Build Dashboard shows, with a complete command for each possible decision
  decide <project> --request <id> --proposal <n> [--answer <question>=<choice>]
         [--approve | --request-changes <text>]
      Send your decision about a proposal. Repeat --answer for each question. The command status prints complete ones
  ask <project> --request <id> --proposal <n> <text>
      Ask a question about a proposal. An agent answers, and the proposal stays the same. The command status
      shows the answer
  retry <project> [--item <id> | --complete-without-guide]
      Try again what Maket could not do. Without --item, this is what waits longest. The command status shows each id.
      With --complete-without-guide, a request whose guide does not work is completed, and the guide says so
  limit <project> <dollars | none>
      Change the most that the agents may spend for the open request. With none, nothing limits it
  trace <project> <task>
      Show everything that happened to a task
  check <project>
      Check the description, and compare it with the code
  delete-run-data <project> [--restore-main] [--yes]
      Delete the log, the decisions and the working folders of a project. --restore-main also returns the
      main branch to the commit before the first request. --yes deletes without a question

<project> is the folder of a git repository. README.md says what the real agent needs, and which settings there are.`;

/** `ask` gives what the person types. It is null when nobody can type. */
type Io = { out(text: string): void; err(text: string): void; env: Record<string, string | undefined>; ask: ((question: string) => Promise<string>) | null };

class WrongUse extends Error {}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Fails when the engine refused. 409 holds the reason in words. */
const accepted = (a: Answer): unknown => {
  if (a.status === 200) return a.body;
  const reason = a.body !== null && typeof a.body === "object" && "reason" in a.body ? a.body.reason : a.body;
  throw new Error(typeof reason === "string" && reason !== "" ? reason : `The engine answered ${a.status}.`);
};

/** Writes complete commands for a project, so that they work from every folder. */
const commandsFor = (project: string): Command => (name = "", ...more) => commandLine("node", PROGRAM, name, resolve(project), ...more);

const sentText = (what: string, project: string): string => `${what} To see what happens, run:\n  ${commandsFor(project)("status")}`;

const notRunningText = async (project: string, io: Io): Promise<string> => {
  const last = await lastStart((await projectData(project, io.env)).startFile);
  const command = commandsFor(project);
  const script = last === null || last.script === null ? [] : ["--simulated-agent", last.script];
  const port = last === null || last.port === DEFAULT_PORT ? [] : ["--port", String(last.port)];
  return `Maket does not run for this project. Start it with:\n  ${command("serve", ...script, ...port)}`;
};

/** Joins an option and its text with "=". A text that begins with a hyphen, such as a list, would count as an option otherwise. */
const joined = (args: string[], option: string): string[] => {
  const at = args.indexOf(option);
  return at < 0 || at === args.length - 1 ? args : [...args.slice(0, at), `${option}=${args[at + 1]}`, ...args.slice(at + 2)];
};

/** The options of `decide` as the body that the engine expects. Whether the decision is allowed is for the engine to say. */
const decisionBody = (args: string[]): { project: string; body: DecisionBody } => {
  const { values, positionals } = parseArgs({
    args: joined(args, "--request-changes"), allowPositionals: true,
    options: { "request": { type: "string" }, "proposal": { type: "string" }, "answer": { type: "string", multiple: true }, "approve": { type: "boolean" }, "request-changes": { type: "string" } },
  });
  const [project] = positionals;
  const text = values["request-changes"] ?? null;
  const pairs = (values.answer ?? []).map((a) => [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1), a.indexOf("=") > 0] as const);
  const isUsedWell = positionals.length === 1 && /^\d+$/.test(values.proposal ?? "") && !(values.approve === true && text !== null)
    && pairs.every(([, , isPair]) => isPair) && new Set(pairs.map(([question]) => question)).size === pairs.length;
  if (project === undefined || values.request === undefined || !isUsedWell) throw new WrongUse();
  return {
    project,
    body: {
      request: values.request, proposal: Number(values.proposal), answers: Object.fromEntries(pairs), text,
      verdict: values.approve === true ? "approved" : text !== null ? "changes-requested" : null,
    },
  };
};

/** The text is the last word. It can begin with a hyphen, which would count as an option otherwise. */
const questionBody = (args: string[]): { project: string; body: QuestionBody } => {
  const last = args.at(-1) ?? "";
  const { values, positionals: [project, text, ...more] } = parseArgs({
    args: last.startsWith("-") ? [...args.slice(0, -1), "--", last] : args, allowPositionals: true, options: { request: { type: "string" }, proposal: { type: "string" } },
  });
  if (project === undefined || text === undefined || more.length > 0 || values.request === undefined || !/^\d+$/.test(values.proposal ?? "")) throw new WrongUse();
  return { project, body: { request: values.request, proposal: Number(values.proposal), text } };
};

/** The document is read here too, because one that is far too long would not even reach the engine. */
const requestBody = async (file: string | undefined, document: string | undefined): Promise<RequestBody> => {
  const text = file === undefined ? null : await readFile(file, "utf8");
  if (document === undefined) return { text: text ?? "" };
  const source = { name: basename(document), text: await readFile(document, "utf8") };
  const read = readSource(source.name, source.text);
  if (!read.ok) throw new Error(read.problems.map((p) => p.what).join("\n"));
  return { text: text ?? `Build what the source document ${read.value.name} describes.`, source };
};

const sendRequest = async (args: string[], io: Io): Promise<number> => {
  const { values: { source }, positionals: [project, file, ...more] } = parseArgs({ args, allowPositionals: true, options: { source: { type: "string" } } });
  if (project === undefined || (file === undefined && source === undefined) || more.length > 0) throw new WrongUse();
  const client = await clientFor(project, io.env);
  accepted(await client("POST", "/api/requests", await requestBody(file, source)));
  io.out(sentText("The request is sent.", project));
  return 0;
};

const commands: Record<string, (args: string[], io: Io) => Promise<number>> = {
  serve: async (args, io) => {
    const { values, positionals } = parseArgs({
      args, allowPositionals: true,
      // --fake is the name of milestone 1.
      options: { "port": { type: "string", default: String(DEFAULT_PORT) }, "simulated-agent": { type: "string" }, "fake": { type: "string" } },
    });
    const port = Number(values.port);
    if (positionals.length !== 1 || !Number.isInteger(port) || port < 0 || port > 65535) throw new WrongUse();
    const script = values["simulated-agent"] ?? values.fake ?? null;
    // Loaded only here, so that `check` works on a project whose code can't be loaded, such as Maket itself with a wrong import.
    const { serve } = await import("./serve.ts");
    await serve({ project: resolve(positionals[0]!), port, script, env: io.env, print: io.out });
    return 0;
  },

  check: async (args, io) => {
    if (args.length !== 1) throw new WrongUse();
    const { problems, notes, notChecked } = await checkProject(resolve(args[0]!));
    for (const part of notChecked) io.out(`Note: the imports of the part ${part} were not checked, because it has no code yet, or code that Maket can't read.`);
    for (const n of notes) io.out(`Note: ${n.where}: ${n.what}`);
    for (const p of problems) io.err(`${p.where}: ${p.what}`);
    if (problems.length === 0) io.out("No problems. The description can be read, and the code imports only what it allows.");
    else io.err(`\n${problems.length === 1 ? "1 problem" : `${problems.length} problems`}.`);
    return problems.length === 0 ? 0 : 1;
  },

  request: sendRequest,
  // The name of milestone 1.
  change: sendRequest,

  status: async (args, io) => {
    if (args.length !== 1) throw new WrongUse();
    const client = await clientFor(args[0]!, io.env);
    io.out(dashboardText(DashboardSchema.parse(accepted(await client("GET", "/api/dashboard"))), commandsFor(args[0]!), await pageAddressFor(args[0]!, io.env)));
    return 0;
  },

  decide: async (args, io) => {
    const { project, body } = decisionBody(args);
    accepted(await (await clientFor(project, io.env))("POST", "/api/decisions", body));
    io.out(sentText("Your decision is sent.", project));
    return 0;
  },

  ask: async (args, io) => {
    const { project, body } = questionBody(args);
    accepted(await (await clientFor(project, io.env))("POST", "/api/questions", body));
    io.out(sentText("Your question is sent, and an agent answers it.", project));
    return 0;
  },

  retry: async (args, io) => {
    const { values: { item, "complete-without-guide": isWithoutGuide }, positionals: [project, ...more] } = parseArgs({ args, allowPositionals: true, options: { "item": { type: "string" }, "complete-without-guide": { type: "boolean", default: false } } });
    if (project === undefined || more.length > 0 || (isWithoutGuide && item !== undefined)) throw new WrongUse();
    accepted(await (await clientFor(project, io.env))("POST", "/api/retry", isWithoutGuide ? { answer: WITHOUT_GUIDE } : item === undefined ? {} : { item }));
    io.out(sentText(isWithoutGuide ? "Maket completes the request without a checked guide." : "Maket tries again.", project));
    return 0;
  },

  limit: async (args, io) => {
    const [project, limit] = args;
    const usd = limit === "none" ? null : Number(limit);
    if (args.length !== 2 || project === undefined || (usd !== null && !(Number.isFinite(usd) && usd > 0))) throw new WrongUse();
    accepted(await (await clientFor(project, io.env))("POST", "/api/limit", { usd }));
    io.out(sentText(usd === null ? "The request has no spending limit now." : `The spending limit of the request is ${dollars(usd)} dollars now.`, project));
    return 0;
  },

  trace: async (args, io) => {
    if (args.length !== 2) throw new WrongUse();
    const client = await clientFor(args[0]!, io.env);
    const lines = TraceLineSchema.array().parse(accepted(await client("GET", `/api/trace/${encodeURIComponent(args[1]!)}`)));
    io.out(lines.length === 0 ? `Nothing has happened to the task ${args[1]} yet.` : traceText(lines));
    return 0;
  },

  "delete-run-data": async (args, io) => {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { "restore-main": { type: "boolean", default: false }, "yes": { type: "boolean", default: false } } });
    if (positionals.length !== 1) throw new WrongUse();
    // Loaded only here, for the same reason as in `serve`.
    const { deleteRunData } = await import("./delete.ts");
    return deleteRunData({ project: resolve(positionals[0]!), restoreMain: values["restore-main"], isAgreed: values.yes }, io);
  },
};

/** Carries out one command, and gives the exit code. */
export const main = async (args: string[], io: Io): Promise<number> => {
  const [name, ...rest] = args;
  const command = name === undefined ? undefined : commands[name];
  try {
    if (command === undefined || !Object.hasOwn(commands, name!)) throw new WrongUse();
    return await command(rest, io);
  } catch (e) {
    if (e instanceof WrongUse || (e instanceof TypeError && "code" in e && String(e.code).startsWith("ERR_PARSE_ARGS"))) {
      io.err(USAGE);
      return 2;
    }
    io.err(e instanceof NotRunning ? await notRunningText(e.project, io) : messageOf(e));
    return 1;
  }
};

/** Asks in the terminal. An end of the input, or Ctrl+C, counts as an empty answer. */
const askInTerminal = async (question: string): Promise<string> => {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const ended = new Promise<null>((resolve) => terminal.once("close", () => resolve(null)));
  const answer = await Promise.race([terminal.question(question), ended]);
  terminal.close();
  // The cursor still stands behind the question.
  if (answer === null) console.log("");
  return answer ?? "";
};

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2), {
    out: (text) => console.log(text), err: (text) => console.error(text), env: process.env, ask: process.stdin.isTTY ? askInTerminal : null,
  });
}
