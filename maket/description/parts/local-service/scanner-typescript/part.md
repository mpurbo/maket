---
title: TypeScript scanner
stack: TypeScript on Node 22
paths:
  - adapters/scanner-typescript/**
tests:
  - adapters/scanner-typescript/**/*.test.ts
uses:
  - contracts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "adapters/scanner-typescript/**/*.test.ts"'
---

A Scanner that reads the imports of TypeScript and JavaScript files and says which part imports from which.
