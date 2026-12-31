// The experiment of milestone 3b. Started by hand: node guide.ts <document | question | guide | tools> [file with the reasons of an earlier attempt].
// It starts the real Claude Code and costs money. Only "judge" costs nothing: it judges the latest proposal again. The results stand in docs/experiments/guide.md.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { resultSchemas } from "@maket/contracts";
import type { Description, Files, Result, SessionRequest, ShapeResult } from "@maket/contracts";
import { argumentsFor, environmentFor } from "../src/arguments.ts";
import type { ClaudeCodeSettings } from "../src/arguments.ts";

const MOST_USD = 2.4;
const BUDGET_USD = 0.6;

const home = join(realpathSync(tmpdir()), "maket-experiments");
mkdirSync(home, { recursive: true });
const sumFile = join(home, "spent-guide.json");
const spent = (): number => (existsSync(sumFile) ? (JSON.parse(readFileSync(sumFile, "utf8")) as number) : 0);

const repository = fileURLToPath(new URL("../../..", import.meta.url));
/** The experiment needs the prompt of the product. The adapter itself may not import these modules, so they are read here while the script runs. */
const load = async <T>(path: string): Promise<T> => (await import(new URL(path, `file://${repository}/`).href)) as T;
const { shapePrompt } = await load<{ shapePrompt(i: { request: string; files: Files; notes: string[]; latest: ShapeResult | null; source: null }): string }>("packages/runner/src/prompts.ts");
const { checkProposal } = await load<{ checkProposal(files: Files, p: ShapeResult): Result<Description> }>("packages/runner/src/pages.ts");
const { notesFiles } = await load<{ notesFiles: Files }>("packages/description/src/fixture.ts");

const quoted = (text: string): string => text.split("\n").map((l) => `> ${l}`.trimEnd()).join("\n");
const pageOf = ([path, text]: [string, string]): string => `### ${path}\n\n\`\`\`\`\n${text.trimEnd()}\n\`\`\`\``;

// ---------------------------------------------------------------- a source document
/** 10 requirements and 3 sentences of background: 1, 2 and 9. Entries 12 and 13 say "later", and 11 replaces 7. */
const ENTRIES = [
  "Our office has a shelf with about 200 books that everybody may borrow.",
  "Until now, people wrote on a sheet of paper who has which book.",
  "A person can add a book with its title and its author from the terminal. The tool prints the number of the book.",
  "A person can lend a book to somebody, with the number of the book and the name of the borrower.",
  "A book that is lent out can't be lent again before it is returned.",
  "A person can mark a book as returned.",
  "A loan lasts two weeks.",
  "The list shows each book with its number, its title, and who has it until when.",
  "Most people borrow one or two books in a year.",
  "A small service keeps the books and the loans. The command line tool talks to it over HTTP, and never reads the data in another way.",
  "A loan lasts four weeks. This was decided after the first version of this document.",
  "Later, the borrower gets an email two days before the loan ends.",
  "Later, a person can search for the books of an author.",
];
const REQUEST = "Build what the source document requirements.md describes.";
const NOT_REQUIRED = [1, 2, 9];

const COVERAGE = `## The source document

The request has a source document. Each entry below has a number. In \`coverage\`, list every number exactly once.

- \`included\`: the proposal does what the entry asks. Name the behaviours or rules under \`where\`, such as "notes.add/3" or "system.md#no-direct-access".
- \`later\`: it is a requirement, but not part of this proposal.
- \`dropped\`: it is a requirement that nobody should build, for example because another entry replaces it.
- \`not-a-requirement\`: it only explains or describes.

The last three need a reason in one sentence under \`why\`, written for the person who wrote the document. When you are not sure whether an entry is a requirement, it is one.

${ENTRIES.map((text, i) => `${i + 1}. ${text}`).join("\n")}
`;

/** What version 2 says in other words. In run 1, each path began with maket/description, and a part named a contract under `uses`. */
const VERSION_2: [string, string][] = [
  ["The path starts below maket/description.", "Each path is relative to maket/description, such as `system.md` or `features/notes/add.md`."],
  ["- A feature without detail pages", "- `uses` on a part holds the ids of the parts whose code it imports, and never a contract. Most parts leave it out.\n- A feature without detail pages"],
];
const version2 = (prompt: string): string => VERSION_2.reduce((t, [old, next]) => {
  // The product says this too, since milestone 3b.
  if (t.includes(next)) return t;
  if (!t.includes(old)) throw new Error(`The prompt has changed: ${old}`);
  return t.replace(old, next);
}, prompt);

type Covered = { entry: number; status: string; where?: string[]; why?: string };
type Proposal = ShapeResult & { coverage?: Covered[] };

const text = { type: "string" };
const object = (properties: Record<string, unknown>, optional: string[] = []): Record<string, unknown> =>
  ({ type: "object", properties, required: Object.keys(properties).filter((k) => !optional.includes(k)), additionalProperties: false });
const list = (items: unknown): unknown => ({ type: "array", items });

