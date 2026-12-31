---
title: Ask a question about a proposal
contracts:
  - local-api
behaviours:
  - { id: 1, part: engine, text: "If you ask a question about a proposal, an agent answers it, and the proposal stays the same and still waits for you." }
  - { id: 2, part: engine, text: "If you decide before the answer arrives, the request continues, and the late answer is kept." }
  - { id: 3, part: engine, text: "If no agent can answer after three attempts, Maket says so, and the proposal still waits for you." }
  - { id: 4, part: server, text: "While an agent answers a question, Maket refuses the next one and says why." }
  - { id: 5, part: runner, text: "The agent that answers gets the request, the description, the proposal and your earlier questions, and it can't change a file." }
  - { id: 6, part: views, text: "The conversation shows in their order what you sent and decided, and what the agents proposed and answered." }
---

You can ask what a proposal means before you decide about it. Press "Ask a question" on the Build Dashboard, or use the command `ask` in the terminal. You can already decide while an agent writes the answer.

- **A question changes nothing.** If the proposal should change, request changes. The agent that writes the next proposal also gets your questions and their answers.
- **The conversation** has an address of its own. It shows everything about the last request, also the proposals that were replaced.
