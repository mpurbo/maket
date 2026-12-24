---
title: File store
stack: TypeScript on Node 22
paths:
  - adapters/store-file/**
tests:
  - adapters/store-file/**/*.test.ts
uses:
  - contracts
  - conformance
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "adapters/store-file/**/*.test.ts"'
---

A Store that appends each event as one line of JSON to a file.
