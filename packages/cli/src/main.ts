#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { OverviewSchema, TraceLineSchema } from "@maket/contracts";
import { checkProject } from "./check.ts";
import { clientFor, NotRunning, overviewText, traceText } from "./client.ts";
import type { Answer } from "./client.ts";
import { projectData } from "./config.ts";

const USAGE = `Maket builds software from a request with coding agents, and shows you its structure.

  maket serve <project> [--port 4317] [--fake <script>]   Start the engine, and print the address of its page
  maket change <project> <file>                           Send the request in a file to the running engine
  maket status <project>                                  Show the parts, their features and what needs you
  maket answer <project> <item> <answer>                  Answer an item that needs you
  maket trace <project> <task>                            Show everything that happened to a task
  maket check <project>                                   Check the description, and compare it with the code

<project> is the folder of a git repository. This version works only with --fake.`;

type Io = { out(text: string): void; err(text: string): void; env: Record<string, string | undefined> };

class WrongUse extends Error {}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Fails when the engine refused. 409 holds the reason in words. */
const accepted = (a: Answer): unknown => {
  if (a.status === 200) return a.body;
  const reason = a.body !== null && typeof a.body === "object" && "reason" in a.body ? a.body.reason : a.body;
  throw new Error(typeof reason === "string" && reason !== "" ? reason : `The engine answered ${a.status}.`);
};

const commands: Record<string, (args: string[], io: Io) => Promise<number>> = {
  serve: async (args, io) => {
    const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { port: { type: "string", default: "4317" }, fake: { type: "string" } } });
    const port = Number(values.port);
    if (positionals.length !== 1 || !Number.isInteger(port) || port < 0 || port > 65535) throw new WrongUse();
    if (values.fake === undefined) {
      io.err("This version of Maket has no real agent yet. Start it with a script in place of one: --fake <script>");
      return 2;
    }
    // Loaded only here, so that `check` works on a project whose code can't be loaded, such as Maket itself with a wrong import.
    const { serve } = await import("./serve.ts");
    await serve({ project: resolve(positionals[0]!), port, fake: values.fake, env: io.env, print: io.out });
    return 0;
  },

  check: async (args, io) => {
    if (args.length !== 1) throw new WrongUse();
    const { problems, notChecked } = await checkProject(resolve(args[0]!));
    for (const part of notChecked) io.out(`Note: the imports of the part ${part} were not checked, because it has no code that Maket can read.`);
    for (const p of problems) io.err(`${p.where}: ${p.what}`);
    if (problems.length === 0) io.out("No problems. The description can be read, and the code imports only what it allows.");
    else io.err(`\n${problems.length === 1 ? "1 problem" : `${problems.length} problems`}.`);
    return problems.length === 0 ? 0 : 1;
  },

  change: async (args, io) => {
    if (args.length !== 2) throw new WrongUse();
    const client = await clientFor(await projectData(args[0]!, io.env));
    accepted(await client("POST", "/api/changes", { text: await readFile(args[1]!, "utf8") }));
    io.out("The request is sent. `maket status` shows what happens.");
    return 0;
  },

  status: async (args, io) => {
    if (args.length !== 1) throw new WrongUse();
    const client = await clientFor(await projectData(args[0]!, io.env));
    io.out(overviewText(OverviewSchema.parse(accepted(await client("GET", "/api/overview")))));
    return 0;
  },

  answer: async (args, io) => {
    if (args.length !== 3) throw new WrongUse();
    const client = await clientFor(await projectData(args[0]!, io.env));
    accepted(await client("POST", `/api/items/${encodeURIComponent(args[1]!)}`, { answer: args[2]! }));
    io.out("The answer is recorded.");
    return 0;
  },

  trace: async (args, io) => {
    if (args.length !== 2) throw new WrongUse();
    const client = await clientFor(await projectData(args[0]!, io.env));
    const lines = TraceLineSchema.array().parse(accepted(await client("GET", `/api/trace/${encodeURIComponent(args[1]!)}`)));
    io.out(lines.length === 0 ? `Nothing has happened to the task ${args[1]} yet.` : traceText(lines));
    return 0;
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
    if (e instanceof NotRunning) io.err(`Maket does not run for this project. Start it with: maket serve ${rest[0] ?? "<project>"} --fake <script>`);
    else io.err(messageOf(e));
    return 1;
  }
};

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2), { out: (text) => console.log(text), err: (text) => console.error(text), env: process.env });
}
