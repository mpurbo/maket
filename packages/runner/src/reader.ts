import type { ContractPage, Description, FeaturePage, FlowStep, PartPage, SequenceStep, Steps } from "@maket/contracts";
import { featurePath, partPath } from "@maket/description";

// The prompt and the questions come from the experiment in docs/experiments/reader.md.

const QUESTIONS = {
  "Overview": ["What does the system do, and for whom?", "What happens from the start to the end, and who does each step?"],
  "Feature": ["Who uses this feature, and what do they get?", "What happens, step by step, and who does each step?", "What happens when something goes wrong?"],
  // The detail pages answer the other questions.
  "Feature with detail pages": ["Who uses this feature, and what do they get?"],
  "Contract": ["What does the user of the contract send, and what comes back?", "What comes back when something wrong is sent?"],
  "Part": ["What does this part do?", "Which other parts does it work with?"],
  "Decision": [],
};
export type PlainPage = { kind: keyof typeof QUESTIONS; text: string };
export type ReaderPage = PlainPage & { path: string };

const paragraphs = (...parts: string[]): string => parts.map((p) => p.trim()).filter((p) => p !== "").join("\n\n");
const list = (label: string, items: string[]): string => (items.length === 0 ? "" : `${label}:\n\n${items.join("\n")}`);
const orNothing = (items: string[]): string => (items.length === 0 ? "nothing" : items.join(", "));

/** The title of a part. A name that is no part, such as "You", stays as it is. */
const partTitle = (d: Description, id: string): string => d.parts.find((p) => p.id === id)?.title ?? id;

/** Only steps with an arrow have a number, as in the diagram. */
const sequenceLines = (steps: SequenceStep[], titleOf: (id: string) => string): string[] => {
  const arrows = steps.filter((s) => s.back === undefined).map((s) => s.id);
  return steps.map(({ id, text, from = "", to = "", back }) => {
    if (back !== undefined) return `- ${text} (Back to step ${arrows.indexOf(back) + 1})`;
    return `${arrows.indexOf(id) + 1}. ${text} (${from === to ? titleOf(from) : `${titleOf(from)} to ${titleOf(to)}`})`;
  });
};

const flowLines = (steps: FlowStep[]): string[] => steps.map((s, i) => {
  const numberOf = (id: string | undefined): number => (id === undefined ? i + 2 : steps.findIndex((other) => other.id === id) + 1);
  const after = s.end !== undefined ? ` (End: ${s.end})`
    : s.no !== undefined ? ` (Yes: step ${numberOf(s.yes)}. No: step ${numberOf(s.no)}.)`
      : numberOf(s.next) !== i + 2 ? ` (Next: step ${numberOf(s.next)})` : "";
  return `${i + 1}. ${s.text}${after}`;
});

const stepsText = (d: Description, steps: Steps | undefined): string => (steps === undefined ? ""
  : list("Steps", steps.diagram === "sequence" ? sequenceLines(steps.list, (id) => partTitle(d, id)) : flowLines(steps.list)));

const featureText = (d: Description, f: FeaturePage, details: FeaturePage[]): string => paragraphs(
  `# ${f.title}`, f.body, stepsText(d, f.steps),
  list("Behaviours", f.behaviours.map((b) => `- ${b.text} (${b.parts.length === 0 ? "All parts together" : b.parts.map((id) => partTitle(d, id)).join(" and ")})`)),
  list("Detail pages", details.map((p) => `- ${p.title}`)),
);

const contractText = (d: Description, c: ContractPage): string => paragraphs(
  `# ${c.title}`,
  `Provider: ${c.producer === null ? "another system" : partTitle(d, c.producer)}\nUsers: ${orNothing(c.consumers.map((id) => partTitle(d, id)))}`,
  c.body, stepsText(d, c.steps),
  list("Examples", c.examples.map((e) => `- ${e.name}: \`${JSON.stringify(e.value)}\``)),
);

const partText = (d: Description, p: PartPage): string => {
  const provided = d.contracts.filter((c) => c.producer === p.id).map((c) => (c.consumers.length === 0 ? c.title : `${c.title} to ${c.consumers.map((id) => partTitle(d, id)).join(" and ")}`));
  const used = d.contracts.filter((c) => c.consumers.includes(p.id)).map((c) => `${c.title} of ${c.producer === null ? "another system" : partTitle(d, c.producer)}`);
  return paragraphs(`# ${p.title}`, p.body, `Provides: ${orNothing(provided)}\nUses: ${orNothing([...used, ...p.uses.map((id) => `code of ${partTitle(d, id)}`)])}`);
};

/** A changed page as a person sees it, without its header. Null for a file that is not a page. */
export const plainPage = (d: Description, path: string): PlainPage | null => {
  if (path === "system.md") return { kind: "Overview", text: paragraphs(`# ${d.system.title}`, d.system.purpose, d.system.body) };
  const feature = d.features.find((f) => featurePath(f) === path);
  if (feature !== undefined) {
    const details = d.features.filter((f) => f.parent === feature.id);
    return { kind: details.length === 0 ? "Feature" : "Feature with detail pages", text: featureText(d, feature, details) };
  }
  const contract = d.contracts.find((c) => `contracts/${c.id}/contract.md` === path);
  if (contract !== undefined) return { kind: "Contract", text: contractText(d, contract) };
  const part = d.parts.find((p) => partPath(d, p) === path);
  if (part !== undefined) return { kind: "Part", text: partText(d, part) };
  const decision = d.decisions.find((p) => `decisions/${p.id}.md` === path);
  return decision === undefined ? null : { kind: "Decision", text: paragraphs(`# ${decision.title}`, decision.body) };
};

/** Each page is a quotation, so that its headings can't be taken for those of the prompt. */
const pageSection = ({ path, kind, text }: ReaderPage): string => paragraphs(
  `# Page ${path} (${kind})`,
  list("Questions", QUESTIONS[kind].map((q) => `- ${q}`)),
  "The page:",
  text.split("\n").map((line) => `> ${line}`.trimEnd()).join("\n"),
);

export const readPrompt = (pages: ReaderPage[]): string => `You are an engineer. English is your second language. You know the usual words of software engineering, such as HTTP status codes, ids, branches and tests. You have never seen this project.

Read the pages below and answer the questions about each one, only from what the pages say. If the pages do not say it, the answer is null.

Then go through the pages again, sentence by sentence, also the labels. List every sentence, copied exactly, for which one of these is true, and say what you did not understand. List it also when you can guess what it means, because only the listed sentences are corrected:

- It uses a word in a meaning that belongs to this project, and the pages do not explain it. A name for a part of the system is clear when the pages show what that part does.
- You can't say who or what acts, or what exactly is done.
- You had to read it twice.

Do not list a sentence only because you would write it differently, or because you would like to know more details. When everything is clear, the list is empty.

${pages.map(pageSection).join("\n\n")}
`;
