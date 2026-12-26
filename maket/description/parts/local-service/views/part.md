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

What the Build Dashboard shows, with the positions in its diagram, the trace of a task and the health of a run.
