---
title: Continue after an interruption
behaviours:
  - { id: 1, part: engine, text: "If the usage limit of your plan is reached, the interrupted agents continue their own work after the reset." }
  - { id: 2, part: engine, text: "An interruption does not count as a failed attempt." }
  - { id: 3, part: engine, text: "While no agent can start, Maket continues with tests and merges." }
  - { id: 4, part: runner, text: "If nobody is signed in, Maket notifies you once, and continues by itself after somebody has signed in." }
  - { id: 5, part: engine, text: "If an agent is missing a program, only its task waits, and the agent continues after you press \"Try again\"." }
  - { id: 6, part: engine, text: "If a request has reached its spending limit, no agent starts until you set a higher limit." }
  - { id: 7, part: runner, text: "If Maket was stopped at any moment, it continues the request to its end after the next start." }
---

A request can take hours, so it must continue when something stops it. The Build Dashboard always says why Maket waits, and what you can do.

- **Maket continues by itself** after a lost network, a computer that was asleep, a restart, or a usage limit of the plan that was reset.
- **You must act first** when nobody is signed in, when an agent is missing something such as a program, or when the request has reached the spending limit that you set.
