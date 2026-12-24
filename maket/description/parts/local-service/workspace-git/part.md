---
title: Git workspace
stack: TypeScript on Node 22
paths:
  - adapters/workspace-git/**
tests:
  - adapters/workspace-git/**/*.test.ts
uses:
  - contracts
  - conformance
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "adapters/workspace-git/**/*.test.ts"'
---

A Workspace that uses git worktrees: one branch for a change, one folder for each task. It never pushes.
