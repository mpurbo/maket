import { isNamed, proofOf } from "@maket/contracts";
import type { Covered, Description, Files, ShapeResult, Source, SourceEntry, StandIn, Task } from "@maket/contracts";
import { rulesFor } from "@maket/description";
import { buildContext, MAX_STEPS } from "@maket/planning";
import { withoutGuide } from "./pages.ts";
import { pagesSection } from "./templates.ts";
import { commandsFor, toolchainsOf } from "./toolchain.ts";

export const paragraphs = (...parts: string[]): string => `${parts.filter((p) => p !== "").join("\n\n")}\n`;
const list = (items: string[]): string => items.map((i) => `- ${i}`).join("\n");

export const notesSection = (heading: string, notes: string[], rule?: string): string =>
  (notes.length === 0 ? "" : [`## ${heading}`, ...(rule === undefined ? [] : [rule]), list(notes)].join("\n\n"));

const page = ([path, text]: [string, string]): string => `### ${path}\n\n\`\`\`\`\n${text.trimEnd()}\n\`\`\`\``;

/** One page of a proposal. An empty text removes the page. */
export const pageSection = ({ path, text }: ShapeResult["files"][number]): string => (text === "" ? `### ${path}\n\nThis page is removed.` : page([path, text]));

/** All pages of the description, or `none` when there is no page yet. */
export const descriptionSection = (files: Files, none: string): string =>
  `## The description now\n\n${Object.keys(files).length === 0 ? none : Object.entries(files).map(page).join("\n\n")}`;

const underOf = ({ under }: SourceEntry): string => under.map((heading) => `“${heading}”`).join(", ");

/** The entries of a source document with their numbers, below the headings where they stand. An entry has no line breaks. */
export const entriesOf = ({ entries }: Source): string => entries.map((e, i) => {
  const [under, before] = [underOf(e), i === 0 ? "" : underOf(entries[i - 1]!)];
  const heading = under === before ? "" : under === "" ? "\nUnder no heading:\n\n" : `\nUnder ${under}:\n\n`;
  return `${heading}${e.number}. ${e.text}`;
}).join("\n").trim();

/** What a proposal does with each entry, one line for each. */
export const coverageOf = (coverage: Covered[]): string => list(coverage.map((c) => `${c.entry}, ${c.status}: ${c.status === "included" ? (c.where ?? []).join(", ") : c.why ?? ""}`));

// The text comes from the experiment in docs/experiments/guide.md.
const sourceSection = (source: Source | null): string => (source === null ? "" : `## The source document ${source.name}

The request has a source document. Each entry below has a number. In \`coverage\`, list every number exactly once.

- \`included\`: the proposal does what the entry asks. Name the behaviours or rules under \`where\`, such as "notes.add/3" or "system.md#no-direct-access".
- \`later\`: it is a requirement, but not part of this proposal.
- \`dropped\`: it is a requirement that nobody should build, for example because another entry replaces it.
- \`not-a-requirement\`: it only explains or describes.

The last three need a reason in one sentence under \`why\`, written for the person who wrote the document. When you are not sure whether an entry is a requirement, it is one.

${entriesOf(source)}`);

/** The pages of a proposal that is not part of the description, and its questions with the ids that the agent must use again. */
const latestSection = (p: ShapeResult | null): string => (p === null ? "" : [
  "## The latest proposal",
  ...p.files.map(pageSection),
  ...(p.questions.length === 0 ? [] : [`### Questions of the latest proposal\n\n${list(p.questions.map((q) => `[${q.id}] ${q.text} Choices: ${q.options.join(", ")}`))}\n\nA question that is asked again keeps its id.`]),
  ...(p.origins === undefined || p.origins.length === 0 ? [] : [`### Origins of the decisions in the latest proposal\n\n${list(p.origins.map((o) => `${o.decision}, from ${o.from}${o.question === undefined ? "" : `: ${o.question}`}`))}`]),
  ...(p.coverage === undefined ? [] : [`### Coverage of the latest proposal\n\n${coverageOf(p.coverage)}`]),
].join("\n\n"));

