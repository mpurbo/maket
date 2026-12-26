# Open points after milestone 1b

This page collects what is still open: questions for the owner, known limits, and notes for later milestones. It began with the build of milestone 1. The build of milestone 1b removed what it solved, and added its own points.

The number in brackets is the task of the plan where the point came up. "1b" stands before the tasks of milestone 1b.

- Plan of milestone 1: `docs/superpowers/plans/2026-12-24-milestone-1.md`
- Plan of milestone 1b: `docs/superpowers/plans/2026-12-26-milestone-1b.md`. Its list 2 says what happened to each point of milestone 1.

## Questions for the owner

There is no new question from milestone 1b.

## Answers of the owner

These answers on milestone 1 still count for later milestones:

1. **A failed task blocks its request.** This is acceptable until milestone 4. Since milestone 1b, `delete-run-data` is a way out.
2. **Git hooks.** Maket runs only the hooks that the global or system setting `core.hooksPath` names. Hooks that git copies into each new repository from `init.templateDir` do not run for Maket's commits, because an agent could have written files there. A secret scan must therefore be set through `core.hooksPath`.
3. **A temporary solution has no button.** It has a list of its own.
4. **The approval of a structure has no recommended button.** It is the owner's own decision.
5. **A review that fails does not count as a failed attempt of the task.** The review is repeated. Build this in milestone 2.

## Known limits

### Run data

- **"No record" stays until a request changes the feature.** After the run data was deleted, Maket does not know the test results of the code in main, and it does not run the tests again to find out. (1b, 11)
- A request that stops after its proposal was saved leaves the features that it changes as "No record", although main still holds the old, tested code. (1b, 5)
- A failed task has no other way out than `delete-run-data` until milestone 4. The same is true when the tests across all parts fail at each attempt to finish. (1b, 5)
- `delete-run-data` lets git forget working copies whose folder is gone (`git worktree prune`). A working copy of the owner on a disk that is not connected at that moment is forgotten too. `git worktree lock` prevents this. (1b, 11)
- `--restore-main` refuses when files have changes that are not committed, also when another branch is checked out and nothing could be lost. (1b, 11)
- When a start is interrupted while Maket moves the run data of another project aside, the rest goes to a second folder `-old-<n>`, and the message names only that one. (1b, 10)
- A log that this version has written can't be opened with milestone 1. (1b)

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

### Running commands

- A process that leaves its process group on purpose is not stopped at the time limit. (9)
- A check that runs when the engine is killed keeps running until it ends by itself. (9)
- After each merge, the test command of every part runs. A part that has no files yet must have a test command that succeeds without tests. (10)
- The checks of two tasks, or of a task and a merge, can run at the same time. The tests of a project must not use the same fixed port or file. (10)

### The run

- A review that crashes counts as a review that does not approve, so the task is built again. See answer 5. (6)
- The rule for "which tasks are ready" and the entry of a temporary solution exist twice: in the engine, and in planning and attention. A module may not import another module. A test in the runner compares them. (6)
- After a restart, an agent that was running waits 5 seconds before it starts again. (14)
- After a request is complete, its branch `maket/<request>` stays in the project until the run data is deleted. (7)
- When the main branch has commits that the request lacks, Maket can't complete the request, and shows the git commands that solve it. The owner runs them. (7)
- Ctrl+C does not stop a check or a merge that is running. Maket ends when that command ends, which can take up to 10 minutes. A second Ctrl+C ends Maket and leaves the test command running. (final review)
- Until the first request is complete, `git status` in the project shows `maket/` as untracked, because the line in `.gitignore` is only on the branch of the request. If the owner commits that folder, Maket can't complete the request. (final review)
- The log grows without limit, and holds each proposal three times. (final review)

### The Build Dashboard and the command line

- **Drawing in the browser has no automatic test.** The content, the positions in the diagram and the rules of the buttons are tested. The drawing was checked by hand in Chrome, in a light and a dark version. (1b, 9)
- A browser keeps at most six connections to one address, and each open tab of the Build Dashboard uses one. A seventh tab waits until another one is closed. (1b, 9)
- `decide --request-changes` with a text that begins with `-`, such as a list, prints the list of commands and no reason. `--request-changes=<text>` works. (1b, final review)
- When another browser tab or the terminal decides, a text that was half typed under "Request changes" is not shown for the next proposal. (1b, final review)
- Some messages of git begin with "git -c failed" and do not name the git command. (1b, final review)
- The Build Dashboard does not explain the word "contract", and it names the features of a new part only after a click. A new reader noticed both. (1b, 12)
- `serve` works only with `--simulated-agent <script>`. (13)
- Some errors are shown as the system gives them, for example a script that does not exist. (final review)
- The token is part of the address that `serve` prints, so it stays in the history of the terminal and of the browser. (final review)
- The default port 4317 is also the usual port of OpenTelemetry collectors, which milestone 2 uses. (final review)

## Notes for later milestones

### Milestone 2: a real agent

- The runner adds up the `usage` events of a session. An adapter that reports totals would give wrong token counts. (10)
- A fact `session-ended` must carry `result: null`, not undefined. JSON drops undefined, and the log then refuses the line. (1)
- The default limits are 45 minutes for a session and 10 minutes for a command. (10)
- `resume` exists in the port, and the simulated agent plays the same step again. A real harness must continue the same session. (8)
- The first delay before a harness is asked again is 5 seconds, then 15 seconds, 1 minute and 5 minutes. (10)
- The engine counts an interrupted session (network, sleep, restart) as not failed, and starts it again when the harness is ready. This path is tested only with the simulated agent. (6, 14)

- The data folder and the log can be read by everyone who can read the owner's files. Only the token file is closed. Check this for the separate account. (final review)
- Sessions and test commands have no sandbox. They see the home folder of the account. (final review)
- **Maket works in one account or in two, and the person who installs it decides.** The documentation warns, and Maket does not check. The shared folder must be a setting. (owner, 2026-12-25)
- **What was tried with the sandbox of macOS (`sandbox-exec`), with reading the home folder forbidden:** shell commands were stopped. `swift test` needs `--disable-sandbox`, because Swift starts a sandbox of its own and macOS does not allow one inside another. `xcodebuild test` built the code, but the tests did not finish in 10 minutes. Without the sandbox they took about 35 seconds. A program started with `simctl spawn` read and wrote the home folder. (2026-12-25)
- **Which permission mode do the sessions use?** Claude Code's documentation says that sessions which skip all permission questions belong in a container, a virtual machine or its sandbox runtime. It does not mention a separate account. Decide this in the plan, for one account and for two. (2026-12-25)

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
