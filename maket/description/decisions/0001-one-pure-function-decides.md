---
title: One pure function decides
---

- **Decision:** `decide(state, event)` in the engine chooses every next step of a run. It returns events and effects as plain data, and it reads no clock, file or random number.
- **Reason:** Every decision can be tested without a file system, git or an agent. A run can be replayed from its log, and a failure can be reproduced from the events before it.
- **Cost:** The engine can't call anything. Each thing that it needs from outside is an effect, and its result comes back as an event.
