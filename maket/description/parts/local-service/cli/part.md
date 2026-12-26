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

The command `maket`. `serve` connects the runner with its adapters and starts the server. The other commands use the local API, except these two: `check` reads the files of a project, and `delete-run-data` works only while Maket does not run for the project.

- The run data of a project is outside the project. Both hold the same id, so that `serve` notices another project in the same folder.
- `delete-run-data` first says what it deletes, and asks for the name of the project. After an interruption it can be repeated.
