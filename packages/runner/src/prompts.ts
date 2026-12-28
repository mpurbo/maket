import type { Description, Files, ShapeResult, StandIn, Task } from "@maket/contracts";
import { rulesFor } from "@maket/description";
import { buildContext, MAX_STEPS } from "@maket/planning";

const paragraphs = (...parts: string[]): string => `${parts.filter((p) => p !== "").join("\n\n")}\n`;
const list = (items: string[]): string => items.map((i) => `- ${i}`).join("\n");

const notesSection = (heading: string, notes: string[], rule?: string): string =>
  (notes.length === 0 ? "" : [`## ${heading}`, ...(rule === undefined ? [] : [rule]), list(notes)].join("\n\n"));

const page = ([path, text]: [string, string]): string => `### ${path}\n\n\`\`\`\`\n${text.trimEnd()}\n\`\`\`\``;

/** The pages of a proposal that is not part of the description, and its questions with the ids that the agent must use again. */
const latestSection = (p: ShapeResult | null): string => (p === null ? "" : [
  "## The latest proposal",
  ...p.files.map(({ path, text }) => (text === "" ? `### ${path}\n\nThis page is removed.` : page([path, text]))),
  ...(p.questions.length === 0 ? [] : [`### Questions of the latest proposal\n\n${list(p.questions.map((q) => `[${q.id}] ${q.text} Choices: ${q.options.join(", ")}`))}\n\nA question that is asked again keeps its id.`]),
].join("\n\n"));

export const shapePrompt = (i: { request: string; files: Files; notes: string[]; latest: ShapeResult | null }): string => paragraphs(
  "Change the description of this system so that it covers the request below. The description says what the system is and does. You write no code.",
  `## Request\n\n${i.request}`,
  notesSection("Answers of the owner, and problems of the last attempt", i.notes, "Requested changes add to the request. They replace a part of it only when their text says so."),
  `## The description now\n\n${Object.keys(i.files).length === 0 ? "There is no description yet. Write all pages." : Object.entries(i.files).map(page).join("\n\n")}`,
  latestSection(i.latest),
  `## What to return

- In \`files\`, only the pages that are new or changed, each with its complete text. The path starts below maket/description. An empty text removes the page.
- In \`questions\`, only choices that are costly to undo and that the owner has not answered yet. Each has at least two options, and the recommendation is one of them.
- Each option of a question has an effect in \`effects\`, in the same order: one sentence that says what the person gets or loses.
- Write the proposal for the answers of the owner. Where a question is open, write it for the answer that you recommend. A later answer replaces an earlier one.
- The latest proposal is not part of the description yet. Return every page that differs from the description now, not only what differs from the latest proposal.`,
  `## Pages

- \`system.md\`: title, purpose, rules, risks (area and paths) and end_to_end (paths, tests, commands).
- \`features/<feature>/feature.md\` and \`features/<feature>/<detail>.md\`: title, contracts, rules and behaviours. A behaviour has an id, a part and one sentence that a test can prove. The part is null when only an end-to-end test can prove it.
- \`parts/<part>/part.md\`: title, stack, paths, tests, uses, commands (test, check) and rules.
- \`contracts/<contract>/contract.md\`: title, producer, consumers and stability, with \`schema.json\` and \`examples/<name>.json\` beside it.
- \`decisions/<id>.md\`: title, and the reason as text.

Each page starts with these fields as YAML between two lines of ---. A test command writes a JUnit report to the file named in $MAKET_REPORT. Maket runs the test command of every part after each merge. For a part that has no files yet it must succeed without tests.`,
);

export const planPrompt = (i: { description: Description; behaviours: string[]; notes: string[] }): string => {
  const { features, parts, system } = i.description;
  const wanted = features.flatMap((f) => f.behaviours).filter((b) => i.behaviours.includes(b.id));
  return paragraphs(
    "Split the behaviours below into tasks. Another agent builds each task. You write no code.",
    `## Behaviours to build\n\n${list(wanted.map((b) => `[${b.id}] (${b.part ?? "end to end"}) ${b.text}`))}`,
    `## Parts\n\n${list([
      ...parts.map((p) => `${p.id}: ${p.title}. Paths: ${p.paths.join(", ")}`),
      ...(system.endToEnd === null ? [] : [`End to end (part null). Paths: ${system.endToEnd.paths.join(", ")}`]),
    ])}`,
    notesSection("Problems of the last attempt", i.notes),
    `## Rules for tasks

- Each behaviour is in exactly one task, and the task has the same part as the behaviour.
- A task changes one part only. \`paths\` holds what it may change, inside the paths of its part.
- \`needs\` holds the ids of the tasks that must be merged first. An end-to-end task needs the tasks whose behaviour it tests.
- A task has at most ${MAX_STEPS} steps.
- An id holds small letters, digits and single hyphens.`,
  );
};

