import { commandLine, GUIDE_CHAPTERS, GUIDE_WARNING } from "@maket/contracts";
import type { Dashboard, GuidePage, GuideResult, GuideStep, GuideView } from "@maket/contracts";
import { listed } from "./coverage.ts";
import type { DashboardInput } from "./dashboard.ts";

// The module that writes the file has the same path, but this one may not import it.
const FILE = "maket/description/guide/guide.md";

type Numbered = GuideStep & { number: number; title: string };

/** All steps with the title of their chapter, and the numbers that a person sees. */
export const stepsOf = (guide: GuideResult): Numbered[] => GUIDE_CHAPTERS.flatMap(({ key, title }) => guide[key].map((s) => ({ ...s, title }))).map((s, i) => ({ ...s, number: i + 1 }));

const stateOf = ({ checked }: GuidePage): GuideView["state"] => (checked?.passed === true ? "Checked" : "Not checked");

/** The steps before the one that failed showed what the guide says. */
const lookOf = ({ checked }: GuidePage, { number, person }: Numbered): GuideView["chapters"][number]["steps"][number]["look"] => {
  if (person === true) return "Only a person can do this";
  return checked !== null && (checked.passed || (checked.step !== null && number < checked.step)) ? "Checked" : "Not checked";
};

/** Numbers as a person says them, such as "step 1", "steps 1 to 3" or "steps 1, 2 and 4". */
const stepsText = (numbers: number[]): string => {
  const isRow = numbers.length > 2 && numbers.every((n, i) => n === numbers[0]! + i);
  return `step${numbers.length === 1 ? "" : "s"} ${isRow ? `${numbers[0]} to ${numbers.at(-1)}` : listed(numbers)}`;
};

/** A time as the clock of this computer shows it. The person who reads it sits at the same one. */
const timeText = (at: string): string => {
  const date = new Date(at);
  return `${date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })} at ${date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
};

const noteOf = ({ checked }: GuidePage, steps: Numbered[]): string => {
  if (checked === null) return "This guide was not checked.";
  if (!checked.passed) return `This guide was not checked. ${checked.step === null ? "" : `Step ${checked.step} failed: `}${checked.saw}`;
  const [people, ran] = [steps.filter((s) => s.person === true), steps.filter((s) => s.person !== true)].map((list) => list.map((s) => s.number)) as [number[], number[]];
  const needs = people.length === 0 ? "" : ` ${stepsText(people).replace("s", "S")} need${people.length === 1 ? "s" : ""} a person.`;
  return `Maket ran ${stepsText(ran)} on a clean copy of the project on ${timeText(checked.at)}, and saw what the guide says.${needs}`;
};

/** The guide of the description that is shown, or null when it has none. */
export const guideView = ({ shown, project }: Pick<DashboardInput, "shown" | "project">): GuideView | null => {
  const { guide } = shown;
  if (guide === undefined) return null;
  const all = stepsOf(guide);
  return {
    kind: "Guide", title: guide.title, project: shown.system.title, intro: guide.intro, warning: guide.warning ? GUIDE_WARNING : null, state: stateOf(guide), note: noteOf(guide, all),
    folder: commandLine("cd", project), file: FILE,
    chapters: GUIDE_CHAPTERS.map(({ title }) => ({
      title, steps: all.filter((s) => s.title === title).map((s) => ({ number: s.number, text: s.text, run: s.run ?? null, expect: s.expect ?? null, stays: s.stays === true, look: lookOf(guide, s) })),
    })).filter((c) => c.steps.length > 0),
    configure: guide.configure, problems: guide.problems, temporary: guide.temporary,
  };
};

/** What the dashboard says about the guide. */
export const guideLine = ({ guide }: DashboardInput["shown"]): Dashboard["guide"] => (guide === undefined ? null : { title: guide.title, state: stateOf(guide), file: FILE });