export const shapePrompt = (i: { request: string; files: Files; notes: string[]; latest: ShapeResult | null; source: Source | null }): string => paragraphs(
  "Change the description of this system so that it covers the request below. The description says what the system is and does. You write no code.",
  `## Request\n\n${i.request}`,
  sourceSection(i.source),
  notesSection("Answers of the owner, what was not clear, and problems of the last attempt", i.notes, "When another agent could not answer or understand something, make that page clear, and keep the rest of the latest proposal. Requested changes add to the request. They replace a part of it only when their text says so."),
  // The agent of a proposal can't change the guide.
  descriptionSection(withoutGuide(i.files), "There is no description yet. Write all pages."),
  latestSection(i.latest),
  `## What to return

- In \`files\`, only the pages that are new or changed, each with its complete text. Each path is relative to maket/description, such as \`system.md\` or \`features/notes/add.md\`. An empty text removes the page.
- In \`questions\`, only choices that are costly to undo and that the owner has not answered yet. Each has at least two options, and the recommendation is one of them.
- Each option of a question has an effect in \`effects\`, in the same order: one sentence that says what the person gets or loses.
- In \`origins\`, one entry for each page in decisions/ that is new or changed. \`decision\` is the name of its file without \`.md\`, and \`from\` says who made the decision:
  - \`{ "decision": "separate-service", "from": "request" }\` when the request or a requested change asks for it.
  - \`{ "decision": "notes-in-memory", "from": "answer", "question": "storage" }\` when it follows from the answer to the question with this id, also when the owner has not answered it yet.
  - \`{ "decision": "one-computer", "from": "agent" }\` when you made it yourself. When you are not sure, it is this one.
- Write the proposal for the answers of the owner. Where a question is open, write it for the answer that you recommend. A later answer replaces an earlier one.
- The latest proposal is not part of the description yet. Return every page that differs from the description now, not only what differs from the latest proposal.`,
  pagesSection(Object.keys(i.files).length === 0),
);

export const planPrompt = (i: { description: Description; behaviours: string[]; notes: string[] }): string => {
  const { features, parts, system } = i.description;
  const wanted = features.flatMap((f) => f.behaviours).flatMap((b) => {
    if (b.parts.length === 0) return isNamed(i.behaviours, b.id) ? [{ ...b, where: "end to end" }] : [];
    const parts = b.parts.filter((p) => isNamed(i.behaviours, proofOf(b.id, p)));
    return parts.length === 0 ? [] : [{ ...b, where: parts.join(", ") }];
  });
  return paragraphs(
    "Split the behaviours below into tasks. Another agent builds each task. You write no code.",
    `## Behaviours to build\n\n${list(wanted.map((b) => `[${b.id}] (${b.where}) ${b.text}`))}`,
    `## Parts\n\n${list([
      ...parts.map((p) => `${p.id}: ${p.title}. Paths: ${p.paths.join(", ")}`),
      ...(system.endToEnd === null ? [] : [`End to end (part null). Paths: ${system.endToEnd.paths.join(", ")}`]),
    ])}`,
    notesSection("Problems of the last attempt", i.notes),
    `## Rules for tasks

- A behaviour with several parts needs one task for each of them. Each of these tasks names the behaviour.
- Every other behaviour is in exactly one task, and the task has the same part as the behaviour.
- A task changes one part only. \`paths\` holds what it may change, inside the paths of its part.
- \`needs\` holds the ids of the tasks that must be merged first. An end-to-end task needs the tasks whose behaviour it tests.
- A task has at most ${MAX_STEPS} steps.
- An id holds small letters, digits and single hyphens.`,
  );
};

const contextOf = (task: Task, d: Description): string => buildContext(task, d, rulesFor(d, task)).trimEnd();

/** A behaviour that another task builds, and the part of that task. */
export type OtherBehaviour = { id: string; part: string | null };

