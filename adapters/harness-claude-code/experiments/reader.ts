// The experiment of milestone 3a. Started by hand: node reader.ts <text> <model>. It starts the real Claude Code and costs money.
// The results stand in docs/experiments/reader.md.
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { argumentsFor, environmentFor } from "../src/arguments.ts";
import type { ClaudeCodeSettings } from "../src/arguments.ts";

const MOST_USD = 2.5;
const BUDGET_USD = 0.25;

const home = join(realpathSync(tmpdir()), "maket-experiments");
mkdirSync(home, { recursive: true });
const sumFile = join(home, "spent-reader.json");
const spent = (): number => (existsSync(sumFile) ? (JSON.parse(readFileSync(sumFile, "utf8")) as number) : 0);

const texts = { type: "string" };
const object = (properties: Record<string, unknown>): unknown => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
const list = (items: unknown): unknown => ({ type: "array", items });
/** The result schema of the role "read". */
const schema = object({
  answers: list(object({ page: texts, question: texts, answer: { anyOf: [texts, { type: "null" }] } })),
  unclear: list(object({ page: texts, sentence: texts, why: texts })),
});

const QUESTIONS = {
  Overview: ["What does the system do, and for whom?", "What happens from the start to the end, and who does each step?"],
  Feature: ["Who uses this feature, and what do they get?", "What happens, step by step, and who does each step?", "What happens when something goes wrong?"],
};

type Page = { path: string; kind: keyof typeof QUESTIONS; text: string };

const repository = fileURLToPath(new URL("../../..", import.meta.url));

/** Title, purpose and text of an overview, without the rest of its header. */
const overview = (file: string): Page[] => {
  const field = (name: string): string => new RegExp(`^${name}: (.*)$`, "m").exec(file)![1]!;
  return [{ path: "system.md", kind: "Overview", text: `# ${field("title")}\n\n${field("purpose")}\n\n${file.split(/^---$/m).slice(2).join("---").trim()}` }];
};

/** The two features of the mock-ups, as a person sees them. */
const good: Page[] = [
  {
    path: "features/notes/add.md", kind: "Feature",
    text: `# Add a note

A person saves a short note from the terminal.

1. A person runs \`notes add "Buy milk"\`.
2. The command line tool sends the text to the notes service.
3. The notes service saves the note, and answers with its id.
4. The command line tool prints the id.

Behaviours:

- If the text is not empty, the service saves the note and answers 201 with its id. (Notes service)
- If the text is empty, the service answers 400 and saves nothing. (Notes service)
- \`notes add <text>\` sends the text to the service and prints the new id. (Command line tool)
- A note added from the terminal appears in the list. (All parts together)`,
  },
  {
    path: "features/notes/list.md", kind: "Feature",
    text: `# List all notes

A person sees all saved notes in the terminal.

1. A person runs \`notes list\`.
2. The command line tool asks the notes service for all notes.
3. The notes service answers with all notes, oldest first.
4. The command line tool prints one note per line.

Behaviours:

- The service answers 200 with all notes, oldest first. (Notes service)
- \`notes list\` prints one note per line. (Command line tool)`,
  },
];

const pagesOf: Record<string, () => Page[]> = {
  old: () => overview(execFileSync("git", ["show", "5d73ed2:maket/description/system.md"], { cwd: repository, encoding: "utf8" })),
  now: () => overview(readFileSync(join(repository, "maket/description/system.md"), "utf8")),
  good: () => good,
};

const promptFor = (pages: Page[]): string => `You are an engineer. English is your second language. You know the usual words of software engineering, such as HTTP status codes, ids, branches and tests. You have never seen this project.

Read the pages below and answer the questions about each one, only from what the pages say. If the pages do not say it, the answer is null.

Then go through the pages again, sentence by sentence, also the labels. List every sentence, copied exactly, for which one of these is true, and say what you did not understand. List it also when you can guess what it means, because only the listed sentences are corrected:

- It uses a word in a meaning that belongs to this project, and the pages do not explain it. A name for a part of the system is clear when the pages show what that part does.
- You can't say who or what acts, or what exactly is done.
- You had to read it twice.

Do not list a sentence only because you would write it differently, or because you would like to know more details. When everything is clear, the list is empty.

${pages.map((p) => `# Page ${p.path} (${p.kind})

Questions:

${QUESTIONS[p.kind].map((q) => `- ${q}`).join("\n")}

The page:

${p.text.split("\n").map((l) => `> ${l}`.trimEnd()).join("\n")}`).join("\n\n")}
`;

const [name = "", model = ""] = process.argv.slice(2);
const pages = pagesOf[name]?.();
if (pages === undefined || model === "") {
  console.error(`Usage: node reader.ts <${Object.keys(pagesOf).join(" | ")}> <model>`);
  process.exit(1);
}
if (spent() > MOST_USD) throw new Error(`The experiments have used ${spent().toFixed(2)} dollars. No more starts.`);

const settings: ClaudeCodeSettings = { program: null, sandbox: true, tools: [], hosts: [], models: { review: model }, apiKey: false, traceUrl: null };
const cwd = mkdtempSync(join(home, `reader-${name}-`));
const args = argumentsFor({
  id: "read:1:1", role: "review", task: null, attempt: 1, cwd, prompt: "", resultSchema: schema, canWrite: false, timeLimitMs: 0, budgetUsd: BUDGET_USD,
}, settings, { id: randomUUID(), isNew: true });
// The reader gets no tools at all.
args[args.indexOf("--tools") + 1] = "";

const began = Date.now();
const child = spawn("claude", args, { cwd, env: environmentFor(process.env, settings, {}), stdio: ["pipe", "pipe", "pipe"] });
let [out, stderr] = ["", ""];
child.stdout.setEncoding("utf8").on("data", (t: string) => { out += t; });
child.stderr.setEncoding("utf8").on("data", (t: string) => { stderr += t; });
child.stdin.end(promptFor(pages));
child.on("close", (exit) => {
  writeFileSync(join(cwd, "output.jsonl"), out);
  const lines = out.split("\n").flatMap((l): Record<string, unknown>[] => { try { return [JSON.parse(l) as Record<string, unknown>]; } catch { return []; } });
  const result = lines.findLast((l) => l["type"] === "result");
  const cost = result?.["total_cost_usd"];
  // The cost of a session without a result is not known, so its whole budget counts.
  writeFileSync(sumFile, JSON.stringify(spent() + (typeof cost === "number" ? cost : BUDGET_USD)));
  console.log(`${name}, ${model}: exit ${exit}, ${((Date.now() - began) / 1000).toFixed(0)} seconds, cost ${typeof cost === "number" ? cost.toFixed(4) : "not known"}, sum ${spent().toFixed(4)}`);
  if (stderr !== "") console.log(`stderr: ${stderr.slice(0, 1000)}`);
  console.log(`tools: ${JSON.stringify(lines.find((l) => l["subtype"] === "init")?.["tools"])}, turns: ${String(result?.["num_turns"])}, ${String(result?.["subtype"])}`);
  console.log(JSON.stringify(result?.["structured_output"] ?? null, null, 1));
});
