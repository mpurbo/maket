---
title: Contracts
stack: TypeScript on Node 22
paths:
  - packages/contracts/**
tests:
  - packages/contracts/**/*.test.ts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/contracts/**/*.test.ts"'
---

The types and schemas of events, effects, ports, pages of the description and API messages. It holds no logic, except how a command is written for a shell. Every other part may use it.
