import type { Behaviour, ContractPage, Covered, Description, Event, EventData, FeaturePage, GuidePage, GuideResult, Item, OwnerDecision, OwnerQuestion, PartPage, ProposedDecision, Snapshot, Source, StandIn, Steps, StructuralChange, Task, TaskStatus } from "@maket/contracts";
import { proofOf } from "@maket/contracts";
import type { DashboardInput } from "./dashboard.ts";
import { proofsOf } from "./status.ts";

// Written out as data, because this module may not import the module that reads pages.
export const part = (id: string, parent: string | null = null): PartPage => ({
  id, title: `The ${id}`, parent, stack: "TypeScript", paths: [`${id}/**`], tests: [], uses: [], commands: { test: "true", check: null }, rules: [], body: "",
});
export const contract = (o: Partial<ContractPage> = {}): ContractPage => ({
  id: "notes-api", title: "Notes API", producer: "service", consumers: ["cli"], stability: "internal", schema: {}, examples: [], body: "", ...o,
});
const feature = (id: string, title: string, behaviours: [string, string | null][]): FeaturePage => ({
  id, title, parent: "notes", contracts: ["notes-api"], rules: [], body: "",
  behaviours: behaviours.map(([n, p]): Behaviour => ({ id: `${id}/${n}`, parts: p === null ? [] : [p], text: "It works." })),
});

export const notes: Description = {
  system: { title: "Notes", purpose: "Save short notes.", rules: [], risks: [], endToEnd: null, body: "" },
  features: [
    { ...feature("notes", "Notes", []), parent: null },
    feature("notes.add", "Add a note", [["1", "service"], ["2", "service"], ["3", "cli"], ["4", null]]),
    feature("notes.list", "List all notes", [["1", "service"], ["2", "cli"]]),
  ],
  parts: [part("cli"), part("service")],
  contracts: [contract()],
  decisions: [],
  words: { own: [], preferred: [] },
};

const runTests = (paths: string): string => `node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "${paths}"`;
const examplePart = (id: string, title: string, body: string): PartPage => ({
  id, title, parent: null, stack: "TypeScript on Node 22", paths: [`${id}/**`], tests: [`${id}/test/**`], uses: [], commands: { test: runTests(`${id}/test/**/*.test.ts`), check: null }, rules: [], body,
});
const object = (properties: Record<string, unknown>): object => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

/** The description of the example project. A test of the command line checks that it is the same as the pages of the example. */
export const example: Description = {
  system: {
    title: "Notes", purpose: "Save short notes and list them from the terminal.",
    rules: [{ id: "no-direct-access", text: "The command line tool never reads the service's data except through the notes API." }],
    risks: [{ area: "personal data", paths: ["service/src/store.ts"] }],
    endToEnd: { paths: ["e2e/**"], tests: ["e2e/**"], commands: { test: runTests("e2e/**/*.test.ts"), check: null } },
    body: "A service keeps the notes. A command line tool sends requests to it.",
  },
  features: [
    { id: "notes", title: "Notes", parent: null, contracts: [], rules: [], behaviours: [], body: "A person adds notes from the terminal and lists them later." },
    {
      id: "notes.add", title: "Add a note", parent: "notes", contracts: ["notes-api"], rules: [], body: "A person saves a short note from the terminal.\n\n1. A person runs `notes add \"Buy milk\"`.\n2. The command line tool sends the text to the notes service.\n3. The notes service saves the note, and answers with its id.\n4. The command line tool prints the id.",
      behaviours: [
        { id: "notes.add/1", parts: ["service"], text: "If the text is not empty, the service saves the note and answers 201 with its id." },
        { id: "notes.add/2", parts: ["service"], text: "If the text is empty, the service answers 400 and saves nothing." },
        { id: "notes.add/3", parts: ["cli"], text: "`notes add <text>` sends the text to the service and prints the new id." },
        { id: "notes.add/4", parts: [], text: "A note added from the terminal appears in the list." },
      ],
    },
    {
      id: "notes.list", title: "List all notes", parent: "notes", contracts: ["notes-api"], rules: [], body: "A person sees all saved notes in the terminal.\n\n1. A person runs `notes list`.\n2. The command line tool asks the notes service for all notes.\n3. The notes service answers with all notes, oldest first.\n4. The command line tool prints one note per line.",
      behaviours: [
        { id: "notes.list/1", parts: ["service"], text: "The service answers 200 with all notes, oldest first." },
        { id: "notes.list/2", parts: ["cli"], text: "`notes list` prints one note per line." },
      ],
    },
  ],
  parts: [
    examplePart("cli", "Command line tool", "Reads the arguments, sends a request to the service and prints the answer."),
    examplePart("service", "Notes service", "Keeps the notes and answers requests over HTTP."),
  ],
  contracts: [{
    id: "notes-api", title: "Notes API", producer: "service", consumers: ["cli"], stability: "internal", body: "HTTP with JSON bodies. Each example is one request and its response.",
    schema: {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      ...object({
        request: object({ method: { enum: ["GET", "POST"] }, path: { const: "/notes" }, body: { anyOf: [{ type: "null" }, object({ text: { type: "string" } })] } }),
        response: object({
          status: { enum: [200, 201, 400] },
          body: { anyOf: [object({ id: { type: "string" } }), object({ error: { type: "string" } }), { type: "array", items: object({ id: { type: "string" }, text: { type: "string" } }) }] },
        }),
      }),
    },
    examples: [
      { name: "add", value: { request: { method: "POST", path: "/notes", body: { text: "Buy milk" } }, response: { status: 201, body: { id: "1" } } } },
      { name: "add-empty", value: { request: { method: "POST", path: "/notes", body: { text: "" } }, response: { status: 400, body: { error: "The text is empty." } } } },
      { name: "list", value: { request: { method: "GET", path: "/notes", body: null }, response: { status: 200, body: [{ id: "1", text: "Buy milk" }, { id: "2", text: "Call Ana" }] } } },
    ],
  }],
  decisions: [],
  words: { own: [], preferred: [] },
};

