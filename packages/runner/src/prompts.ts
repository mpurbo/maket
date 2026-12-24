import type { Description, Files, Task } from "@maket/contracts";
import { rulesFor } from "@maket/description";
import { buildContext, MAX_STEPS } from "@maket/planning";

const paragraphs = (...parts: string[]): string => `${parts.filter((p) => p !== "").join("\n\n")}\n`;
const list = (items: string[]): string => items.map((i) => `- ${i}`).join("\n");

const notesSection = (heading: string, notes: string[]): string => (notes.length === 0 ? "" : `## ${heading}\n\n${list(notes)}`);

const page = ([path, text]: [string, string]): string => `### ${path}\n\n\`\`\`\`\n${text.trimEnd()}\n\`\`\`\``;

export const shapePrompt = (i: { request: string; files: Files; notes: string[] }): string => paragraphs(
  "Change the description of this system so that it covers the request below. The description says what the system is and does. You write no code.",
  `## Request\n\n${i.request}`,
  notesSection("Answers of the owner, and problems of the last attempt", i.notes),
  `## The description now\n\n${Object.keys(i.files).length === 0 ? "There is no description yet. Write all pages." : Object.entries(i.files).map(page).join("\n\n")}`,
  `## What to return

- In \`files\`, only the pages that are new or changed, each with its complete text. The path starts below maket/description. An empty text removes the page.
- In \`questions\`, only choices that are costly to undo and that the owner has not answered yet. Each has at least two options, and the recommendation is one of them.`,
  `## Pages

- \`system.md\`: title, purpose, rules, risks (area and paths) and end_to_end (paths, tests, commands).
- \`features/<feature>/feature.md\` and \`features/<feature>/<detail>.md\`: title, contracts, rules and behaviours. A behaviour has an id, a part and one sentence that a test can prove. The part is null when only an end-to-end test can prove it.
- \`parts/<part>/part.md\`: title, stack, paths, tests, uses, commands (test, check) and rules.
- \`contracts/<contract>/contract.md\`: title, producer, consumers and stability, with \`schema.json\` and \`examples/<name>.json\` beside it.
- \`decisions/<id>.md\`: title, and the reason as text.

Each page starts with these fields as YAML between two lines of ---. A test command writes a JUnit report to the file named in $MAKET_REPORT.`,
);

export const planPrompt = (i: { description: Description; behaviours: string[]; notes: string[] }): string => {
  const { features, parts, system } = i.description;
  const wanted = features.flatMap((f) => f.behaviours).filter((b) => i.behaviours.includes(b.id));
  return paragraphs(
    "Split the behaviours below into tasks. Each task is built in its own session. You write no code.",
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

export const buildPrompt = (i: { task: Task; description: Description; notes: string[] }): string => paragraphs(
  "Build the task below in this folder.",
  contextOf(i.task, i.description),
  notesSection("Problems of the last attempt", i.notes),
  `## How to work

- ${i.task.part === null ? "Write the tests of the behaviours. The parts exist already, so the tests can pass at once." : "Write the failing test first. Then write the code that makes it pass. Maket runs the tests without your code, and they must fail there."}
- The name of each test holds the id of the behaviour that it proves in brackets, such as [${i.task.behaviours[0] ?? "notes.add/1"}].
- Do not remove, skip or weaken a test that exists.
- When something can't be built here, such as an account or a sound, build against a stand-in behind the same interface and list it in \`standIns\`.
- You need not commit.`,
);

export const reviewPrompt = (i: { task: Task; description: Description; notes: string[] }): string => paragraphs(
  "Review the last commit in this folder. You did not write it, and you change nothing. `git show HEAD` shows it.",
  notesSection("Why this task is reviewed", i.notes),
  contextOf(i.task, i.description),
  `## What to return

- \`approved\` is false when the code does not do what a behaviour, a rule or a contract says, when a test proves nothing, or when the code can lose or expose data.
- Each finding names the file in \`where\`, and in \`what\` says what goes wrong and when. Leave out remarks about style.`,
);

export const repairMessage = (problems: string[]): string => paragraphs(
  "Your result does not have the expected form:",
  list(problems),
  "Return the complete result again in the expected form. Do no other work.",
);
