---
title: Description
stack: TypeScript on Node 22, pure
paths:
  - packages/description/**
tests:
  - packages/description/**/*.test.ts
uses:
  - contracts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/description/**/*.test.ts"'
---

Reads and checks the pages of a description, compares two versions, finds structural changes, and compares the description with the imports in the code.
