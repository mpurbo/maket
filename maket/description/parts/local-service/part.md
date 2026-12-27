---
title: Local service
stack: TypeScript 7, run by Node 22 without a build step
paths:
  - packages/**
  - adapters/**
tests:
  - packages/**/*.test.ts
  - adapters/**/*.test.ts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "{packages,adapters}/**/*.test.ts"'
  check: pnpm types
---

One process on the owner's computer. It runs the engine, stores the log, and answers the Build Dashboard and the command line through the local API.

- **Pure core:** description, planning, attention, engine, views.
- **Shell:** runner, server, cli.
- **Adapters, one or more for each port:** harness-claude-code, harness-fake, store-file, workspace-git, checks-local, scanner-typescript.
- **Shared:** contracts, and conformance for tests.

The field `uses` on the page of each part lists what the part may import.
