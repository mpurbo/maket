---
title: Fake harness
stack: TypeScript on Node 22
paths:
  - adapters/harness-fake/**
tests:
  - adapters/harness-fake/**/*.test.ts
uses:
  - contracts
  - conformance
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "adapters/harness-fake/**/*.test.ts"'
---

A Harness that plays prepared steps in place of a real agent.
