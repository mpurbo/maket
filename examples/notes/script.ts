import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { AnswerResult, BuildResult, Covered, GuideResult, PlanResult, ReadResult, ReviewResult, ShapeResult, Task } from "@maket/contracts";
import type { FakeStep } from "@maket/harness-fake";
import { notesFiles } from "../../packages/description/src/fixture.ts";

// What a real agent would do for the request in request.md, written down as steps.
// The code that the agents "write" is in the folder files. For the answer "In a file", three files of the service
// come from the folder files-in-a-file.

const FILES = join(import.meta.dirname, "files");
const FILES_IN_A_FILE = join(import.meta.dirname, "files-in-a-file");

/** How long a build or a review takes, so that a person can watch the Build Dashboard change. NOTES_DELAY_MS=0 makes the run fast. */
const delayMs = Number(process.env["NOTES_DELAY_MS"] ?? 1500);

/** The files below a folder of the finished project: path -> text. */
const filesOf = (folder: string, root = FILES): Record<string, string> =>
  Object.fromEntries(readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()
    .map((path) => [path.slice(root.length + 1).replaceAll("\\", "/"), readFileSync(path, "utf8")]));

const decision = (id: string, title: string, reason: string): ShapeResult["files"][number] =>
  ({ path: `decisions/${id}.md`, text: `---\ntitle: "${title}"\nabout: ["service"]\n---\n\n${reason}\n` });

const IN_MEMORY = decision("notes-in-memory", "Keep the notes in the memory of the service", "This is enough to try the tool, and it needs no other program. Notes are lost when the service stops.");
const ONE_COMPUTER = decision("one-computer", "Use the service on one computer only", "The request names no other computer. Without a sign-in, notes that can be read over a network would be open to everybody there.");

const shaped: ShapeResult = {
  files: [...Object.entries(notesFiles).map(([path, text]) => ({ path, text })), IN_MEMORY, ONE_COMPUTER],
  origins: [{ decision: "notes-in-memory", from: "answer", question: "storage" }, { decision: "one-computer", from: "agent" }],
  questions: [{
    id: "storage",
    text: "Where should notes be stored?",
    options: ["In memory", "In a file"],
    recommendation: "In memory",
    effects: ["Notes are lost when the service stops. This is a temporary solution.", "Notes are kept when the service stops."],
  }],
};

const LIST_PAGE = "features/notes/list.md";
const RESTART = "After a restart, the service still lists the notes that it saved before.";
const KEPT = `  - { id: 3, part: service, text: "${RESTART}" }\n`;
const IN_A_FILE = decision("notes-in-a-file", "Keep the notes in a file", "Notes are still there after a restart of the service, and it needs no other program.");
/** The proposal for the answer "In a file". It has one behaviour more, at the end of the header, and another decision. */
const shapedInAFile: ShapeResult = {
  ...shaped,
  origins: [{ decision: "notes-in-a-file", from: "answer", question: "storage" }, { decision: "one-computer", from: "agent" }],
  files: shaped.files.map((f) => (f === IN_MEMORY ? IN_A_FILE : f.path === LIST_PAGE ? { ...f, text: f.text.replace(/\n---\n/, `\n${KEPT}---\n`) } : f)),
};
if (!shapedInAFile.files.some((f) => f.text.includes(KEPT))) throw new Error(`The script can't find the place for a behaviour in ${LIST_PAGE}.`);

/** What the proposal does with each entry of requirements.md. */
const coverage: Covered[] = [
  { entry: 1, status: "included", where: ["notes.add/3"] },
  { entry: 2, status: "included", where: ["notes.add/1", "notes.add/3"] },
  { entry: 3, status: "included", where: ["notes.add/2"] },
  { entry: 4, status: "included", where: ["notes.list/1"] },
  { entry: 5, status: "included", where: ["notes.list/2"] },
  { entry: 6, status: "included", where: ["system.md#no-direct-access"] },
  { entry: 7, status: "later", why: "Not with the recommended answer “In memory”. With “In a file”, the next proposal includes it." },
  { entry: 8, status: "later", why: "This needs accounts for people. The request is about one person." },
  { entry: 9, status: "dropped", why: "The request asks for a tool in the terminal." },
  { entry: 10, status: "not-a-requirement", why: "This is background. It asks for nothing." },
];
const DOCUMENT = "requirements.md";
const covered: ShapeResult = { ...shaped, coverage };
const coveredInAFile: ShapeResult = {
  ...shapedInAFile,
  coverage: coverage.map((c) => (c.entry === 7 ? { entry: 7, status: "included", where: ["notes.list/3"] } : c)),
};

