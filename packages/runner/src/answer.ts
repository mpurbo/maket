import type { Files, OwnerQuestion, ShapeResult, Source } from "@maket/contracts";
import { coverageOf, descriptionSection, entriesOf, pageSection, paragraphs } from "./prompts.ts";

// The first paragraph comes from the experiment in docs/experiments/guide.md.

/** The words of a person as a quotation, so that a heading in them can't be taken for one of the prompt. */
const quoted = (text: string): string => text.trim().split(/\r?\n/).map((line) => `> ${line}`.trimEnd()).join("\n");

const questionsOf = ({ questions }: ShapeResult): string => (questions.length === 0 ? ""
  : `### Questions of the proposal\n\n${questions.map((q) => `- ${q.text} Choices: ${q.options.join(", ")}. Recommended: ${q.recommendation}`).join("\n")}`);

/** The document belongs to the request, so the agent may answer from it. */
const sourceOf = (source: Source | null): string => (source === null ? "" : `The request has the source document ${source.name}. Each entry has a number:\n\n${quoted(entriesOf(source))}`);

/** `files` is the description without the proposal. `earlier` holds the questions of the request that were answered before. */
export const answerPrompt = (i: { request: string; source: Source | null; files: Files; proposal: ShapeResult; earlier: OwnerQuestion[]; question: string }): string => paragraphs(
  'A person must decide about the proposal below, and asks you a question. Answer only from the request, the proposal and the files of the project. If they do not say it, say so. Do not change the proposal, and do not promise a change. When the person should request a change, say that they can press "Request changes". Use at most 120 words, common words and no idioms.',
  `## Request\n\n${quoted(i.request)}`,
  sourceOf(i.source),
  descriptionSection(i.files, "There is no description yet."),
  ["## The proposal", ...i.proposal.files.map(pageSection), questionsOf(i.proposal), i.source === null || i.proposal.coverage === undefined ? "" : `### What the proposal does with each entry of the source document\n\n${coverageOf(i.proposal.coverage)}`].filter((p) => p !== "").join("\n\n"),
  i.earlier.length === 0 ? "" : `## Earlier questions of the person\n\n${i.earlier.map((q) => `About proposal ${q.proposal}:\n\n${quoted(q.text)}\n\nThe answer:\n\n${quoted(q.answer ?? "")}`).join("\n\n")}`,
  `## The question of the person\n\n${quoted(i.question)}`,
);
