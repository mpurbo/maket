// An experiment of milestone 4. Started by hand: node documents.ts <one | read | propose | check | diagram | judge one | judge propose>.
// With GARDENS=4 before it, the input is four times as large.
// It starts the real Claude Code and costs money. Only "judge" costs nothing. The results stand in docs/experiments/documents.md.
// "one" puts all entries into one session. "read" reads them in sections, and "propose" continues from the summaries.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { resultSchemas } from "@maket/contracts";
import type { Description, Files, Result, SessionRequest, ShapeResult, SourceEntry } from "@maket/contracts";
import { argumentsFor, environmentFor } from "../src/arguments.ts";
import type { ClaudeCodeSettings } from "../src/arguments.ts";
import { DOCUMENTS, ONLY_IN_PICTURES, PICTURES, REQUEST, TRUTH, writePictures } from "./gardens.ts";

/** For all experiments of milestone 4 together, as in swift.ts. */
const MOST_USD = 30;
const SECTION = 150;
const AT_ONCE = 4;

const home = join(realpathSync(tmpdir()), "maket-experiments");
mkdirSync(home, { recursive: true });
const sumFile = join(home, "spent-milestone-4.json");
const spent = (): number => (existsSync(sumFile) ? (JSON.parse(readFileSync(sumFile, "utf8")) as number) : 0);
const fileOf = (name: string): string => join(home, `documents-${name}${process.env["GARDENS"] ?? ""}.json`);
const read = <T>(name: string): T => JSON.parse(readFileSync(fileOf(name), "utf8")) as T;

const repository = fileURLToPath(new URL("../../..", import.meta.url));
const load = async <T>(path: string): Promise<T> => (await import(new URL(path, `file://${repository}/`).href)) as T;
const { shapePrompt } = await load<{ shapePrompt(i: { request: string; files: Files; notes: string[]; latest: null; source: null }): string }>("packages/runner/src/prompts.ts");
const { checkProposal } = await load<{ checkProposal(files: Files, p: ShapeResult): Result<Description> }>("packages/runner/src/pages.ts");
const { sourceEntries } = await load<{ sourceEntries(text: string): SourceEntry[] }>("packages/description/src/source.ts");

type Entry = SourceEntry & { file: string };
const ENTRIES: Entry[] = [
  ...Object.entries(DOCUMENTS).flatMap(([file, text]) => sourceEntries(text).map((e) => ({ ...e, file }))),
  ...Object.keys(PICTURES).map((file) => ({ file, number: 1, text: "A picture. Open the file to see it.", under: [] })),
];
const linesOf = (entries: Entry[]): string => entries.map((e, i) => {
  const [under, before] = [`${e.file}, ${e.under.join(", ")}`, i === 0 ? "" : `${entries[i - 1]!.file}, ${entries[i - 1]!.under.join(", ")}`];
  return `${under === before ? "" : `\n${under}:\n\n`}${e.number}. ${e.text}`;
}).join("\n").trim();

type Status = "included" | "later" | "dropped" | "not-a-requirement";
type Range = { file: string; from: number; to: number; status: Status; where?: string[]; why?: string };
type Proposal = ShapeResult & { coverage: Range[] };
type Section = { summary: string; now: { file: string; entry: number; why: string }[]; ranges: Range[] };

const text = { type: "string" };
const whole = { type: "integer" };
const object = (properties: Record<string, unknown>, optional: string[] = []): Record<string, unknown> =>
  ({ type: "object", properties, required: Object.keys(properties).filter((k) => !optional.includes(k)), additionalProperties: false });
const list = (items: unknown): unknown => ({ type: "array", items });
const range = object({ file: text, from: whole, to: whole, status: { enum: ["included", "later", "dropped", "not-a-requirement"] }, where: list(text), why: text }, ["where", "why"]);
const shape = resultSchemas.shape as { properties: Record<string, unknown>; required: string[] };
const proposalSchema = { ...shape, properties: { ...shape.properties, coverage: list(range) }, required: [...new Set([...shape.required, "coverage"])] };
const sectionSchema = object({ summary: text, now: list(object({ file: text, entry: whole, why: text })), ranges: list(object({ file: text, from: whole, to: whole, status: { enum: ["later", "dropped", "not-a-requirement"] }, why: text })) });

const STATUS = `- \`included\`: the proposal does what the entry asks. Name the behaviours or rules under \`where\`, such as "notes.add/3" or "system.md#no-direct-access".
- \`later\`: it is a requirement, but not part of this request.
- \`dropped\`: it is a requirement that nobody should build, for example because another entry replaces it.
- \`not-a-requirement\`: it only explains or describes.

The last three need a reason in one sentence under \`why\`, written for the person who wrote the documents. When you are not sure whether an entry is a requirement, it is one.`;