const shapeSchema = resultSchemas.shape as { properties: Record<string, unknown> };
const documentSchema = {
  ...shapeSchema,
  properties: {
    ...shapeSchema.properties,
    coverage: list(object({ entry: { type: "integer" }, status: { enum: ["included", "later", "dropped", "not-a-requirement"] }, where: list(text), why: text }, ["where", "why"])),
  },
};

const rulesOn = (d: Description, path: string): { id: string }[] => (path === "system.md" ? d.system.rules
  : [...d.features.filter((f) => [`features/${f.id.replaceAll(".", "/")}.md`, `features/${f.id}/feature.md`].includes(path)),
    ...d.parts.filter((x) => `parts/${x.id.replaceAll(".", "/")}/part.md` === path)].flatMap((x) => x.rules));

/** What is wrong with a coverage list, and what is wrong with the pages. */
const judgeDocument = (p: Proposal): string[] => {
  const coverage = p.coverage ?? [];
  const checked = checkProposal({}, { files: p.files, questions: p.questions });
  const d = checked.ok ? checked.value : null;
  const known = d === null ? null : new Set([
    ...d.features.flatMap((f) => f.behaviours.map((b) => b.id)),
    ...p.files.flatMap((f) => rulesOn(d, f.path).map((r) => `${f.path}#${r.id}`)),
  ]);
  return [
    ...ENTRIES.flatMap((_, i) => {
      const n = coverage.filter((c) => c.entry === i + 1).length;
      return n === 1 ? [] : [`Entry ${i + 1} is listed ${n} times`];
    }),
    ...coverage.filter((c) => c.status === "not-a-requirement" && !NOT_REQUIRED.includes(c.entry)).map((c) => `Entry ${c.entry} is a requirement`),
    ...coverage.filter((c) => c.status !== "included" && (c.why ?? "") === "").map((c) => `Entry ${c.entry} has no reason`),
    ...coverage.filter((c) => c.status === "included").flatMap((c) => ((c.where ?? []).length === 0 ? [`Entry ${c.entry} says nothing under where`]
      : (c.where ?? []).filter((w) => known !== null && !known.has(w)).map((w) => `Entry ${c.entry} names ${w}, which does not exist`))),
    ...(checked.ok ? [] : checked.problems.map((x) => `Page problem, ${x.where}: ${x.what}`)),
  ];
};

// ---------------------------------------------------------------- a question about a proposal
const QUESTION = "Why does the service keep the data, and not the command line tool?";

const questionPrompt = (p: ShapeResult): string => `A person must decide about the proposal below, and asks you a question. Answer only from the request, the proposal and the files of the project. If they do not say it, say so. Do not change the proposal, and do not promise a change. When the person should request a change, say that they can press "Request changes". Use at most 120 words, common words and no idioms.

## Request

${quoted(`${REQUEST}\n\n${ENTRIES.join("\n\n")}`)}

## The proposal

${p.files.map((f) => pageOf([f.path, f.text])).join("\n\n")}

${p.questions.length === 0 ? "" : `### Questions of the proposal\n\n${p.questions.map((q) => `- ${q.text} Choices: ${q.options.join(", ")}. Recommended: ${q.recommendation}`).join("\n")}\n`}
## The question of the person

${quoted(QUESTION)}
`;

// ---------------------------------------------------------------- the guide
const step = object({ text, run: text, expect: text, stays: { const: true }, person: { const: true } }, ["run", "expect", "stays", "person"]);
const guideSchema = object({
  title: text, intro: text, start: list(step), test: list(step), stop: list(step),
  configure: list(object({ variable: text, meaning: text, without: text })), problems: list(object({ see: text, do: text })),
});

const guidePrompt = (notes: string[]): string => `All tasks of this product are built and tested. Write the guide for a person who has never seen it, and who has a clean copy of the project. Read the code, and do not guess.

- \`start\`: everything from the clean copy to the running product, also the installation of packages.
- \`test\`: how the person sees that it works, with a real example.
- \`stop\`: how to end it.

Each command runs in the folder of the project, in a new shell, on one line, and must work without an answer from the keyboard. \`expect\` is a short text that the command prints each time, without a time, a path or a random number. Set \`stays\` for a command that keeps running. Set \`person\` only when a person must do the step, such as pressing Ctrl+C or typing a password. A program runs every other step after you, in this order.

## The overview

${pageOf(["system.md", notesFiles["system.md"]!])}

The other pages of the description are in maket/description.

## Temporary solutions in use

- Notes are stored in memory. Notes are lost when the service stops.
${notes.length === 0 ? "" : `
## Why earlier attempts failed

${notes.map((n) => `- ${n}`).join("\n")}
`}`;

// ---------------------------------------------------------------- one start
type Start = { role: SessionRequest["role"]; schema: unknown; prompt: string; budget: number; canWrite?: boolean; model?: string; after(result: unknown, cwd: string): void };
const [name = "", more] = process.argv.slice(2);
const cwd = mkdtempSync(join(home, `${name}-`));

const latestProposal = (): Proposal => {
  const file = join(home, "proposal.json");
  if (!existsSync(file)) throw new Error("Run `document` first.");
  return JSON.parse(readFileSync(file, "utf8")) as Proposal;
};

