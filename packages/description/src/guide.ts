import { stringify } from "yaml";
import { GUIDE_CHAPTERS, GUIDE_WARNING } from "@maket/contracts";
import type { GuideCheck, GuidePage, GuideResult, GuideStep, Problem } from "@maket/contracts";
import { cell } from "./coverage.ts";

/** The path of the guide below maket/description. */
export const GUIDE = "guide/guide.md";

type Numbered = GuideStep & { number: number };

/** All steps, with the numbers that a person sees. */
export const guideSteps = (g: GuideResult): Numbered[] => GUIDE_CHAPTERS.flatMap(({ key }) => g[key]).map((s, i) => ({ ...s, number: i + 1 }));

const isEmpty = (text: string | undefined): boolean => text === undefined || text.trim() === "";

/** The folder of a person, at the beginning of a path. An address can hold the same words. */
const HOME = /(^|[\s"'=:(])\/(Users|home)\/[^\s/"']/;

const problemsIn = ({ run, expect, stays, person }: GuideStep): string[] => {
  if (isEmpty(run)) return person === true ? [] : ["The step has no command, and does not say that a person does it"];
  return [
    ...(stays === true && person !== true && isEmpty(expect) ? ["A command that keeps running needs a text under expect, which says that it is ready"] : []),
    ...(/[\r\n]/.test(run!.trim()) ? ["The command has more than one line"] : []),
    ...(HOME.test(run!) ? ["The command names a home folder, which does not exist on another computer"] : []),
  ];
};

/** What is wrong with a guide before any command runs. */
export const checkGuide = (g: GuideResult): Problem[] => {
  const steps = guideSteps(g);
  return [
    ...steps.flatMap((s) => problemsIn(s).map((what) => ({ where: `guide, step ${s.number}`, what }))),
    ...(steps.some((s) => s.person !== true && !isEmpty(s.run)) || steps.some((s) => problemsIn(s).length > 0) ? [] : [{ where: "guide", what: "No step has a command that Maket can run" }]),
  ];
};

/** A block of code whose text can't end it. `by` moves it below a step. */
const block = (text: string, by = "", language = ""): string => {
  const fence = "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map(([ticks]) => ticks.length + 1)));
  return [`${fence}${language}`, ...text.trimEnd().split(/\r?\n/), fence].map((line) => `${by}${line}`.trimEnd()).join("\n");
};

/** What stands first in a guide that Maket could not follow. */
const notChecked = (checked: GuideCheck | null): string[] => {
  if (checked?.passed === true) return [];
  if (checked === null) return ["This guide was not checked."];
  const { step, saw } = checked;
  if (step === null) return [`This guide was not checked. ${saw}`];
  return saw.trim().includes("\n") ? [`This guide was not checked. Step ${step} failed:`, block(saw)] : [`This guide was not checked. Step ${step} failed: ${saw}`];
};

const stepText = ({ number, text, run, expect, stays, person }: Numbered): string => {
  const by = " ".repeat(`${number}. `.length);
  return [
    `${number}. ${text.trim().split(/\r?\n/).join(`\n${by}`)}`,
    ...(run === undefined ? [] : [block(run, by, "sh")]),
    ...(expect === undefined ? [] : [`${by}You should see:`, block(expect, by)]),
    ...(stays === true ? [`${by}This command keeps running. Leave its terminal window open, and use a second one for the next steps.`] : []),
    ...(person === true ? [`${by}Only a person can do this. Maket has not checked it.`] : []),
  ].join("\n\n");
};

const table = (head: string[], rows: string[][]): string => [head, head.map(() => "---"), ...rows.map((row) => row.map(cell))].map((row) => `| ${row.join(" | ")} |`).join("\n");

/** A chapter, or nothing when it has no content. */
const chapter = (title: string, texts: string[]): string[] => (texts.length === 0 ? [] : [`## ${title}`, ...texts]);

/** The text of the guide. The header holds everything, and only the header is read again. Below it stands the same for a person who opens the file in an editor. */
export const guideText = (g: GuidePage): string => {
  // Each text is quoted and stays on one line, so that nothing in it can end the header or become another value.
  const header = stringify(g, { defaultStringType: "QUOTE_DOUBLE", defaultKeyType: "PLAIN", lineWidth: 0, doubleQuotedMinMultiLineLength: Infinity });
  const steps = guideSteps(g);
  const starts = GUIDE_CHAPTERS.map((_, i) => GUIDE_CHAPTERS.slice(0, i).reduce((n, { key }) => n + g[key].length, 0));
  return `---\n${header}---\n\n${[
    `# ${g.title}`,
    ...(g.warning ? [`> ${GUIDE_WARNING}`] : []),
    ...notChecked(g.checked),
    g.intro,
    "Run every command in the folder of the project.",
    ...GUIDE_CHAPTERS.flatMap(({ key, title }, i) => chapter(title, steps.slice(starts[i], starts[i]! + g[key].length).map(stepText))),
    ...chapter("Configure", g.configure.length === 0 ? [] : [table(["Variable", "Meaning", "Without it"], g.configure.map((c) => [c.variable, c.meaning, c.without]))]),
    ...chapter("Known problems", g.problems.length === 0 ? [] : [table(["What you see", "What to do"], g.problems.map((p) => [p.see, p.do]))]),
    ...chapter("Temporary solutions in use", g.temporary.length === 0 ? [] : ["Maket adds this list. These work now, and must be replaced later.",
      g.temporary.map((t) => `- ${[t.title, ...(t.effect === null ? [] : [`Effect: ${t.effect}`]), `To replace it: ${t.todo}`].map((text) => text.replace(/\s+/g, " ").trim()).join("\n  - ")}`).join("\n")]),
  ].join("\n\n")}\n`;
};
