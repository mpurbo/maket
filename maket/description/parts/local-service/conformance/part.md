---
title: Conformance suites
stack: TypeScript on Node 22
paths:
  - packages/conformance/**
tests:
  - packages/conformance/**/*.test.ts
uses:
  - contracts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/conformance/**/*.test.ts"'
---

The tests that every adapter of a port must pass: Harness, Store and Workspace. It is used only by tests.