const understood: ReadResult = { answers: [], unclear: [] };
/** The page says what the list shows, and not what happens when the service can't be reached. */
const notUnderstood: ReadResult = { answers: [{ page: LIST_PAGE, question: "What happens when something goes wrong?", answer: null }], unclear: [] };

const task = (id: string, title: string, part: string | null, behaviours: string[], needs: string[] = []): Task =>
  ({ id, title, part, behaviours, paths: [`${part ?? "e2e"}/**`], needs, steps: 3 });

const planned: PlanResult = {
  tasks: [
    task("service-notes", "Save and list notes in the service", "service", ["notes.add/1", "notes.add/2", "notes.list/1"]),
    task("cli-notes", "Add and list notes from the terminal", "cli", ["notes.add/3", "notes.list/2"]),
    task("e2e-notes", "Check notes from the terminal to the service", null, ["notes.add/4"], ["service-notes", "cli-notes"]),
  ],
};

const plannedInAFile: PlanResult = {
  tasks: planned.tasks.map((t) => (t.id === "service-notes" ? { ...t, behaviours: [...t.behaviours, "notes.list/3"] } : t)),
};

const built = (summary: string, more: Partial<BuildResult> = {}): BuildResult => ({ summary, decisions: [], standIns: [], ...more });

const ids = { what: "The ids of notes are 1, 2, 3 and so on.", why: "The examples of the contract use these ids." };

const HELP = { what: "Without a command, the tool prints how to use it.", why: "The request does not say what happens then." };

const service = built("The service saves and lists notes. Its tests replay the examples of the notes API.", {
  decisions: [ids],
  standIns: [{
    id: "memory-store",
    title: "Notes are stored in memory",
    effect: "Notes are lost when the service stops.",
    behaviours: ["notes.add/1", "notes.list/1"],
    insteadOf: "a file store",
    todo: "Send a request to store the notes in a file.",
  }],
});

const serviceInAFile = built("The service saves notes in a file and lists them, also after a restart.", { decisions: [ids] });

const WHY_A_SERVICE = "The request asks for it: “A small service keeps the notes. The command line tool talks to it over HTTP, and never reads its data in another way.”";
const WITHOUT_IT = "Without a service, the system would have one part and no contract. If you want this, request changes.";
const answered: AnswerResult = { answer: `${WHY_A_SERVICE}\n\n${WITHOUT_IT}` };
/** The document requirements.md says it too. */
const answeredWithSource: AnswerResult = { answer: `${WHY_A_SERVICE} Your source document says the same in entry 6.\n\n${WITHOUT_IT}` };

/** What the agents say that they do during their work. */
const REPORTS = {
  service: ["Reads contracts/notes-api/contract.md", "Changes service/src/store.ts", "Runs node --test service/test/api.test.ts"],
  review: ["Reads service/src/store.ts", "Searches for writeFile in service", "Reads service/test/api.test.ts"],
  cli: ["Reads cli/src/notes.ts", "Changes cli/src/notes.ts", "Runs node --test cli/test/notes.test.ts"],
  e2e: ["Reads cli/src/notes.ts", "Runs node --test e2e/notes.test.ts"],
};

const approved: ReviewResult = { approved: true, findings: [] };

const cli = filesOf("cli");
const LIST = `.join("\\n")`;
if (!cli["cli/src/notes.ts"]?.includes(LIST)) throw new Error("The script can't find the line of cli/src/notes.ts that its first attempt gets wrong.");
/** The first attempt prints all notes on one line. */
const cliWithMistake = { ...cli, "cli/src/notes.ts": cli["cli/src/notes.ts"].replace(LIST, `.join(", ")`) };