const contextOf = (task: Task, d: Description): string => buildContext(task, d, rulesFor(d, task)).trimEnd();

const othersSection = (ids: string[], d: Description): string => (ids.length === 0 ? "" : `## Behaviours of other tasks

Other tasks of this request build these behaviours. Do not build them, and write no tests for them. When one of them works already, leave its code and its tests as they are.

${list(d.features.flatMap((f) => f.behaviours).filter((b) => ids.includes(b.id)).map((b) => `[${b.id}] ${b.text}`))}`);

/** `others` holds the ids of the behaviours that belong to the other tasks of the request. */
export const buildPrompt = (i: { task: Task; description: Description; notes: string[]; standIns: StandIn[]; others: string[] }): string => paragraphs(
  "Build the task below in this folder.",
  contextOf(i.task, i.description),
  othersSection(i.others, i.description),
  i.standIns.length === 0 ? "" : `## Temporary solutions in use

${list(i.standIns.map((s) => `[${s.id}] ${s.title ?? `Used instead of ${s.insteadOf}`}. To replace it: ${s.todo}`))}

When your task makes one of them unnecessary, remove it and put its id in \`replaced\`.`,
  notesSection("Problems of the last attempt", i.notes),
  `## How to work

- ${i.task.part === null ? "Write the tests of the behaviours. The parts exist already, so the tests can pass at once." : "Write the failing test first. Then write the code that makes it pass. Maket runs the tests without your code, and they must fail there.\n- When an earlier task of this request has built one of your behaviours already, do not build it again. Make sure that its tests prove it. Maket then runs them on the code from before the request, and they must fail there."}
- The name of each test holds the id of the behaviour that it proves in brackets, such as [${i.task.behaviours[0] ?? "notes.add/1"}].
- Do not remove, skip or weaken a test that exists.
- When something can't be built here, such as an account or a sound, build a temporary solution behind the same interface and list it in \`standIns\`. Give it a title and an effect: one sentence each, for a person who does not read code.
- When you can't continue because a program, an internet address or an ability is missing, stop. List each in \`missing\`, with what is missing and why the task needs it. Do not list what you can solve inside this folder.
- You need not commit.`,
);

/** The longest diff that a reviewer gets, in characters. */
const MAX_DIFF = 200_000;

const changeSection = (diff: string): string => {
  const isCut = diff.length > MAX_DIFF;
  const shown = isCut ? diff.slice(0, MAX_DIFF) : diff;
  // Longer than every row of backticks in the change, so that the change can't end its block.
  const fence = "`".repeat([...shown.matchAll(/`+/g)].reduce((n, [ticks]) => Math.max(n, ticks.length + 1), 4));
  // Without renames, both names of a file are the same.
  const files = diff.split("\n").flatMap((line) => /^diff --git "?a\/(.*?)"? "?b\/\1"?$/.exec(line)?.[1] ?? []);
  return [
    "## The change",
    ...(isCut ? [`The change is longer than what is shown here. These files changed: ${files.join(", ")}. Read the rest in this folder.`] : []),
    `${fence}\n${shown.trimEnd()}\n${fence}`,
  ].join("\n\n");
};

export const reviewPrompt = (i: { task: Task; description: Description; notes: string[]; diff: string }): string => paragraphs(
  "Review the change below. Its result is in this folder. You did not write it, and you change nothing.",
  notesSection("Why this task is reviewed", i.notes),
  contextOf(i.task, i.description),
  changeSection(i.diff),
  `## What to return

- \`approved\` is false when the code does not do what a behaviour, a rule or a contract says, when a test proves nothing, or when the code can lose or expose data.
- Each finding names the file in \`where\`, and in \`what\` says what goes wrong and when. Leave out remarks about style.`,
);

const COMPLETE = "Then return the complete result in the expected form.";

/** What a session is told when it continues. */
export const continueMessage = (because: "interrupted" | "missing"): string => (because === "interrupted"
  ? `You were interrupted, but not because of your work. Look at what is done already, and continue where you stopped. ${COMPLETE}\n`
  : `You reported that something is missing. The owner asks you to try again, because it may be there now. Check it, and continue your task. If it is still missing, report it again. ${COMPLETE}\n`);

export const repairMessage = (problems: string[]): string => paragraphs(
  "Your result does not have the expected form:",
  list(problems),
  "Return the complete result again in the expected form. Do no other work.",
);
