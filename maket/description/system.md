---
title: Maket
purpose: Turn a request into working software with coding agents, and keep the owner informed about the structure while it happens.
rules:
  - id: pure-core
    text: The parts description, planning, attention, engine and views are pure. They import no module of Node except node:path/posix, and they read no clock, file, environment variable or random number.
  - id: contracts-only
    text: A part depends on contracts and never on the inside of another part. Only runner, server and cli connect parts.
  - id: plain-data
    text: Everything that crosses a port is plain data with a schema.
  - id: never-push
    text: Maket never pushes to a remote repository.
risks:
  - area: secrets
    paths:
      - packages/server/src/auth.ts
      - packages/cli/src/config.ts
  - area: deletion
    paths:
      - adapters/workspace-git/**
      - packages/cli/src/delete.ts
      - packages/cli/src/run-data.ts
---

You send a request, and Maket turns it into tested code in the main branch of your project. Coding agents write the pages, the code and the tests. You follow the request and make your decisions on the Build Dashboard, in your browser.

Maket keeps a description of your system: pages in the folder `maket/description` of your project, which say what the system is and does now. At the start it can be empty. The description names the parts of the system, such as an app or a service, and the contracts between them. A contract is what one part offers to other parts, for example an API. The parts and their contracts are the structure of the system.

| Step | Who acts | What goes in | What comes out |
|---|---|---|---|
| 1. Proposal | An agent | Your request, and the description of the system | New and changed pages of the description, and questions for you |
| 2. Your decision | You | The questions, the diagram of the structure, and the changed pages | Your answers, and your approval or the changes that you request |
| 3. Plan | An agent | The approved description | A list of tasks |
| 4. Build | One agent for each task | The task, and the pages of the description that it needs | Tests and code |
| 5. Complete | An agent, and Maket | The tested code of all tasks | A guide for operating the product that Maket has followed, and an updated main branch on your computer |

[Carry out a request](features/request/feature.md) describes these steps, and what happens when something goes wrong.

Sometimes an agent builds a temporary solution: something simple that works now and must be replaced later, such as notes that are kept only in memory. The Build Dashboard lists it until a later request replaces it.
