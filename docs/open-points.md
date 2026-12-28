# Open points after milestone 2

This page collects what is still open: questions for the owner, known limits, and notes for later milestones. It began with the build of milestone 1. Each later milestone removed what it solved, and added its own points.

The number in brackets is the task of the plan where the point came up. "1b" or "2" stands before the tasks of milestones 1b and 2.

- Plan of milestone 1: `docs/superpowers/plans/2026-12-24-milestone-1.md`
- Plan of milestone 1b: `docs/superpowers/plans/2026-12-26-milestone-1b.md`. Its list 2 says what happened to each point of milestone 1.
- Plan of milestone 2: `docs/superpowers/plans/2026-12-27-milestone-2.md`. Its list 2 says what happened to each point of milestone 1b.

## Questions for the owner

There is no new question from milestone 2.

## Answers of the owner

These answers on milestone 1 still count for later milestones:

1. **A failed task blocks its request.** This is acceptable until milestone 4. Since milestone 1b, `delete-run-data` is a way out.
2. **Git hooks.** Maket runs only the hooks that the global or system setting `core.hooksPath` names. Hooks that git copies into each new repository from `init.templateDir` do not run for Maket's commits, because an agent could have written files there. A secret scan must therefore be set through `core.hooksPath`.
3. **A temporary solution has no button.** It has a list of its own.
4. **The approval of a structure has no recommended button.** It is the owner's own decision.
5. **A review that fails does not count as a failed attempt of the task.** The review is repeated. Milestone 2 built this.
6. **An agent can move every branch of the project, also `main`.** This stays an open point, see "The real agent". (2026-12-27)
7. **One notification when the agent can't be started or nobody is signed in,** and none for a crash that solves itself. Milestone 2 built this. (2026-12-27)

## Known limits

### The real agent

- **An agent can move every branch of the project, also `main`.** The sandbox allows it, because the working folders of all tasks share one git repository. A separate repository for each task would prevent it. (2, 1)
- **The plan limit was tested only with prepared data,** because it can't be caused on purpose. The first real one comes in part 10 of the runbook. (2, 3)
- **The cost of an agent that was stopped, or that reached the plan limit, is not known.** Without a spending limit it is left out. With one, Maket estimates it from the tokens and from what earlier agents of the request cost, or counts the whole share when it knows no price. So the shown cost can be too low or too high. When Maket itself is killed, the cost of the agents that ran is lost. (2, 1, 9, final review)
- **Nobody has tried what happens at the plan limit when usage credits are on.** Maket stops an agent each time that Claude Code says `rejected`, also when it says that extra usage is in use. So Maket waits, and no money is spent, although the owner wanted to go on. If Claude Code says something else, the agents go on and cost money. (2, final review)
- **What an agent is missing is known only when the agent says so.** An agent that works around a missing program is not noticed. (2, 6)
- The owner can't refuse what an agent asks for. The task waits until it is there, or until the run data is deleted. (2, 15)
- **All roles share one gate.** While one agent waits, no other starts. This is right as long as all roles use the same harness. (2, 7)
- All agents share one folder for packages, so one agent could change a package that another one uses later. (2, 4)
- Installing packages in the sandbox was tried with npm and with pnpm 11. pnpm 10 and older, `cargo` and `pip` were not tried. (2, 4)
- New packages are logged for `package.json` only. Lock files, `overrides`, `pnpm-workspace.yaml` and packages of Python or Rust are not looked at. A version `catalog:` or `workspace:` is not listed as new, because it stands in another file. (2, 11)
- The rule that no script of a package runs covers npm and pnpm only. It was tried with npm, pnpm 9 and pnpm 12. (2, 11, final review)
- A file `.npmrc` in the project can still name another registry for the packages of one organisation, with a line such as `@name:registry=`. The check of new packages does not see it. (2, final review)
- **The notification about an agent that can't be started believes one answer.** When the check fails by chance, for example while Claude Code is updated, the owner gets one notification too many. When the agent then fails three times in a row, there is a second one, because a button must be pressed. (2)
- Notifications reach the owner only while the Build Dashboard is open in a tab. (2)
- Only a sign-in with `claude.ai` counts as a plan. With another way to sign in, the Build Dashboard does not say that a plan covers the cost, and there is no spending limit until the owner sets one, although each use may cost money. (2, 12, final review)
- After the final review, two real sessions were not repeated, because the plan allows real sessions only in tasks 1 and 4: a model that does not exist, and a prompt that is too long. Both are in `adapters/harness-claude-code/src/real.ts` and should cost nothing. (2, final review)

