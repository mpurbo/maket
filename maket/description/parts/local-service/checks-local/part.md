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

Runs the test and check commands of a project on this computer, stops them at their time limit, and reads their reports. A report is in the format of JUnit, or it is the report folder of the iOS simulator. It also follows the steps of a guide, and ends the programs that they start, even when Maket was killed.