const RANGES = `In \`coverage\`, cover every entry of every file exactly once. One line covers the entries \`from\` to \`to\` of one file. Entries that stand next to each other and have the same status and the same reason belong in one line. An included entry always has a line of its own.

${STATUS}

Requirements for this request can stand in every file, also below a heading about something else. An entry near the end of a file can replace an earlier one in another file.`;

const PICTURE_RULE = "The pictures show screens. Open each one with the tool Read, and write what it shows as behaviours when the text does not say it. A picture counts as one entry with the number 1.";

const onePrompt = (): string => `${shapePrompt({ request: REQUEST, files: {}, notes: [], latest: null, source: null })}

## The source documents

Each entry has a number in its file. ${RANGES}

${PICTURE_RULE}

${linesOf(ENTRIES)}
`;

const readPrompt = (section: Entry[], headings: string): string => `An agent will propose what to build for the request below. The documents are long, so you read one section of them for this agent. You see only this section.

## Request

${REQUEST}

## What to return

- In \`now\`, every entry that the request needs, or that limits how it is built, with one sentence that says why. An entry below a heading about something else can belong here. When you are not sure, list it.
- In \`ranges\`, all other entries. One line covers the entries \`from\` to \`to\` of one file with the same status and the same reason. \`later\` is a requirement that this request does not need. \`dropped\` is a requirement that another entry replaces. \`not-a-requirement\` only explains or describes. When you are not sure whether an entry is a requirement, it is one.
- Each entry is exactly once in \`now\` or in \`ranges\`.
- In \`summary\`, at most 150 words: what this section asks for, and what it means for the structure of the complete system, such as parts, outside systems and limits. Name entries that replace others.

## All headings of the documents

${headings}

## The section

${linesOf(section)}
`;

const proposePrompt = (sections: { entries: Entry[]; result: Section }[]): string => {
  const at = (e: Entry): string => `${e.file} ${e.number}`;
  return `${shapePrompt({ request: REQUEST, files: {}, notes: [], latest: null, source: null })}

## The source documents

The documents have ${ENTRIES.length} entries. Each entry has a number in its file. Other agents have read them in sections. Below are their summaries, the entries that they found for this request, and their lines for all others. The complete sections are in the folder sources. Open one with the tool Read when you need it.

You decide. Correct a line that is wrong. ${RANGES}

${PICTURE_RULE}

${sections.map(({ entries, result }, i) => `### sources/section-${i + 1}.md, ${at(entries[0]!)} to ${at(entries.at(-1)!)}

${result.summary}

Entries for this request:

${result.now.map((n) => `- ${n.file} ${n.entry}: ${ENTRIES.find((e) => e.file === n.file && e.number === n.entry)?.text ?? "does not exist"} (${n.why})`).join("\n") || "None."}

All others:

${result.ranges.map((r) => `- ${r.file} ${r.from} to ${r.to}, ${r.status}: ${r.why ?? ""}`).join("\n")}`).join("\n\n")}

### Pictures

${Object.keys(PICTURES).map((p) => `- ${p}`).join("\n")}
`;
};

const checkPrompt = (items: { entry: Entry; range: Range }[]): string => `A proposal leaves out the entries below. Each one is marked as "dropped" or "not-a-requirement", with a reason. Name each entry whose mark is wrong: a dropped entry that no other entry replaces, or a "not-a-requirement" that asks for something. Say why in one sentence. When all are right, the list is empty.

## Request

${REQUEST}

## Entries

${items.map(({ entry, range: r }) => `- ${entry.file} ${entry.number}: ${entry.text} (${r.status}: ${r.why ?? ""})`).join("\n")}
`;

/** Each entry with the lines that cover it. */
const expand = (coverage: Range[]): Map<Entry, Range[]> => new Map(ENTRIES.map((e) => [e, coverage.filter((r) => r.file === e.file && r.from <= e.number && e.number <= r.to)]));

