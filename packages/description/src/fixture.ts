import type { Files } from "@maket/contracts";

const testCommand = (folder: string): string =>
  `node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "${folder}/test/**/*.test.ts"`;

const endToEndCommand = `node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "e2e/**/*.test.ts"`;

const part = (id: string, title: string, body: string): string => `---
title: ${title}
stack: TypeScript on Node 22
paths:
  - ${id}/**
tests:
  - ${id}/test/**
commands:
  test: '${testCommand(id)}'
---

${body}
`;

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

const object = (properties: Record<string, unknown>): unknown =>
  ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

/** The description of the example project `notes`: path below maket/description -> text. */
export const notesFiles: Files = {
  "system.md": `---
title: Notes
purpose: Save short notes and list them from the terminal.
rules:
  - id: no-direct-access
    text: The command line tool never reads the service's data except through the notes API.
risks:
  - area: personal data
    paths:
      - service/src/store.ts
end_to_end:
  paths:
    - e2e/**
  tests:
    - e2e/**
  commands:
    test: '${endToEndCommand}'
---

A service keeps the notes. A command line tool sends requests to it.
`,

  "features/notes/feature.md": `---
title: Notes
---

A person adds notes from the terminal and lists them later.
`,

  "features/notes/add.md": `---
title: Add a note
contracts:
  - notes-api
behaviours:
  - { id: 1, part: service, text: "If the text is not empty, the service saves the note and answers 201 with its id." }
  - { id: 2, part: service, text: "If the text is empty, the service answers 400 and saves nothing." }
  - { id: 3, part: cli, text: "\`notes add <text>\` sends the text to the service and prints the new id." }
  - { id: 4, part: null, text: "A note added from the terminal appears in the list." }
---

A person saves a short note from the terminal.

1. A person runs \`notes add "Buy milk"\`.
2. The command line tool sends the text to the notes service.
3. The notes service saves the note, and answers with its id.
4. The command line tool prints the id.
`,

  "features/notes/list.md": `---
title: List all notes
contracts:
  - notes-api
behaviours:
  - { id: 1, part: service, text: "The service answers 200 with all notes, oldest first." }
  - { id: 2, part: cli, text: "\`notes list\` prints one note per line." }
---

A person sees all saved notes in the terminal.

1. A person runs \`notes list\`.
2. The command line tool asks the notes service for all notes.
3. The notes service answers with all notes, oldest first.
4. The command line tool prints one note per line.
`,

  "parts/service/part.md": part("service", "Notes service", "Keeps the notes and answers requests over HTTP."),
  "parts/cli/part.md": part("cli", "Command line tool", "Reads the arguments, sends a request to the service and prints the answer."),

  "contracts/notes-api/contract.md": `---
title: Notes API
producer: service
consumers:
  - cli
stability: internal
---

HTTP with JSON bodies. Each example is one request and its response.
`,

  "contracts/notes-api/schema.json": json({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    ...(object({
      request: object({
        method: { enum: ["GET", "POST"] },
        path: { const: "/notes" },
        body: { anyOf: [{ type: "null" }, object({ text: { type: "string" } })] },
      }),
      response: object({
        status: { enum: [200, 201, 400] },
        body: {
          anyOf: [
            object({ id: { type: "string" } }),
            object({ error: { type: "string" } }),
            { type: "array", items: object({ id: { type: "string" }, text: { type: "string" } }) },
          ],
        },
      }),
    }) as object),
  }),
  "contracts/notes-api/examples/add.json": json({
    request: { method: "POST", path: "/notes", body: { text: "Buy milk" } },
    response: { status: 201, body: { id: "1" } },
  }),
  "contracts/notes-api/examples/add-empty.json": json({
    request: { method: "POST", path: "/notes", body: { text: "" } },
    response: { status: 400, body: { error: "The text is empty." } },
  }),
  "contracts/notes-api/examples/list.json": json({
    request: { method: "GET", path: "/notes", body: null },
    response: { status: 200, body: [{ id: "1", text: "Buy milk" }, { id: "2", text: "Call Ana" }] },
  }),
};
