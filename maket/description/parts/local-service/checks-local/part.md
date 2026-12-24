---
title: Local checks
stack: TypeScript on Node 22
paths:
  - adapters/checks-local/**
tests:
  - adapters/checks-local/**/*.test.ts
uses:
  - contracts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "adapters/checks-local/**/*.test.ts"'
---

Runs the test and check commands of a project on this computer, stops them at their time limit, and reads the JUnit report.