### Time, battery and traces

- The page `health` counts only the time in which a proposal waited for the owner. The line "Time" of the Build Dashboard also counts the time in which a task waited for "Try again" or for a higher spending limit. So the two numbers differ. (2, 12)
- While Maket waits for the battery, it shows the level at which the wait began. (2, 10)
- "To repeat it" works only until the next attempt of the task begins, because each attempt gets a new folder. A merge that was refused has no such line. (2, 14)
- A step that ends in the moment in which Maket crashes is missing in the traces. The log has it. (2, 14)

### The shared folder

- The separate account protects the owner's files only as long as the product is not started in the owner's own account. The guide of milestone 3 and part 10.8 of the runbook start it there, so decide how this should be done. (2, 15)
- Files with `export-ignore` in `.gitattributes` are not in the copy. (2, 13)

### Run data

- **"No record" stays until a request changes the feature.** After the run data was deleted, Maket does not know the test results of the code in main, and it does not run the tests again to find out. (1b, 11)
- A request that stops after its proposal was saved leaves the features that it changes as "No record", although main still holds the old, tested code. (1b, 5)
- A failed task has no other way out than `delete-run-data` until milestone 4. The same is true when the tests across all parts fail at each attempt to finish. (1b, 5)
- `delete-run-data` lets git forget working copies whose folder is gone (`git worktree prune`). A working copy of the owner on a disk that is not connected at that moment is forgotten too. `git worktree lock` prevents this. (1b, 11)
- `--restore-main` refuses when files have changes that are not committed, also when another branch is checked out and nothing could be lost. (1b, 11)
- When a start is interrupted while Maket moves the run data of another project aside, the rest goes to a second folder `-old-<n>`, and the message names only that one. (1b, 10)
- A log that milestone 1b has written can't be opened with milestone 1, and a log that milestone 2 has written can't be opened with milestone 1b. (1b, 2)
- `delete-run-data` leaves the line about `maket/` in `.git/info/exclude` of the project. (2, 11)
- When two working copies of one repository (`git worktree`) both have run data, `delete-run-data` keeps the branches of all requests, because the copies share them. The last deletion removes them. (1b, final review)
- `--restore-main` takes a file that was renamed only in upper or lower case, such as `Readme.md` to `README.md`, for a file that is not in git, and refuses. This happens on disks that ignore case, as on macOS. Nothing is lost. (1b, final review)
- A clone without the full history (`git clone --depth`) with run data of milestone 1 counts as another project. The run data is only moved aside. (1b, final review)

### Reading imports

- The scanner does not see `require()`, `import("x").T` inside a type, path aliases from `tsconfig.json`, or `#name` imports. A forbidden import that is written in one of these ways passes. (2)
- A part with a file that can't be read is listed as "imports not checked". Only `check` prints this note. The Build Dashboard does not show it yet, although the design asks for it. (2, 10)

### The description

- Whether a changed contract "breaks" its users is a rough rule: a changed schema, a changed or removed example, a changed producer, or a removed part or contract. Milestone 4 adds a real compatibility check. (3)
- A decision is given to a task only when the text of its part, a contract or a rule names the id of the decision. (4)
- A project without a description, or with one that can't be read, gets a Build Dashboard whose title says so. The problems are in the text below it, because there is no field for problems. Milestone 3 should add one. (12)
- Maket's own description has no feature pages, so its own diagram shows parts without features. (14)
- The Build Dashboard believes the agent about temporary solutions. When an agent says that it replaced one, the entry leaves the list, and no test proves it. (1b, 3)

### Proof that tests failed first

- The tests of an end-to-end task need not fail before the task, because the parts that they test are merged already. An end-to-end test that proves nothing is accepted. A review, or a broken copy of a part, could check this later. (9)
- When a behaviour had tests before the task, one failing test is enough. (9)
- When the tests of a behaviour pass before the task, they must fail on the code from before the request. Only the files that the page of the part names as tests are copied there. So a test can also fail there because a helper file of an earlier task is missing. (2, first real run)
- A reviewer is not told which behaviours belong to other tasks. It could refuse a task because of something that a later task builds. (2, first real run)

### Running commands

- A process that leaves its process group on purpose is not stopped at the time limit. (9)
- A check that runs when the engine is killed keeps running until it ends by itself. (9)

### The run

- The rule for "which tasks are ready" and the entry of a temporary solution exist twice: in the engine, and in planning and attention. A module may not import another module. A test in the runner compares them. (6)
- After a request is complete, its branch `maket/<request>` stays in the project until the run data is deleted. (7)
- When the main branch has commits that the request lacks, Maket can't complete the request, and shows the git commands that solve it. The owner runs them. (7)
- The log grows without limit, and holds each proposal three times. (final review)

