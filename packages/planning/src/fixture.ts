import type { Description, PartPage, Rule, Task } from "@maket/contracts";

// Written out as data, because this module may not import the module that reads pages.
const part = (id: string, stack: string): PartPage => ({
  id, title: `The ${id}`, parent: null, stack, paths: [`${id}/**`], tests: [`${id}/test/**`], uses: [],
  commands: { test: `run-tests ${id}`, check: null }, rules: [], body: "",
});

export const noDirectAccess: Rule = { id: "no-direct-access", text: "The command line tool never reads the service's data except through the notes API." };

export const notes: Description = {
  system: {
    title: "Notes", purpose: "Save short notes.", rules: [noDirectAccess], risks: [], body: "",
    endToEnd: { paths: ["e2e/**"], tests: ["e2e/**"], commands: { test: "run-tests e2e", check: null } },
  },
  features: [
    {
      id: "notes.add", title: "Add a note", parent: null, contracts: ["notes-api"], rules: [], body: "",
      behaviours: [
        { id: "notes.add/1", parts: ["service"], text: "The service saves the note and answers 201 with its id." },
        { id: "notes.add/2", parts: ["service"], text: "If the text is empty, the service answers 400 and saves nothing." },
        { id: "notes.add/3", parts: ["cli"], text: "`notes add <text>` sends the text to the service and prints the new id." },
        { id: "notes.add/4", parts: [], text: "A note added from the terminal appears in the list." },
      ],
    },
    {
      id: "notes.list", title: "List all notes", parent: null, contracts: ["notes-api"], rules: [], body: "",
      behaviours: [
        { id: "notes.list/1", parts: ["service"], text: "The service answers 200 with all notes, oldest first." },
        { id: "notes.list/2", parts: ["cli"], text: "`notes list` prints one note per line." },
      ],
    },
  ],
  parts: [part("cli", "TypeScript on Node 22"), part("service", "TypeScript on Node 22")],
  contracts: [
    {
      id: "notes-api", title: "Notes API", producer: "service", consumers: ["cli"], stability: "internal", body: "HTTP with JSON bodies.",
      schema: { type: "object", required: ["request", "response"] },
      examples: [
        { name: "add", value: { request: { text: "Buy milk" }, response: { status: 201 } } },
        { name: "add-empty", value: { request: { text: "" }, response: { status: 400 } } },
        { name: "list", value: { request: null, response: { status: 200, body: ["Call Ana"] } } },
      ],
    },
    { id: "clock", title: "Clock", producer: null, consumers: ["service"], stability: "external", body: "Gives the time.", schema: {}, examples: [] },
  ],
  decisions: [],
  words: { own: [], preferred: [] },
};

const task = (id: string, taskPart: string | null, behaviours: string[], needs: string[] = []): Task =>
  ({ id, title: `Build ${id}`, part: taskPart, behaviours, paths: [`${taskPart ?? "e2e"}/**`], needs, steps: 4 });

export const serviceNotes = task("service-notes", "service", ["notes.add/1", "notes.add/2", "notes.list/1"]);
export const cliNotes = task("cli-notes", "cli", ["notes.add/3", "notes.list/2"]);
export const e2eNotes = task("e2e-notes", null, ["notes.add/4"], ["service-notes", "cli-notes"]);
export const plan = [serviceNotes, cliNotes, e2eNotes];
export const required = ["notes.add/1", "notes.add/2", "notes.add/3", "notes.add/4", "notes.list/1", "notes.list/2"];
