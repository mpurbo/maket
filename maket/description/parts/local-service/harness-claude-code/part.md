---
title: Claude Code
stack: TypeScript on Node 22
paths:
  - adapters/harness-claude-code/**
tests:
  - adapters/harness-claude-code/**/*.test.ts
uses:
  - contracts
  - conformance
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "adapters/harness-claude-code/**/*.test.ts"'
---

A Harness that starts Claude Code as a program of its own for each session, and reads its output line by line. A session that is stopped also loses every process that it started.

- When the usage limit of the plan is reached, the service does not answer, or nobody is signed in, the session is interrupted and not failed.
- The sandbox allows more only when the part needs it. With Swift, the agent can write to the temporary folder of the account. With the iOS simulator, `xcodebuild` and `xcrun simctl` also run outside the sandbox.
- Tests play recorded output. Only the files in `experiments` and `src/real.ts` start the real program. A person starts them, and they cost money.
