---
title: Get a proposal
contracts:
  - local-api
steps:
  diagram: sequence
  outside:
    - You
    - Agent
  list:
    - { id: send, from: You, to: server, text: "You send the request, with the command `request`." }
    - { id: give, from: server, to: runner, text: "The server gives the request to the runner." }
    - { id: start, from: runner, to: Agent, text: "The runner starts an agent with the request and the pages of the description." }
    - { id: return, from: Agent, to: runner, text: "The agent returns new and changed pages, and questions for you." }
    - { id: check, from: runner, to: description, text: "The runner asks the module Description to check the pages." }
    - { id: problems, from: description, to: runner, text: "Description returns the problems in the pages, and what changes in the structure." }
    - { id: again, back: start, text: "If the pages have problems, a new agent starts. After three failed attempts, the request stops." }
    - { id: read, from: runner, to: Agent, text: "The runner starts another agent, which sees only the changed pages, and asks it fixed questions about them." }
    - { id: answers, from: Agent, to: runner, text: "The agent returns its answers, and says what is not clear." }
    - { id: rewrite, back: start, text: "If something is not clear, a new agent writes the proposal again. This happens once. If that fails, the earlier proposal counts." }
    - { id: ready, from: runner, to: server, text: "The runner reports that the proposal is ready, and what is still not clear." }
    - { id: show, from: server, to: web, text: "The server sends the proposal and its questions." }
    - { id: see, from: web, to: You, text: "The Build Dashboard shows you the questions, the diagram and the changed pages." }
behaviours:
  - { id: 1, part: engine, text: "If Maket finds a problem in the pages of a new proposal, a new agent tries again with this problem, and after three failed attempts the request stops." }
  - { id: 2, part: runner, text: "The agent that reads the changed pages gets these pages and nothing else." }
  - { id: 3, part: engine, text: "If the reading agent does not understand something, the proposal is written again once, and the pages are read again." }
  - { id: 4, part: engine, text: "If something is still not clear after that, Maket shows it to you, and the request continues." }
  - { id: 5, part: engine, text: "If the reading agent fails, the request continues without its answers." }
  - { id: 6, part: engine, text: "If the proposal can't be written again without problems, the request continues with the earlier version of it." }
  - { id: 7, part: description, text: "If two pages of a proposal use the same sentence to link to another page, Maket accepts both." }
---

You send a request, and get a proposal: new and changed pages of the description, and questions about choices that are costly to undo. The request can also have [a source document](source.md). Maket checks the pages before you see them, and another agent reads them as a person would who has never seen the project.