/** The source document of the example, and what its proposal does with each entry. Tests of the command line check that both are those of the example. */
export const requirements: Source = {
  name: "requirements.md", text: "",
  entries: ([
    ["Adding", "A person can add a note from the terminal."], ["Adding", "Each note gets an id, which is printed."], ["Adding", "A note without text is refused."],
    ["Listing", "The list shows the oldest note first."], ["Listing", "The list has one line for each note."],
    ["Storage", "The tool reads notes only through the service."], ["Storage", "Notes are still there after a restart of the service."],
    ["Ideas", "Two people can share a list of notes."], ["Ideas", "The notes can be read on a phone."], ["Background", "Until now, the team wrote its notes on paper."],
  ] as const).map(([under, text], i) => ({ number: i + 1, text, under: ["Requirements for the notes", under] })),
};
export const coverage: Covered[] = [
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

/** The guide of the example, as in the mock-ups of milestone 3b. */
export const guide: GuidePage = {
  title: "Operate Notes", intro: "How to start the notes service, use it and stop it. You need Node 22.18 or later.",
  start: [{ text: "Start the notes service.", run: "node service/src/main.ts", expect: "The notes service listens on http://127.0.0.1:4318", stays: true }],
  test: [
    { text: "Save a note. The tool prints its id.", run: 'node cli/src/main.ts add "Buy milk"', expect: "1" },
    { text: "List all notes.", run: "node cli/src/main.ts list", expect: "1 Buy milk" },
  ],
  stop: [{ text: "Press Ctrl+C in the terminal window of step 1.", person: true }],
  configure: [
    { variable: "NOTES_PORT", meaning: "The port on which the service listens.", without: "4318" },
    { variable: "NOTES_URL", meaning: "The address at which the command line tool finds the service.", without: "http://127.0.0.1:4318" },
  ],
  problems: [{ see: "The notes service can't be reached at http://127.0.0.1:4318.", do: "Start the service, as in step 1." }],
  checked: { at: "2026-12-31T10:57:00.000Z", passed: true }, warning: false,
  temporary: [{ title: "Notes are stored in memory", effect: "Notes are lost when the service stops. There is nothing to back up.", todo: "Send a request to store the notes in a file." }],
};

/** The steps of two features of Maket, as in the mock-ups of milestone 3. */
export const getProposal: Extract<Steps, { diagram: "sequence" }> = {
  diagram: "sequence", outside: ["You", "Agent"],
  list: [
    { id: "send", from: "You", to: "server", text: "You send the request, with the command `request`." },
    { id: "give", from: "server", to: "runner", text: "The server gives the request to the runner." },
    { id: "start", from: "runner", to: "Agent", text: "The runner starts an agent with the request and the pages of the description." },
    { id: "return", from: "Agent", to: "runner", text: "The agent returns new and changed pages, and questions for you." },
    { id: "check", from: "runner", to: "description", text: "The runner asks the module Description to check the pages." },
    { id: "problems", from: "description", to: "runner", text: "Description returns the problems in the pages, and what changes in the structure." },
    { id: "again", back: "start", text: "If the pages have problems, a new agent starts. After three failed attempts, the request stops." },
    { id: "ready", from: "runner", to: "server", text: "The runner reports that the proposal is ready." },
    { id: "show", from: "server", to: "web", text: "The server sends the proposal and its questions." },
    { id: "read", from: "web", to: "You", text: "The Build Dashboard shows you the questions, the diagram and the changed pages." },
  ],
};
export const buildTask: Extract<Steps, { diagram: "flow" }> = {
  diagram: "flow",
  list: [
    { id: "write", text: "An agent writes tests and code for the task." },
    { id: "run", text: "Maket runs the tests without the new code, and with it." },
    { id: "proven", no: "third", text: "Do the new tests fail without the code, and do all tests pass with it?" },
    { id: "risk", no: "merge", text: "Does the task touch a risk area, such as code that deletes files?" },
    { id: "review", text: "Two other agents review the code." },
    { id: "both", no: "third", text: "Do both approve?" },
    { id: "merge", text: "Maket adds the task to the branch of the request, and tests every part." },
    { id: "green", no: "third", text: "Do all tests pass?" },
    { id: "done", end: "complete", text: "The task is complete." },
    { id: "third", no: "write", text: "Was this the third attempt?" },
    { id: "failed", end: "failed", text: "The task has failed. Maket does not try it again." },
  ],
};
/** The titles of the parts in the steps above. */
export const titleOfPart = (id: string): string => ({ web: "Build Dashboard", server: "Server", runner: "Runner", description: "Description" })[id] ?? id;

/** What the views get. Without other values, it is the small description, and nothing has happened. */
/** The names of all proofs of a description, as they are in `proven` when everything is merged. */
export const proofsIn = (d: Description): string[] => d.features.flatMap((f) => f.behaviours).flatMap(proofsOf).map((p) => proofOf(p.id, p.part));

export const inputOf = (o: Partial<DashboardInput> = {}): DashboardInput => ({
  main: notes, shown: notes, required: [], snapshot: snapshot(), live: [], sessionMs: 45 * 60_000, warnings: [], problems: [], isSimulated: true, notice: null, program: "/opt/maket/main.ts", project: "/tmp/my notes",
  now: "2026-12-27T10:00:00.000Z", events: [], readiness: null, ...o,
});

export const task = (id: string, behaviours: string[], status: TaskStatus, part: string | null = null): Snapshot["tasks"][number] =>
  ({ id, title: id, part, behaviours, needs: [], status, attempts: 1, notes: [], earlierNotes: [], decisions: [] });

export const snapshot = (o: Partial<Snapshot> = {}): Snapshot =>
  ({ change: { id: "c1", text: "Save notes", phase: "building" }, round: 1, decisions: [], proposal: null, stopped: null, failures: [], tasks: [], items: [], proven: [], standIns: [], structure: [], notChecked: null, lookedAt: 0, tokens: [], wait: null, isWorking: true, cost: { usd: 0, limitUsd: null }, ownerQuestions: [], source: null, coverage: null, decided: [], feedback: [], guide: null, ...o });

/** The snapshot in a phase of the change. */
export const inPhase = (phase: NonNullable<Snapshot["change"]>["phase"], o: Partial<Snapshot> = {}): Snapshot =>
  snapshot({ change: { id: "c1", text: "Save notes\n\nMore words", phase }, ...o });

export const question: Item = {
  id: "question:storage", kind: "question", text: "Where should notes be stored?", options: ["In memory", "In a file"], recommendation: "In memory",
  effects: ["They are lost.", "They are kept."], blocks: true, answer: null, answeredBy: null,
};
export const approval: Item = {
  id: "approval:structure", kind: "approval", text: "", options: ["approve", "change it"], recommendation: null, blocks: true, answer: null, answeredBy: null,
};
/** A question of the owner about proposal 1 that an agent has answered. */
export const ownerQuestion = (o: Partial<OwnerQuestion> = {}): OwnerQuestion => ({ number: 1, proposal: 1, text: "Why two parts?", state: "answered", answer: "The request asks for it.", ...o });
/** A proposal that the reader has read, without changes to the structure. */
export const proposalOf = (o: Partial<NonNullable<Snapshot["proposal"]>> = {}): NonNullable<Snapshot["proposal"]> =>
  ({ number: 1, changes: [], items: [], unclear: [], step: "ready", decisions: [], ...o });
/** A proposal that waits for these items. */
/** What an agent returned that wrote this guide. */
export const operates: GuideResult = { title: guide.title, intro: guide.intro, start: guide.start, test: guide.test, stop: guide.stop, configure: guide.configure, problems: guide.problems };

/** The guide of the open request: the first attempt returned one, and its third step expects something else than the program prints. */
export const guideOf = (o: Partial<NonNullable<Snapshot["guide"]>> = {}): NonNullable<Snapshot["guide"]> =>
  ({ isDone: false, last: { ...operates, test: [guide.test[0]!, { ...guide.test[1]!, expect: "1: Buy milk" }] }, attempt: 1, saw: null, reasons: [], ...o });

export const waitsFor = (items: Item[], changes: StructuralChange[] = [], o: Partial<Snapshot> = {}): Snapshot =>
  inPhase("waiting-for-owner", { items, proposal: proposalOf({ number: o.round ?? 1, changes, items: items.filter((i) => i.blocks).map((i) => i.id) }), ...o });
/** The end of the change was refused for these reasons. */
export const refusedEnd = (...reasons: string[]): Snapshot => inPhase("waiting-for-owner", {
  tasks: [task("a", [], "merged")],
  items: [{ ...question, id: "close:1", text: ["Maket could not finish the request.", ...reasons.map((r) => `- ${r}`)].join("\n"), options: ["try again"], recommendation: "try again" }],
});

/** Something that Maket tries again when the owner says so. */
export const retry = (id: string, text: string, answer: string | null = null): Item =>
  ({ id, kind: "retry", text, options: ["try again"], recommendation: "try again", blocks: true, answer, answeredBy: answer === null ? null : "owner" });

/** The spending limit is reached. */
export const spending = (answer: string | null = null): Item => ({ ...retry("spending", "The limit is reached", answer), kind: "spending", options: [], recommendation: null });

/** A decision of a proposal that the agent made itself. */
export const proposedDecision = (o: Partial<ProposedDecision> = {}): ProposedDecision => ({ id: "local", title: "Use one computer", text: "The request names no other.", from: "agent", question: null, ...o });

export const decided = (o: Partial<OwnerDecision> = {}): OwnerDecision => ({ proposal: 1, answers: [], open: [], verdict: null, text: null, hadApproval: true, ...o });
export const answered = (choice: string, isRecommended: boolean): OwnerDecision["answers"][number] => ({ question: "storage", text: question.text, choice, isRecommended });

export const standIn: StandIn = {
  id: "memory-store", title: "Notes are stored in memory", effect: "Notes are lost when the service stops.", behaviours: ["notes.add/1"], insteadOf: "a file store", todo: "Write the file",
};

/** Numbers the events. Each is [seconds after the start, cause, data]. */
export const log = (...entries: [number, number | null, EventData][]): Event[] =>
  entries.map(([seconds, cause, data], i) => ({ seq: i + 1, at: new Date(Date.parse("2026-12-24T10:00:00.000Z") + seconds * 1000).toISOString(), cause, data }));

export const accepted = (...ids: string[]): EventData => ({
  kind: "tasks-accepted", tasks: ids.map((id): Task => ({ id, title: id, part: null, behaviours: [], paths: [], needs: [], steps: 1 })),
});
export const prepare = (id: string, attempt: number): EventData =>
  ({ kind: "effect-requested", request: { id: `prepare:${id}:${attempt}`, kind: "prepare-task", task: id } });
export const prepared = (id: string, attempt: number): EventData => ({ kind: "task-prepared", effect: `prepare:${id}:${attempt}` });
export const build = (id: string, attempt: number): EventData =>
  ({ kind: "effect-requested", request: { id: `build:${id}:${attempt}`, kind: "run-session", role: "build", task: id, attempt, notes: [] } });
export const ended = (effect: string, tokens: number): EventData => ({ kind: "session-ended", effect, outcome: "finished", result: {}, reason: null, tokens });
export const verify = (id: string, attempt: number): EventData =>
  ({ kind: "effect-requested", request: { id: `verify:${id}:${attempt}`, kind: "verify-task", task: id, result: { summary: "", decisions: [], standIns: [] } } });
export const verified = (id: string, attempt: number, problem: string | null): EventData => ({
  kind: "task-verified", effect: `verify:${id}:${attempt}`, risks: [], standIns: [],
  report: { ok: problem === null, problems: problem === null ? [] : [{ where: id, what: problem }], proven: [] },
});
export const merge = (id: string, attempt: number): EventData => ({ kind: "effect-requested", request: { id: `merge:${id}:${attempt}`, kind: "merge-task", task: id } });
export const merged = (id: string, attempt: number): EventData => ({ kind: "task-merged", effect: `merge:${id}:${attempt}`, commit: "c0ffee1234" });
