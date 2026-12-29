import type { Behaviour, ContractPage, Description, Event, EventData, FeaturePage, Item, OwnerDecision, PartPage, Snapshot, StandIn, StructuralChange, Task, TaskStatus } from "@maket/contracts";

// Written out as data, because this module may not import the module that reads pages.
export const part = (id: string, parent: string | null = null): PartPage => ({
  id, title: `The ${id}`, parent, stack: "TypeScript", paths: [`${id}/**`], tests: [], uses: [], commands: { test: "true", check: null }, rules: [], body: "",
});
export const contract = (o: Partial<ContractPage> = {}): ContractPage => ({
  id: "notes-api", title: "Notes API", producer: "service", consumers: ["cli"], stability: "internal", schema: {}, examples: [], body: "", ...o,
});
const feature = (id: string, title: string, behaviours: [string, string | null][]): FeaturePage => ({
  id, title, parent: "notes", contracts: ["notes-api"], rules: [], body: "",
  behaviours: behaviours.map(([n, p]): Behaviour => ({ id: `${id}/${n}`, part: p, text: "It works." })),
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

export const task = (id: string, behaviours: string[], status: TaskStatus): Snapshot["tasks"][number] =>
  ({ id, title: id, part: null, behaviours, needs: [], status, attempts: 1, notes: [] });

export const snapshot = (o: Partial<Snapshot> = {}): Snapshot =>
  ({ change: { id: "c1", text: "Save notes", phase: "building" }, round: 1, decisions: [], proposal: null, stopped: null, tasks: [], items: [], proven: [], standIns: [], structure: [], lookedAt: 0, tokens: [], wait: null, isWorking: true, cost: { usd: 0, limitUsd: null }, ...o });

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
/** A proposal that the reader has read, without changes to the structure. */
export const proposalOf = (o: Partial<NonNullable<Snapshot["proposal"]>> = {}): NonNullable<Snapshot["proposal"]> =>
  ({ number: 1, changes: [], items: [], unclear: [], step: "ready", ...o });
/** A proposal that waits for these items. */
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
