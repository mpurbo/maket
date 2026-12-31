import { posix } from "node:path";
import { checkDescription, checkForm, parseDescription } from "@maket/description";
import type { Description, Files, Problem, Question, Result, ShapeResult } from "@maket/contracts";
import { INSTRUCTIONS } from "./templates.ts";

/** The description after a proposal. Pages that it does not name stay. An empty text removes a page. */
export const withProposal = (files: Files, proposal: ShapeResult): Files => {
  const given = Object.fromEntries(proposal.files.map((f) => [f.path, f.text]));
  return Object.fromEntries(Object.entries({ ...files, ...given }).filter(([, text]) => text !== ""));
};

/** The folder of the guide, which Maket writes itself. */
const GUIDE_FOLDER = "guide/";
export const withoutGuide = (files: Files): Files => Object.fromEntries(Object.entries(files).filter(([path]) => !path.startsWith(GUIDE_FOLDER)));

const isOutside = (path: string): boolean => path === "" || posix.isAbsolute(path) || posix.normalize(path) !== path || path.startsWith("..");

export const isEmpty = (text: string | undefined): boolean => text === undefined || text.trim() === "";

const checkQuestions = (questions: Question[]): Problem[] => questions.flatMap((q, i) => {
  const wrong = [
    ...(questions.findIndex((other) => other.id === q.id) < i ? ["Two questions have this id"] : []),
    ...(q.options.length === 0 ? ["The question has no options"] : []),
    ...(q.options.includes(q.recommendation) ? [] : ["The recommendation is not one of the options"]),
    ...q.options.filter((_, n) => isEmpty(q.effects?.[n])).map((o) => `The choice "${o}" has no effect`),
    ...((q.effects ?? []).length > q.options.length ? ["The question has more effects than options"] : []),
  ];
  return wrong.map((what) => ({ where: `question ${q.id}`, what }));
});

const keyOf = (p: Problem): string => `${p.where}: ${p.what}`;

/** The form problems that a proposal is responsible for: those on a page that it changes, and those that main does not have. */
const formProblems = (main: Files, next: Files, d: Description): Problem[] => {
  const before = parseDescription(main);
  const known = before.ok ? new Set(checkForm(main, before.value).problems.map(keyOf)) : null;
  return checkForm(next, d, INSTRUCTIONS).problems.filter((p) => main[p.where] !== next[p.where] || (known !== null && !known.has(keyOf(p))));
};

/** Reads and checks what a proposal leads to. */
export const checkProposal = (files: Files, proposal: ShapeResult): Result<Description> => {
  const outside = proposal.files.filter((f) => isOutside(f.path)).map((f) => ({ where: f.path, what: "The page is not inside the description" }));
  const guide = proposal.files.filter((f) => f.path.startsWith(GUIDE_FOLDER)).map((f) => ({ where: f.path, what: "Maket writes the guide after the build. Leave this file out" }));
  const next = withProposal(files, { ...proposal, files: proposal.files.filter((f) => !isOutside(f.path) && !f.path.startsWith(GUIDE_FOLDER)) });
  const parsed = parseDescription(next);
  const problems = [
    ...outside, ...guide, ...checkQuestions(proposal.questions),
    ...(parsed.ok ? [...checkDescription(parsed.value), ...formProblems(files, next, parsed.value)] : parsed.problems),
  ];
  return parsed.ok && problems.length === 0 ? parsed : { ok: false, problems };
};

/** The ids of the behaviours that are new, or whose text or part changed. */
export const newBehaviours = (before: Description | null, after: Description): string[] => {
  const known = new Map((before?.features ?? []).flatMap((f) => f.behaviours).map((b) => [b.id, b]));
  return after.features.flatMap((f) => f.behaviours)
    .filter((b) => known.get(b.id)?.text !== b.text || known.get(b.id)?.part !== b.part)
    .map((b) => b.id);
};
