---
title: Build a task
steps:
  diagram: flow
  list:
    - { id: write, text: "An agent writes tests and code for the task." }
    - { id: run, text: "Maket runs the tests without the new code, and with it." }
    - { id: proven, text: "Do the new tests fail without the code, and do all tests pass with it?", no: third }
    - { id: risk, text: "Does the task touch a risk area, such as code that deletes files?", no: merge }
    - { id: review, text: "Two other agents review the code." }
    - { id: both, text: "Do both approve?", no: third }
    - { id: merge, text: "Maket adds the task to the branch of the request, and tests and checks every part." }
    - { id: green, text: "Do all tests and checks pass?", no: third }
    - { id: done, text: "The task is complete.", end: complete }
    - { id: third, text: "Was this the third attempt?", no: write }
    - { id: failed, text: "The task has failed. Maket does not try it again.", end: failed }
behaviours:
  - { id: 1, part: runner, text: "If a new test passes without the new code, and also on the code from before the request, Maket does not accept the task." }
  - { id: 2, part: runner, text: "If an earlier task of the request has already built a behaviour, its tests must fail on the code from before the request." }
  - { id: 3, part: engine, text: "If a task touches a risk area, Maket merges it only after two other agents have approved it." }
  - { id: 4, part: engine, text: "If a test fails or a review does not approve, a new agent tries again, and gets the reasons of all earlier attempts." }
  - { id: 5, part: engine, text: "After three failed attempts, Maket does not try the task again, and continues with the tasks that do not need it." }
  - { id: 6, part: runner, text: "If the tests of any part fail after a merge, Maket refuses the merge and names the failed test." }
  - { id: 7, part: runner, text: "If the tests of all parts together fail at the end, the main branch stays as it is, and Maket shows you the failed test." }
  - { id: 8, part: runner, text: "A part that has no tests yet does not stop the merge of a task of another part." }
  - { id: 9, part: views, text: "The Build Dashboard shows what each agent does now, which attempt it is, and why the last attempt failed." }
  - { id: 10, part: runner, text: "What an agent reports about its work is only shown, and Maket stores it in no file." }
  - { id: 11, part: runner, text: "If the check command of a part that has files fails after a merge, Maket refuses the merge and names the command." }
  - { id: 12, part: planning, text: "If a behaviour belongs to several parts, Maket accepts a plan only when each of these parts has its own task for it." }
  - { id: 13, part: views, text: "A behaviour of several parts has its own status in each of them, and is complete when it is complete in all of them." }
---

One agent works on a task, in a folder of its own. Maket accepts the task only when its tests prove the new behaviour, and then merges it into the branch of the request.

- **Tests of several parts together** are a task of their own, which comes last. They can pass without new code, because the parts exist already.
- **A failed task** can't be repeated in this version, so its request can't be completed. The Build Dashboard shows why each attempt failed.