const judge = (p: Proposal): void => {
  const covered = expand(p.coverage);
  const [missing, twice] = [[...covered].filter(([, r]) => r.length === 0), [...covered].filter(([, r]) => r.length > 1)];
  console.log(`lines of coverage: ${p.coverage.length}, missing entries: ${missing.length}, entries twice: ${twice.length}`);
  for (const [e] of [...missing, ...twice].slice(0, 12)) console.log(`  ${e.file} ${e.number}: ${e.text}`);
  const count = (s: Status): number => [...covered.values()].filter((r) => r[0]?.status === s).length;
  console.log(`included ${count("included")}, later ${count("later")}, dropped ${count("dropped")}, not a requirement ${count("not-a-requirement")}`);
  for (const t of TRUTH) {
    const [e, r] = [...covered].find(([entry]) => entry.text === t.text)!;
    console.log(`${r[0]?.status === t.status ? "right" : "WRONG"}  ${e.file} ${e.number} should be ${t.status}, is ${r[0]?.status ?? "missing"}: ${e.text.slice(0, 70)}`);
  }
  for (const [e, r] of covered) if (["included", "dropped", "not-a-requirement"].includes(r[0]?.status ?? "") && !TRUTH.some((t) => t.text === e.text)) console.log(`other  ${e.file} ${e.number} ${r[0]!.status}: ${e.text.slice(0, 80)} [${(r[0]!.where ?? []).join(", ")} ${r[0]!.why ?? ""}]`);
  const pages = p.files.map((f) => f.text).join("\n");
  for (const only of ONLY_IN_PICTURES) console.log(`from a picture, "${only}": ${pages.includes(only)}`);
  console.log(`pages: ${p.files.map((f) => f.path).join(", ")}\npages with steps: ${p.files.filter((f) => /^(flow|steps):/m.test(f.text)).map((f) => f.path).join(", ")}`);
  const checked = checkProposal({}, { files: p.files, questions: p.questions });
  console.log(checked.ok ? "The form check finds nothing." : checked.problems.map((x) => `Page problem, ${x.where}: ${x.what}`).join("\n"));
};

const start = async <T>(o: { name: string; role: SessionRequest["role"]; prompt: string; schema: unknown; budget: number; cwd: string; canRead: boolean }): Promise<T | null> => {
  if (spent() > MOST_USD) throw new Error(`The experiments have used ${spent().toFixed(2)} dollars. No more starts.`);
  const settings: ClaudeCodeSettings = { program: null, sandbox: true, tools: [], hosts: [], models: {}, apiKey: false, traceUrl: null };
  const args = argumentsFor({
    id: `${o.name}:1`, role: o.role, task: null, attempt: 1, cwd: o.cwd, prompt: "", resultSchema: o.schema, canWrite: false, canRead: o.canRead, timeLimitMs: 0, budgetUsd: o.budget,
  }, settings, { id: randomUUID(), isNew: true });
  const began = Date.now();
  const out = await new Promise<string>((resolve) => {
    const child = spawn("claude", args, { cwd: o.cwd, env: environmentFor(process.env, settings, {}), stdio: ["pipe", "pipe", "inherit"] });
    let all = "";
    child.stdout.setEncoding("utf8").on("data", (t: string) => { all += t; });
    child.stdin.end(o.prompt);
    child.on("close", () => resolve(all));
  });
  writeFileSync(join(home, `documents-${o.name}.jsonl`), out);
  const lines = out.split("\n").flatMap((l): Record<string, unknown>[] => { try { return [JSON.parse(l) as Record<string, unknown>]; } catch { return []; } });
  const result = lines.findLast((l) => l["type"] === "result");
  const cost = typeof result?.["total_cost_usd"] === "number" ? result["total_cost_usd"] : o.budget;
  writeFileSync(sumFile, JSON.stringify(spent() + cost));
  console.log(`${o.name}: ${((Date.now() - began) / 1000).toFixed(0)} seconds, ${cost.toFixed(4)} dollars, sum ${spent().toFixed(2)}, prompt ${o.prompt.length} characters, turns ${String(result?.["num_turns"])}, ${String(result?.["subtype"])}, ${Object.keys((result?.["modelUsage"] ?? {}) as object).join(", ")}`);
  return (result?.["structured_output"] as T | undefined) ?? null;
};

const sectionsOf = (): Entry[][] => Object.keys(DOCUMENTS).flatMap((file) => {
  const own = ENTRIES.filter((e) => e.file === file);
  return Array.from({ length: Math.ceil(own.length / SECTION) }, (_, i) => own.slice(i * SECTION, (i + 1) * SECTION));
});

const [name = "", more = ""] = process.argv.slice(2);
const cwd = mkdtempSync(join(home, "documents-"));
writePictures(cwd);

