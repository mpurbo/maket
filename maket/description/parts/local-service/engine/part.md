---
title: Engine
stack: TypeScript on Node 22, pure
paths:
  - packages/engine/**
tests:
  - packages/engine/**/*.test.ts
uses:
  - contracts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/engine/**/*.test.ts"'
---

`decide` chooses every next step of a run, and `apply` gives the state after an event. See the decision 0001-one-pure-function-decides.