/** A clean copy of the example, with its description. */
const copyExample = (): void => {
  cpSync(join(repository, "examples/notes/files"), cwd, { recursive: true });
  for (const [path, content] of Object.entries(notesFiles)) {
    const file = join(cwd, "maket/description", path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
};

const showDocument = (p: Proposal): void => {
  for (const c of p.coverage ?? []) console.log(`${c.entry}. ${c.status} ${(c.where ?? []).join(", ")} ${c.why ?? ""}`);
  const problems = judgeDocument(p);
  console.log(problems.length === 0 ? "No problems." : problems.join("\n"));
};

const starts: Record<string, () => Start> = {
  document: () => ({
    role: "shape", schema: documentSchema, budget: BUDGET_USD,
    prompt: version2(`${shapePrompt({ request: REQUEST, files: {}, notes: [], latest: null, source: null })}\n${COVERAGE}`),
    after: (result) => {
      const p = result as Proposal;
      writeFileSync(join(home, "proposal.json"), JSON.stringify(p));
      showDocument(p);
    },
  }),
  question: () => ({
    role: "review", schema: object({ answer: text }), budget: BUDGET_USD, prompt: questionPrompt(latestProposal()),
    after: (result) => {
      const { answer } = result as { answer: string };
      console.log(`${answer}\n\n${answer.split(/\s+/).length} words`);
    },
  }),
  guide: () => {
    copyExample();
    return {
      role: "review", schema: guideSchema, budget: BUDGET_USD,
      prompt: guidePrompt(more === undefined ? [] : (JSON.parse(readFileSync(more, "utf8")) as string[])),
      after: (result) => { console.log(JSON.stringify(result, null, 1)); },
    };
  },
  // The guide is written without a shell, so the lines of all four tools come from a small session of their own.
  tools: () => {
    copyExample();
    return {
      role: "build", schema: object({ done: { type: "boolean" } }), budget: 0.1, canWrite: true, model: "haiku",
      prompt: "Use each of these tools exactly once, in this order: Glob for `**/*.ts`, Grep for `NOTES_PORT` in the folder `service`, Read for `service/src/main.ts`, Bash for `ls service/src`. Then return done.",
      after: () => {},
    };
  },
};

if (name === "judge") {
  showDocument(latestProposal());
  process.exit(0);
}
const chosen = starts[name]?.();
if (chosen === undefined) {
  console.error(`Usage: node guide.ts <${Object.keys(starts).join(" | ")}> [reasons.json]`);
  process.exit(1);
}
if (spent() > MOST_USD) throw new Error(`The experiments have used ${spent().toFixed(2)} dollars. No more starts.`);

const settings: ClaudeCodeSettings = {
  program: null, sandbox: true, tools: [], hosts: [], models: chosen.model === undefined ? {} : { [chosen.role]: chosen.model }, apiKey: false, traceUrl: null,
};
const args = argumentsFor({
  id: `${name}:1`, role: chosen.role, task: null, attempt: 1, cwd, prompt: "", resultSchema: chosen.schema, canWrite: chosen.canWrite ?? false, timeLimitMs: 0, budgetUsd: chosen.budget,
}, settings, { id: randomUUID(), isNew: true });

writeFileSync(join(cwd, "..", `${name}-prompt.txt`), chosen.prompt);
const began = Date.now();
const child = spawn("claude", args, { cwd, env: environmentFor(process.env, settings, {}), stdio: ["pipe", "pipe", "pipe"] });
let [out, stderr] = ["", ""];
child.stdout.setEncoding("utf8").on("data", (t: string) => { out += t; });
child.stderr.setEncoding("utf8").on("data", (t: string) => { stderr += t; });
child.stdin.end(chosen.prompt);
child.on("close", (exit) => {
  const runs = readdirSync(home).filter((f) => f.startsWith(`${name}-output-`)).length + 1;
  const outputFile = join(home, `${name}-output-${runs}.jsonl`);
  writeFileSync(outputFile, out);
  const lines = out.split("\n").flatMap((l): Record<string, unknown>[] => { try { return [JSON.parse(l) as Record<string, unknown>]; } catch { return []; } });
  const result = lines.findLast((l) => l["type"] === "result");
  const cost = result?.["total_cost_usd"];
  // The cost of a session without a result is not known, so its whole budget counts.
  writeFileSync(sumFile, JSON.stringify(spent() + (typeof cost === "number" ? cost : chosen.budget)));
  console.log(`${name}: exit ${exit}, ${((Date.now() - began) / 1000).toFixed(0)} seconds, cost ${typeof cost === "number" ? cost.toFixed(4) : "not known"}, sum ${spent().toFixed(4)}`);
  console.log(`models: ${Object.keys((result?.["modelUsage"] ?? {}) as object).join(", ")}, turns: ${String(result?.["num_turns"])}, ${String(result?.["subtype"])}, output: ${outputFile}, folder: ${cwd}`);
  if (stderr !== "") console.log(`stderr: ${stderr.slice(0, 1000)}`);
  if (result?.["structured_output"] === undefined) console.log("No result.");
  else chosen.after(result["structured_output"], cwd);
});
