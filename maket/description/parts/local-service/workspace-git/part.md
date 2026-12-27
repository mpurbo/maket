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

A Workspace that uses git worktrees: one branch for a request, one folder for each task. It never pushes.

When the owner has set a shared folder, a complete request ends with a copy of main in it: plain files without git data, which another account can read. The copy is written beside the old one and then replaces it, so that nobody sees half of it. A folder that Maket did not make for this project is not changed.

It also keeps two things in the git data of the project, where they are never committed: the id of the project in the setting `maket.projectid`, and the commit before the first request in `refs/maket/start`. With `--restore-main`, the command line returns main to that commit, after a backup branch is made.
