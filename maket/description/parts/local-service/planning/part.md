---
title: Planning
stack: TypeScript on Node 22, pure
paths:
  - packages/planning/**
tests:
  - packages/planning/**/*.test.ts
uses:
  - contracts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/planning/**/*.test.ts"'
---

Checks the tasks that an agent proposes, says which tasks can start, and puts together the context of a task.