const othersSection = (others: OtherBehaviour[], task: Task, d: Description): string => {
  const textOf = new Map(d.features.flatMap((f) => f.behaviours).map((b) => [b.id, b.text]));
  const both = [...new Set(others.map((o) => o.id))].filter((id) => task.behaviours.includes(id));
  return others.length === 0 ? "" : `## Behaviours of other tasks

Other tasks of this request build these behaviours. Do not build them, and write no tests for them. When one of them works already, leave its code and its tests as they are.

${list(others.map(({ id, part }) => `[${id}] ${part === null ? "end to end" : `in ${part}`}: ${textOf.get(id) ?? ""}`))}${both.length === 0 ? "" : `

Your own task builds ${both.map((id) => `[${id}]`).join(", ")} too, but only in ${task.part}.`}`;
};

/** How an agent reaches the iOS simulator. Only a command in this form runs outside the sandbox. */
const SIMULATOR = `## The iOS simulator

Run \`xcodebuild\` and \`xcrun simctl\` as commands of their own: first change the folder in one call, then run the program in the next. With \`cd\`, a redirection or a script in the same call, they can't reach the simulator. Leave out \`-resultBundlePath\` when you run the tests yourself. Git must ignore \`.derived\`.`;

const PYTEST = `## The names of tests in Python

The name of a function can't hold brackets. So write this file as \`conftest.py\` into the folder of the tests, when it is not there yet. Then mark each test with the ids of the behaviours that it proves, such as \`@pytest.mark.behaviour("notes.add/1")\`. The report then has the ids in the names.

\`\`\`python
import pytest


def pytest_configure(config):
    config.addinivalue_line("markers", "behaviour(*ids): the behaviours that the test proves")


@pytest.fixture(autouse=True)
def _ids_in_report(request, record_xml_attribute):
    marker = request.node.get_closest_marker("behaviour")
    if marker is not None:
        record_xml_attribute("name", f"[{', '.join(marker.args)}] {request.node.name}")
\`\`\``;

/** What an agent must know about the programs that test its part. */
const toolchainSections = (task: Task, d: Description): string[] => {
  const own = task.part === null ? d.system.endToEnd : d.parts.find((p) => p.id === task.part);
  return [
    toolchainsOf(commandsFor(task, d)).includes("simulator") ? SIMULATOR : "",
    /\bpytest\b/.test(own?.commands.test ?? "") ? PYTEST : "",
  ];
};

export const buildPrompt = (i: { task: Task; description: Description; notes: string[]; standIns: StandIn[]; others: OtherBehaviour[] }): string => paragraphs(
  "Build the task below in this folder.",
  contextOf(i.task, i.description),
  othersSection(i.others, i.task, i.description),
  i.standIns.length === 0 ? "" : `## Temporary solutions in use

${list(i.standIns.map((s) => `[${s.id}] ${s.title ?? `Used instead of ${s.insteadOf}`}. To replace it: ${s.todo}`))}

When your task makes one of them unnecessary, remove it and put its id in \`replaced\`.`,
  notesSection("Problems of earlier attempts", i.notes, "The work of the earlier attempts is deleted, and you start again without it. Your work must have none of these problems, also when a later attempt had solved one already. A file that is named here may not exist now."),
  `## How to work

- ${i.task.part === null ? "Write the tests of the behaviours. The parts exist already, so the tests can pass at once." : "Write the failing test first. Then write the code that makes it pass. Maket runs the tests without your code, and they must fail there.\n- When an earlier task of this request has built one of your behaviours already, do not build it again. Make sure that its tests prove it. Maket then runs them on the code from before the request, and they must fail there."}
- The name of each test holds the id of the behaviour that it proves in brackets, such as [${i.task.behaviours[0] ?? "notes.add/1"}].
- Do not remove, skip or weaken a test that exists.
- When something can't be built here, such as an account or a sound, build a temporary solution behind the same interface and list it in \`standIns\`. Give it a title and an effect: one sentence each, for a person who does not read code.
- When you can't continue because a program, an internet address or an ability is missing, stop. List each in \`missing\`, with what is missing and why the task needs it. Do not list what you can solve inside this folder.
- You need not commit.`,
  ...toolchainSections(i.task, i.description),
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
