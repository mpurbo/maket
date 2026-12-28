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

You send a request, and Maket turns it into tested code in the main branch of your project. You follow the request and make your decisions on the Build Dashboard, in your browser.

- **The description** is the set of pages in `maket/description` of your project. They say what the system is and does. At the start it can be empty.
- **A part** is a piece of the system that runs or ships separately, such as an app or a service. **The structure** is the parts and the connections between them.
- **A temporary solution** is something simple that works now and must be replaced later, such as notes that are kept only in memory. The Build Dashboard lists it until a later request replaces it.

| Step | Who acts | What goes in | What comes out |
|---|---|---|---|
| 1. Proposal | An agent | Your request, and the description of the system | New and changed pages of the description, and questions for you |
| 2. Your decision | You | The questions, and a diagram of the new structure | Your answers, and your approval or the changes that you request |
| 3. Plan | An agent | The approved description | A list of tasks |
| 4. Build | One agent for each task | The task, and the pages of the description that it needs | Tests and code |
| 5. Complete | Maket | The tested code of all tasks | An updated main branch on your computer |

- **After step 1,** Maket checks that the pages can be read and agree with each other. After step 3, it checks that each new behaviour belongs to exactly one task. If a check finds a problem, a new agent tries again with the problems. After three failed attempts, the request stops.
- **After step 2,** step 3 follows when you approve, or when you give the recommended answers and nothing needs your approval. The agent that wrote the proposal recommends one answer to each question. When you request changes or choose another answer, step 1 starts again with your decision.
- **Step 2 is left out** when there is no question, the structure stays the same, and you did not request changes to an earlier proposal of the same request.
- **During step 4,** Maket runs the tests of each task without the new code and with it. Without it, the new tests must fail. With it, all tests must pass. When an earlier task of the request has built a behaviour already, its tests must fail on the code from before the request instead. A task that touches a risk area, such as code that deletes files, is also reviewed by two other agents. When a review itself fails, for example because the reviewing agent stopped, Maket repeats the review, and the task keeps its attempts. Then Maket adds the task to the branch of the request, and runs the tests of every part again.
- **Some tests check several parts together.** They are a task of their own, which comes last. They may pass without new code, because the parts exist already. Maket runs them again before step 5.
- **When a test fails, or a reviewer does not approve,** the attempt of the task has failed, and a new agent tries again with the reason. After three failed attempts, the task stops and is shown as failed. The request then can't be completed in this version.
- **Sometimes no agent can work,** for example because the usage limit of the plan is reached, the network is lost, the computer sleeps, or nobody is signed in. Maket then starts no agent, and says why it waits. The agents continue their work afterwards, and no attempt has failed. When you must do something first, such as sign in, Maket notifies you.
- **When an agent is missing something,** such as a program, its task waits, and the other tasks continue. You install what is missing and press "Try again".
- **You can limit what a request may cost.** At the limit no agent starts, and Maket asks you for a higher limit.
- **Maket never pushes** to a remote repository.
