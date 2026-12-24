---
title: The log is the source of the state
---

- **Decision:** The runner appends every command, fact and decision to a log, and counts an event only after it is stored. The state is the result of applying all events in order. Nothing else stores state.
- **Reason:** After a crash or a restart, Maket reads the log and continues. Effects that have no result yet are carried out again, so each effect must be safe to repeat.
- **Where:** The log is outside the repository of the project, so that cleaning the repository can't destroy a run.
