import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description, Files } from "@maket/contracts";
import { parseDescription } from "@maket/description";
import { notesFiles } from "../../description/src/fixture.ts";
import { plainPage, readPrompt } from "./reader.ts";

const descriptionOf = (files: Files): Description => {
  const parsed = parseDescription(files);
  assert.ok(parsed.ok, JSON.stringify(parsed));
  return parsed.value;
};
/** The page with these lines added to its header. */
const withHeader = (path: string, lines: string): Files => ({ ...notesFiles, [path]: notesFiles[path]!.replace(/\n---\n/, `\n${lines}\n---\n`) });
const textOf = (files: Files, path: string): string => plainPage(descriptionOf(files), path)!.text;

test("a feature is shown with its title, and with its behaviours as sentences that name their parts", () => {
  const page = plainPage(descriptionOf(notesFiles), "features/notes/add.md")!;
  assert.equal(page.kind, "Feature");
  assert.equal(page.text, `# Add a note

A person saves a short note from the terminal.

1. A person runs \`notes add "Buy milk"\`.
2. The command line tool sends the text to the notes service.
3. The notes service saves the note, and answers with its id.
4. The command line tool prints the id.

Behaviours:

- If the text is not empty, the service saves the note and answers 201 with its id. (Notes service)
- If the text is empty, the service answers 400 and saves nothing. (Notes service)
- \`notes add <text>\` sends the text to the service and prints the new id. (Command line tool)
- A note added from the terminal appears in the list. (All parts together)`);
  assert.doesNotMatch(page.text, /---|behaviours:|id:/);
});

test("a feature with detail pages names them, and is a kind of its own", () => {
  assert.deepEqual(plainPage(descriptionOf(notesFiles), "features/notes/feature.md"), {
    kind: "Feature with detail pages",
    text: "# Notes\n\nA person adds notes from the terminal and lists them later.\n\nDetail pages:\n\n- Add a note\n- List all notes",
  });
});

test("the steps of a sequence are numbered sentences, and say between whom they happen", () => {
  const files = withHeader("features/notes/add.md", `steps:
  diagram: sequence
  outside: [You]
  list:
    - { id: send, from: You, to: cli, text: "You run the command." }
    - { id: look, from: cli, to: cli, text: "It looks at the text." }
    - { id: again, back: send, text: "The text is empty, so you try again." }
    - { id: save, from: cli, to: service, text: "It sends the text." }`);
  assert.ok(textOf(files, "features/notes/add.md").includes(`Steps:

1. You run the command. (You to Command line tool)
2. It looks at the text. (Command line tool)
- The text is empty, so you try again. (Back to step 1)
3. It sends the text. (Command line tool to Notes service)

Behaviours:`), textOf(files, "features/notes/add.md"));
});

test("the steps of a flow say what follows when it is not the next line", () => {
  const files = withHeader("contracts/notes-api/contract.md", `steps:
  diagram: flow
  list:
    - { id: look, text: "The service looks at the text." }
    - { id: ask, text: "Is the text empty?", yes: bad, no: save }
    - { id: save, text: "The service saves the note.", next: done }
    - { id: bad, text: "Nothing is saved.", end: failed }
    - { id: done, text: "The service answers 201.", end: complete }`);
  assert.ok(textOf(files, "contracts/notes-api/contract.md").includes(`Steps:

1. The service looks at the text.
2. Is the text empty? (Yes: step 4. No: step 3.)
3. The service saves the note. (Next: step 5)
4. Nothing is saved. (End: failed)
5. The service answers 201. (End: complete)`), textOf(files, "contracts/notes-api/contract.md"));
});

test("a contract is shown with its provider, its users and its examples", () => {
  const { kind, text } = plainPage(descriptionOf(notesFiles), "contracts/notes-api/contract.md")!;
  assert.equal(kind, "Contract");
  for (const part of ["# Notes API\n\nProvider: Notes service\nUsers: Command line tool\n\nHTTP with JSON bodies.", "Examples:", '- add-empty: `{"request":{"method":"POST","path":"/notes","body":{"text":""}},"response":{"status":400,"body":{"error":"The text is empty."}}}`']) {
    assert.ok(text.includes(part), part);
  }
  assert.ok(!text.includes("$schema"));
});

test("a part is shown with the contracts that it provides and uses, and with the parts that it uses", () => {
  const d = descriptionOf({ ...notesFiles, "parts/cli/part.md": notesFiles["parts/cli/part.md"]!.replace("stack:", "uses: [service]\nstack:") });
  assert.deepEqual(plainPage(d, "parts/cli/part.md"), {
    kind: "Part",
    text: "# Command line tool\n\nReads the arguments, sends a request to the service and prints the answer.\n\nProvides: nothing\nUses: Notes API of Notes service, code of Notes service",
  });
  assert.match(plainPage(d, "parts/service/part.md")!.text, /\n\nProvides: Notes API to Command line tool\nUses: nothing$/);
});

test("the overview shows its purpose, and a decision its text", () => {
  const files = { ...notesFiles, "decisions/memory.md": "---\ntitle: Notes in memory\n---\nIt is simple.\n" };
  assert.deepEqual(plainPage(descriptionOf(files), "system.md"), {
    kind: "Overview", text: "# Notes\n\nSave short notes and list them from the terminal.\n\nA service keeps the notes. A command line tool sends requests to it.",
  });
  assert.deepEqual(plainPage(descriptionOf(files), "decisions/memory.md"), { kind: "Decision", text: "# Notes in memory\n\nIt is simple." });
});

test("a file that is no page gives nothing", () => {
  for (const path of ["contracts/notes-api/schema.json", "contracts/notes-api/examples/add.json", "words.yaml", "features/notes/other.md", "parts/other/part.md"]) {
    assert.equal(plainPage(descriptionOf(notesFiles), path), null, path);
  }
});

test("the prompt holds each page as a quotation, with the questions for its kind", () => {
  const prompt = readPrompt([
    { path: "features/notes/add.md", kind: "Feature", text: "# Add a note\n\n# Page x" }, { path: "decisions/memory.md", kind: "Decision", text: "# Notes in memory" },
  ]);
  assert.ok(prompt.includes(`# Page features/notes/add.md (Feature)

Questions:

- Who uses this feature, and what do they get?
- What happens, step by step, and who does each step?
- What happens when something goes wrong?

The page:

> # Add a note
>
> # Page x

# Page decisions/memory.md (Decision)

The page:

> # Notes in memory
`), prompt);
});

test("a behaviour of two parts names both", () => {
  const files = { ...notesFiles, "features/notes/add.md": notesFiles["features/notes/add.md"]!.replace("id: 3, part: cli", "id: 3, part: [cli, service]") };
  assert.match(textOf(files, "features/notes/add.md"), /^- `notes add <text>` sends the text to the service and prints the new id\. \(Command line tool and Notes service\)$/m);
});
