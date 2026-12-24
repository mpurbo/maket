---
title: Maket
purpose: Turn a request into working software with coding agents, and keep the owner informed about the structure while it happens.
rules:
  - id: pure-core
    text: The parts description, planning, attention, engine and views are pure. They import no module of Node except node:path/posix, and they read no clock, file, environment variable or random number.
  - id: contracts-only
    text: A part depends on contracts and never on the inside of another part. Only runner, server and cli connect parts.
  - id: plain-data
    text: Everything that crosses a port is plain data with a schema.
  - id: never-push
    text: Maket never pushes to a remote repository.
risks:
  - area: secrets
    paths:
      - packages/server/src/auth.ts
      - packages/cli/src/config.ts
  - area: deletion
    paths:
      - adapters/workspace-git/**
---

Maket is at milestone 1. It works with a scripted fake in place of a real agent.

A run goes from a request to merged, tested code:

1. **Shape.** A session proposes a change of the description, and asks its questions.
2. **Approve.** The owner answers the questions, and approves the structure when it changes.
3. **Plan.** A session proposes tasks. Code checks them.
4. **Build.** Each task gets its own folder and its own session. Code proves that the new tests failed before the task and pass after it.
5. **Merge.** Tasks merge into the branch of the change, one at a time, and all tests run after each merge.
6. **Close.** The branch merges into the local main branch.

The engine decides each of these steps, and the runner carries it out. Each part has one page under `parts`.
