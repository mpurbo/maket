---
title: Command line
stack: TypeScript on Node 22
paths:
  - packages/cli/**
tests:
  - packages/cli/**/*.test.ts
uses:
  - contracts
  - description
  - engine
  - runner
  - server
  - harness-fake
  - store-file
  - workspace-git
  - checks-local
  - scanner-typescript
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/cli/**/*.test.ts"'
---

The command `maket`. `serve` connects the runner with its adapters and starts the server. The other commands use the local API, except `check`, which reads the files of a project.
