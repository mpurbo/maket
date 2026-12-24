---
title: Views
stack: TypeScript on Node 22, pure
paths:
  - packages/views/**
tests:
  - packages/views/**/*.test.ts
uses:
  - contracts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/views/**/*.test.ts"'
---

The data of each page: the overview, the trace of a task and the health of a run.
