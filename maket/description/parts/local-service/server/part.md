---
title: Server
stack: TypeScript on Node 22
paths:
  - packages/server/**
tests:
  - packages/server/**/*.test.ts
uses:
  - contracts
  - runner
  - views
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/server/**/*.test.ts"'
---

The local API on 127.0.0.1, protected by a token. It also serves the files of the Build Dashboard.