### The Build Dashboard and the command line

- **Drawing in the browser has no automatic test.** The content, the positions in the diagram and the rules of the buttons are tested. The drawing was checked by hand in Chrome, in a light and a dark version. (1b, 9)
- A browser keeps at most six connections to one address, and each open tab of the Build Dashboard uses one. A seventh tab waits until another one is closed. (1b, 9)
- When another browser tab or the terminal decides, a text that was half typed under "Request changes" is not shown for the next proposal. (1b, final review)
- The Build Dashboard does not explain the word "contract", and it names the features of a new part only after a click. A new reader noticed both. (1b, 12)
- The token is part of the address that `serve` prints, so it stays in the history of the terminal and of the browser. (final review)

## Notes for later milestones

### Every milestone that adds a harness

- An adapter reports in `usage` only what this start of the session used, also when it continues an earlier one. Claude Code reports a total of the whole conversation, so its adapter uses another field. (2, 1)
- **What was tried with the sandbox of macOS (`sandbox-exec`), with reading the home folder forbidden:** shell commands were stopped. `swift test` needs `--disable-sandbox`, because Swift starts a sandbox of its own and macOS does not allow one inside another. `xcodebuild test` built the code, but the tests did not finish in 10 minutes. Without the sandbox they took about 35 seconds. A program started with `simctl spawn` read and wrote the home folder. An agent that runs such commands itself will have the same problems in its sandbox. Test commands that Maket starts have no sandbox. (2026-12-25)

### Milestone 3: pages of the description, and more on the Build Dashboard

- Add a field for problems to the Build Dashboard, and show "imports not checked" there. (2, 12)
- The diagram shows top-level parts only. A feature page that has only end-to-end behaviours belongs to no part, so the Build Dashboard does not show it. (11)
- The health view counts all sessions in "tokens per merged task", also those for proposals and plans. (11)
- The time spent waiting for the owner ends when work starts again. A wait that is not over counts until the last event, because the views have no clock. (11)
- What the owner says about the Build Dashboard in `docs/feedback/milestone-1b.md` goes into the plan of this milestone.
- The field `repo` on the page of a part is in the design, but not in the code. (1b, plan)

### Milestone 4: the full build loop

- Completing a request without its failed tasks. See answer 1. (6)
- The limit of about 400 changed lines for a task is in the design, but the code checks only the limit of 8 steps. (1b, plan)
- A real compatibility check for contracts. (3)
- A contract inside one top-level part is not a structural change, so the owner is not asked about it. Check that this is still right when contracts can change during a run. (3)
- A task becomes exactly one commit, and a merge copies it onto the branch of the request, so the history is one line without merge commits. Merge groups must fit this. (7)
- **A behaviour names exactly one part, or none.** A product with separate apps for iOS and Android needs the same behaviour in two parts, each with its own proof and its own status. This changes the header of the feature pages, so decide it before such a product has many pages. (owner's choice for the first product, 2026-12-25)
- **A test that does not compile counts as "failed first".** On the commit before the task it writes no report, so no test passes too early. In a compiled language almost every new test ends like this, so the proof only shows that the code did not exist. Decide if that is enough. (tried with Swift, 2026-12-25)
- **What was tried with Swift 6.4:** `swift test --xunit-output` writes the name of the test function and not its display name, so the id must be in the function name, written between backticks. The report of Swift Testing gets a file name that ends in `-swift-testing.xml`, so the test command must copy it to `$MAKET_REPORT`. With both, the check adapter works as it is. (2026-12-25)
- **What was tried with tests in the iOS simulator:** `xcodebuild test` runs a Swift package in the simulator without an Xcode project, and the ids stay in the test names. It writes an `.xcresult` folder and no JUnit report, so the test command needs a small converter that reads `xcrun xcresulttool get test-results tests`. The converter was not written. (2026-12-25)
- **What was tried with Python 3.12 and pytest:** a function name can't hold brackets, so a fixture in `conftest.py` puts the ids of a marker into the report with `record_xml_attribute`. pytest calls this function experimental, so pin the version. The check adapter works as it is, and a test file that can't be imported counts as failed. `import-linter` refuses a forbidden import with an exit code, so it can be the check command of a part. (2026-12-25)
- **Not tried:** Kotlin. In Rust, the compiler refuses brackets in the name of a test function, so Rust would need a converter. (2026-12-25)
