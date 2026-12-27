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
  - views
  - harness-fake
  - harness-claude-code
  - store-file
  - workspace-git
  - checks-local
  - scanner-typescript
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/cli/**/*.test.ts"'
---

The command `maket`. `serve` connects the runner with its adapters and starts the server. The other commands use the local API, except these two: `check` reads the files of a project, and `delete-run-data` works only while Maket does not run for the project.

- `serve` uses the real agent, or the simulated agent when it gets a script. When a person must do something first, such as sign in, it says so and writes nothing.
- The settings are in the file `settings.json`, in the folder of all run data. They are read again before each session. A wrong or unknown setting is an error.
- With the setting `traceUrl`, `serve` sends the times of each request, task, session and check to an address that understands OpenTelemetry. They hold names and numbers, and no text of a person or an agent.
- The run data of a project is outside the project. Both hold the same id, so that `serve` notices another project in the same folder.
- `delete-run-data` first says what it deletes, and asks for the name of the project. After an interruption it can be repeated.
