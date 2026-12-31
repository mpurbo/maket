---
title: Decide about a proposal
contracts:
  - local-api
behaviours:
  - { id: 1, part: engine, text: "If a proposal asks a question or needs an approval, Maket waits for you and notifies you once." }
  - { id: 2, part: attention, text: "If a proposal asks no question and leaves the structure as it is, it needs no approval." }
  - { id: 3, part: engine, text: "If you approve with the recommended answers, Maket adds the pages of the proposal to the branch of the request." }
  - { id: 4, part: engine, text: "If you choose another answer than the recommended one, an agent writes the next proposal with your answer." }
  - { id: 5, part: engine, text: "If you request changes, an agent writes the next proposal with your text, also when you left a question open." }
  - { id: 6, part: runner, text: "If you sent a proposal back, the next one waits for your approval, also when the structure stays the same." }
  - { id: 7, part: server, text: "If you decide about a proposal that no longer waits, Maket refuses the decision and says why." }
  - { id: 8, part: views, text: "If a proposal changes the glossary, Maket shows each word that is new, changed or removed." }
  - { id: 9, part: views, text: "The texts of parts and decisions in a proposal are shown with their links and code, and not as Markdown." }
  - { id: 10, part: views, text: "Each new decision in a proposal says where it comes from: the request, an answer of yours, or the agent itself." }
  - { id: 11, part: engine, text: "If you say that Maket did not need to ask you, or should have asked you, this is stored and changes nothing in the request." }
---

You decide whether Maket builds a proposal. You can do it on the Build Dashboard, or in the terminal with the command `decide`.

1. The Build Dashboard shows the questions, a diagram of the structure, each page that the proposal changes, the glossary, and the decisions that the agent made.
2. You choose an answer to each question. The agent recommends one answer, and wrote the proposal for it.
3. You approve the proposal, or you write what should change.
4. Maket builds an approved proposal. Otherwise an agent writes the next one, and you decide again.
