---
title: Attention
stack: TypeScript on Node 22, pure
paths:
  - packages/attention/**
tests:
  - packages/attention/**/*.test.ts
uses:
  - contracts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/attention/**/*.test.ts"'
---

The rules for what reaches the owner: questions, the approval of a structure, risk areas and temporary solutions.