const operates: GuideResult = {
  title: "Operate Notes", intro: "How to start the notes service, use it and stop it. You need Node 22.18 or later.",
  start: [{ text: "Start the notes service.", run: "node service/src/main.ts", expect: "The notes service listens on http://127.0.0.1:4318", stays: true }],
  test: [
    { text: "Save a note. The tool prints its id.", run: `node cli/src/main.ts add "Buy milk"`, expect: "1" },
    { text: "List all notes.", run: "node cli/src/main.ts list", expect: "1 Buy milk" },
  ],
  stop: [{ text: "Press Ctrl+C in the terminal window of step 1.", person: true }],
  configure: [
    { variable: "NOTES_PORT", meaning: "The port on which the service listens.", without: "4318" },
    { variable: "NOTES_URL", meaning: "The address at which the command line tool finds the service.", without: "http://127.0.0.1:4318" },
  ],
  problems: [{ see: "The notes service can't be reached at http://127.0.0.1:4318.", do: "Start the service, as in step 1." }],
};

export const script: FakeStep[] = [
  // The first step that fits is played, so the steps for the answer "In a file" come first, and of them those for the document.
  { role: "shape", task: null, attempt: 1, when: ["Answer: In a file", DOCUMENT], result: coveredInAFile, tokens: 5600 },
  { role: "shape", task: null, attempt: 1, when: "Answer: In a file", result: shapedInAFile, tokens: 5400 },
  // The agent writes the proposal once more, and the page stays as it is. So the owner sees what the reader could not answer.
  { role: "read", task: null, attempt: 1, when: RESTART, result: notUnderstood, tokens: 1500 },
  { role: "shape", task: null, attempt: 2, when: ["Answer: In a file", DOCUMENT], result: coveredInAFile, tokens: 4300 },
  { role: "shape", task: null, attempt: 2, when: "Answer: In a file", result: shapedInAFile, tokens: 4100 },
  { role: "read", task: null, attempt: 2, when: RESTART, result: notUnderstood, tokens: 1500 },
  { role: "plan", task: null, attempt: 1, when: "[notes.list/3]", result: plannedInAFile, tokens: 1900 },
  {
    role: "build", task: "service-notes", attempt: 1, when: "[notes.list/3]",
    files: { ...filesOf("service"), ...filesOf("service", FILES_IN_A_FILE) }, result: serviceInAFile, tokens: 9900, delayMs, reports: REPORTS.service,
  },

  { role: "shape", task: null, attempt: 1, when: DOCUMENT, result: covered, tokens: 5400 },
  { role: "shape", task: null, attempt: 1, result: shaped, tokens: 5200 },
  { role: "read", task: null, attempt: 1, result: understood, tokens: 1400 },
  // Every question about a proposal gets one of these answers.
  { role: "answer", task: null, attempt: 1, when: "source document", result: answeredWithSource, tokens: 1200, delayMs },
  { role: "answer", task: null, attempt: 1, result: answered, tokens: 1200, delayMs },
  { role: "plan", task: null, attempt: 1, result: planned, tokens: 1800 },
  { role: "build", task: "service-notes", attempt: 1, files: filesOf("service"), result: service, tokens: 9400, delayMs, reports: REPORTS.service },
  // Both reviews of the task get this step.
  { role: "review", task: "service-notes", attempt: 1, result: approved, tokens: 2100, delayMs, reports: REPORTS.review },
  { role: "build", task: "cli-notes", attempt: 1, files: cliWithMistake, result: built("The tool adds and lists notes.", { decisions: [HELP] }), tokens: 7300, delayMs, reports: REPORTS.cli },
  { role: "build", task: "cli-notes", attempt: 2, files: cli, result: built("`notes list` now prints one note per line.", { decisions: [HELP] }), tokens: 3900, delayMs, reports: REPORTS.cli },
  { role: "build", task: "e2e-notes", attempt: 1, files: filesOf("e2e"), result: built("A test adds notes with the tool and finds them in the list."), tokens: 2600, delayMs, reports: REPORTS.e2e },
  { role: "guide", task: null, attempt: 1, result: operates, tokens: 3200, delayMs, reports: ["Reads service/src/main.ts", "Reads cli/src/main.ts"] },
];
