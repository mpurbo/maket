---
title: Runner
stack: TypeScript on Node 22
paths:
  - packages/runner/**
tests:
  - packages/runner/**/*.test.ts
uses:
  - contracts
  - description
  - planning
  - attention
  - engine
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/runner/**/*.test.ts"'
---

Carries out the effects that the engine asks for, through the ports, and writes every event to the log. What an agent reports about its work is kept in memory only. It also holds the prompts of the agents and the templates of the pages. See the decision 0002-the-log-is-the-source-of-the-state.
