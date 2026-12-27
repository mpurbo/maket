---
title: Simulated agent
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

A Harness that returns prepared results from a script in place of a real agent. A step of the script can name a text that the instructions to the agent must contain. The first step that fits is used.