if (name === "one" || name === "propose") {
  let prompt = onePrompt();
  if (name === "propose") {
    const results = read<Section[]>("read");
    const sections = sectionsOf().map((entries, i) => ({ entries, result: results[i]! }));
    mkdirSync(join(cwd, "sources"));
    sections.forEach(({ entries }, i) => { writeFileSync(join(cwd, `sources/section-${i + 1}.md`), linesOf(entries)); });
    prompt = proposePrompt(sections);
  }
  const p = await start<Proposal>({ name, role: "shape", prompt, schema: proposalSchema, budget: 8, cwd, canRead: true });
  if (p !== null) {
    writeFileSync(fileOf(name), JSON.stringify(p, null, 1));
    judge(p);
  }
} else if (name === "read") {
  const sections = sectionsOf();
  const headings = Object.keys(DOCUMENTS).map((file) => `- ${file}: ${[...new Set(ENTRIES.filter((e) => e.file === file).map((e) => e.under.at(-1) ?? ""))].join(", ")}`).join("\n");
  const results: (Section | null)[] = sections.map(() => null);
  const waiting = sections.map((_, i) => i);
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let i = waiting.shift(); i !== undefined; i = waiting.shift()) {
      results[i] = await start<Section>({ name: `read-${i + 1}`, role: "read", prompt: readPrompt(sections[i]!, headings), schema: sectionSchema, budget: 0.6, cwd, canRead: false });
    }
  }));
  writeFileSync(fileOf("read"), JSON.stringify(results, null, 1));
  const found = results.flatMap((r) => r?.now ?? []);
  console.log(`${sections.length} sections, ${results.filter((r) => r === null).length} without a result, ${found.length} entries found for the request`);
  for (const t of TRUTH.filter((x) => x.status === "included")) {
    const e = ENTRIES.find((x) => x.text === t.text)!;
    console.log(`${found.some((n) => n.file === e.file && n.entry === e.number) ? "found" : "NOT FOUND"}  ${e.file} ${e.number}: ${e.text.slice(0, 80)}`);
  }
} else if (name === "check") {
  // Three marks are made wrong on purpose. The agent must find them, and nothing else.
  const covered = [...expand(read<Proposal>(more || "one").coverage)].flatMap(([entry, r]) => (["dropped", "not-a-requirement"].includes(r[0]?.status ?? "") ? [{ entry, range: r[0]! }] : []));
  const wrong = [["The data of water is saved every night.", "It describes how the system runs."], ["The service removes the place from pictures in photos.", "It explains how pictures work."], ["A member can report an entry in messages that is not polite.", "Another entry replaces it."]]
    .flatMap(([t, why]) => ENTRIES.filter((e) => e.text === t).map((entry) => ({ entry, range: { file: entry.file, from: entry.number, to: entry.number, status: (why!.startsWith("Another") ? "dropped" : "not-a-requirement") as Status, why: why! } })));
  const items = [...covered, ...wrong].sort((a, b) => a.entry.file.localeCompare(b.entry.file) || a.entry.number - b.entry.number);
  console.log(`${items.length} entries, ${wrong.length} are wrong on purpose: ${wrong.map((w) => `${w.entry.file} ${w.entry.number}`).join(", ")}`);
  console.log(JSON.stringify(await start({ name: "check", role: "read", prompt: checkPrompt(items), schema: object({ wrong: list(object({ file: text, entry: whole, why: text })) }), budget: 1, cwd, canRead: false }), null, 1));
} else if (name === "diagram") {
  const steps = ["The member opens the reservation in the app.", "The app sends the reservation to the service.", "The service looks for the next free day.", "The service asks the gate for a code.", "The gate answers with a code.", "The service saves the code and sends it to the app.", "The app shows the code to the member."];
  const pages = {
    "features/gate/list.md": `# Open the gate\n\nA member gets a code for the gate.\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`,
    "features/gate/prose.md": `# Reserve the tool shed\n\n${steps.join(" ").replaceAll("gate", "shed")}`,
    "features/gate/short.md": `# Close the gate\n\n1. The member presses "Close" in the app.\n2. The app tells the service.\n3. The service closes the gate.`,
    "features/gate/rules.md": "# Rules of the gate\n\nA code is valid for one day. A code has six digits. Only members get a code. The service forgets a code after a week. An organiser can see all codes. A code works for one gate. A member has one code at a time.",
  };
  const prompt = `Below are pages of a description. Some of them have a diagram, which is then named below the page. Name each page that describes more than five steps that happen one after the other, and that has no diagram. A list of rules is not a list of steps. When there is none, the list is empty.\n\n${Object.entries(pages).map(([path, page]) => `## Page ${path}\n\n${page}\n\nDiagram: none`).join("\n\n")}\n`;
  console.log(JSON.stringify(await start({ name: "diagram", role: "read", prompt, schema: object({ missing: list(object({ page: text, why: text })) }), budget: 0.5, cwd, canRead: false }), null, 1));
} else if (name === "judge") {
  judge(read<Proposal>(more));
} else {
  console.error("Usage: node documents.ts <one | read | propose | check [one | propose] | diagram | judge <one | propose>>");
  process.exit(1);
}
