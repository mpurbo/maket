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

Reads the pages of a description and checks them: their headers, the steps, and how the text is written. It also divides a source document into entries, and checks its coverage and the guide. It compares two versions, finds structural changes, and compares the description with the imports in the code.
