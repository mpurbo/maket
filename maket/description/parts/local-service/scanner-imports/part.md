---
title: Import scanner
stack: TypeScript on Node 22
paths:
  - adapters/scanner-imports/**
tests:
  - adapters/scanner-imports/**/*.test.ts
uses:
  - contracts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "adapters/scanner-imports/**/*.test.ts"'
---

A Scanner that reads the imports in the code and says which part imports from which. It has one reader for each language: TypeScript with JavaScript, Swift, and Python.

A part is named as not checked in each of these cases:

- It has no code in one of these languages.
- It also has code in another language, such as Kotlin.
- One of its files can't be read.
- Its Swift code is in the same module as that of another part. Swift needs no import there.
