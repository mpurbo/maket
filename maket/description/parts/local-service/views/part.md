---
title: Views
stack: TypeScript on Node 22, pure
paths:
  - packages/views/**
tests:
  - packages/views/**/*.test.ts
uses:
  - contracts
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/views/**/*.test.ts"'
---

What the Build Dashboard shows: the request, the content of each page, what a proposal changes on it, and the positions in every diagram. Also the conversation, the coverage of a source document, the guide, what the agents do now, the trace of a task and run health.
