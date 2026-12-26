import type { Behaviour, ContractPage, Description, Event, EventData, FeaturePage, PartPage, Snapshot, Task, TaskStatus } from "@maket/contracts";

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
};

export const task = (id: string, behaviours: string[], status: TaskStatus): Snapshot["tasks"][number] =>
  ({ id, title: id, part: null, behaviours, needs: [], status, attempts: 1, notes: [] });

export const snapshot = (o: Partial<Snapshot> = {}): Snapshot =>
  ({ change: { id: "c1", text: "Save notes", phase: "building" }, round: 1, decisions: [], proposal: null, stopped: null, tasks: [], items: [], proven: [], standIns: [], structure: [], lookedAt: 0, tokens: [], ...o });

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
