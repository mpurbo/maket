# Open points after milestone 1

This page collects what the build of milestone 1 left open: questions for the owner, known limits, and notes for later milestones. It comes from the progress notes of the three build sessions. The number in brackets is the task of the plan where the point came up.

Plan: `docs/superpowers/plans/2026-12-24-milestone-1.md`

## Questions for the owner

1. **A task that is set aside blocks its change for ever. (6)** After three failed attempts a task is set aside. Its item has no answer to choose, the tasks that need it wait, and a new change is refused because one is active. The plan leaves "close without the unfinished tasks" to milestone 4. Until then the only way out is a new project folder, or deleting the data folder of the project. Is that acceptable until milestone 4?
2. **Which git hooks count as "hooks of the account"? (7)** Maket runs only the hooks that the global or system setting `core.hooksPath` names. Hooks that git copies into each new repository from `init.templateDir` are in `.git/hooks`, and Maket does not run them, because an agent could have written files there. On a computer that installs a secret scan in this second way, the scan does not run for Maket's commits. It must also be set through `core.hooksPath`.
3. **A stand-in can't be answered. (5)** The item of a stand-in is shown, and it stays in the list until a later change replaces the stand-in. There is no button for it. Should it get one, for example "I have seen this"?
4. **The approval of a structure has no recommended answer. (5)** No button is marked, because approving the structure is the owner's own judgement. Say so if one should be marked.

5. **A review that crashes costs a build attempt. (6, final review)** A review session that fails counts as a review that does not approve, so the task is built again and the builder gets the failure as if it were a finding. The reviewer of the whole branch disagrees mildly: the design says that a failed session gets new attempts of that session. Decide before a real harness reviews.
6. **The removed progress file is still in the git history. (final review)** Commits 9ef1d42 and 90d0141 added and removed it. Check once that it holds no private name before the branch becomes public.
7. **The author name of four commits. (final review)** Commits 90d0141, 4f04e16, d8b3a6e and 5d73ed2 have the author name "Purbo M", which is the git setting of this computer. The plan says "Purbo Mohamad". The email is right. Changing it means rewriting these commits.

## Answers of the owner

1. Yes, acceptable until milestone 4.
2. Ok.
3. No button. Show temporary solution ion their own list as per 6b.
4. Do not mark a button. Approving the structure is my own decision.
5. No. Failed review does not count as a failed atempt, retry the review. Build this in milestone 2.
6. Checked, no issue found.
7. Either name is fine. I prefer "Purbo M", but both is me.

## Known limits

### Reading imports

- The scanner does not see `require()`, `import("x").T` inside a type, path aliases from `tsconfig.json`, or `#name` imports. A forbidden import that is written in one of these ways passes. (2)
- A part with a file that can't be read is listed as "imports not checked". Only `maket check` prints this note. The first page does not show it yet, although the design asks for it. (2, 10)
- A part must list every part that it imports from, also a module inside a part that it already lists. So the `uses` lists are long. (3)

### The description

- Whether a contract change "breaks" is a rough rule: a changed schema, a changed or removed example, a changed producer, or a removed part or contract. Milestone 4 adds a real compatibility check. (3)
- A schema with a keyword that JSON Schema does not know is refused. (3)
- A decision is given to a task only when the text of its part, a contract or a rule names the id of the decision. (4)
- A project without a description, or with one that can't be read, gets a first page whose title says so. The problems are in the purpose text, because the overview has no field for problems. Milestone 3 should add one. (12)
- Maket's own description has no feature pages, so the first page of Maket about itself shows parts without features. (14)

### Proof that tests failed first

- The tests of an end-to-end task need not fail before the task, because the parts that they test are merged already. An end-to-end test that proves nothing is accepted. A review, or a broken copy of a part, could check this later. (9)
- When a behaviour had tests before the task, one failing test is enough. (9)

### Running commands

- A process that leaves its process group on purpose is not stopped at the time limit. (9)
- A check that runs when the engine is killed keeps running until it ends by itself. (9)
- After each merge, the test command of every part runs. A part that has no files yet must have a test command that succeeds without tests. (10)
- The checks of two tasks, or of a task and a merge, can run at the same time. The tests of a project must not use the same fixed port or file. (10)

### The run

- A review session that crashes counts as a review that does not approve, so the task is built again. (6)
- The rule for "which tasks are ready" and the item of a stand-in exist twice: in the engine, and in planning and attention. A module may not import another module. A test in the runner compares them. (6)
- When Maket is updated at the exact moment after a crash, and the new version decides differently from the stored events, the log is left as it is and the run can stand still. (10)
- After a restart, a session that was running waits 5 seconds before it starts again. (14)
- After closing, the branch `maket/<change>` stays in the project. Old branches collect. (7)
- When the main branch has commits that the change lacks, closing is refused, and the item shows the git commands that solve it. The owner runs them. (7)
- The id of a change is made from the time and a count, such as `20261224101500-1`. It is not easy to read. (12)

- When the end-to-end test fails at closing, the only answer is "try again". If it fails every time, the change never closes and no new change can start. This is the same dead end as question 1. (final review)
- An item without options, such as a stand-in, accepts any answer from `maket answer`, and then leaves the list. (final review)
- Ctrl+C does not stop a check or a merge that is running. Maket ends when that command ends, which can take up to 10 minutes. A second Ctrl+C ends Maket and leaves the test command running. (final review)
- Until the first change closes, `git status` in the project shows `maket/` as untracked, because the line in `.gitignore` is only on the branch of the change. If the owner commits that folder, closing is refused. (final review)
- The log grows without limit, and holds each result of a shape session three times. (final review)

### The page and the command line

- The page (`packages/web/public/app.js`) has no automatic test. It was checked by hand in a browser. (12, 14)
- The workflow `.github/workflows/check.yml` has not run yet, because nothing was pushed. The same commands pass on this computer with Node 22.24 and Node 26. (14)
- `maket serve` works only with `--fake <script>`. (13)
- Only one `maket serve` can run for a project. A file `lock` in the data folder holds its process id. (final review)
- Some errors are shown as the system gives them: a project folder that does not exist, a script that does not exist, and a damaged log, which names neither its file nor what to do. (final review)
- The token is part of the address that `serve` prints, so it stays in the history of the terminal and of the browser. (final review)
- The default port 4317 is also the usual port of OpenTelemetry collectors, which milestone 2 uses. (final review)
- Three test helpers import a file of another package by a relative path: `packages/runner/src/memory.ts`, `packages/server/src/server.test.ts` and `packages/cli/src/project.ts`. The plan allows this only for the script of the example. (final review)
- The API has no route for the list of tasks. The number of attempts of a task can be read only from its trace. (14)
- In the example, the answer "In a file" starts the shaping again and the script asks the same question again, because a script has only one answer. (13)

## Notes for later milestones

### Milestone 2: a real agent

- The runner adds up the `usage` events of a session. An adapter that reports totals would give wrong token counts. (10)
- A fact `session-ended` must carry `result: null`, not undefined. JSON drops undefined, and the log then refuses the line. (1)
- The default limits are 45 minutes for a session and 10 minutes for a command. (10)
- `resume` exists in the port, and the fake plays the same step again. A real harness must continue the same session. (8)
- The first delay before a harness is asked again is 5 seconds, then 15 seconds, 1 minute and 5 minutes. (10)
- The engine counts an interrupted session (network, sleep, restart) as not failed, and starts it again when the harness is ready. This path is tested only with the fake. (6, 14)

- The data folder and the log can be read by everyone who can read the owner's files. Only the token file is closed. Check this for the separate account. (final review)
- Sessions and test commands have no sandbox. They see the home folder of the account. (final review)
- **Maket works in one account or in two, and the person who installs it decides.** The documentation warns, and Maket does not check. The shared folder must be a setting. (owner, 2026-12-25)
- **What was tried with the sandbox of macOS (`sandbox-exec`), with reading the home folder forbidden:** shell commands were stopped. `swift test` needs `--disable-sandbox`, because Swift starts a sandbox of its own and macOS does not allow one inside another. `xcodebuild test` built the code, but the tests did not finish in 10 minutes. Without the sandbox they took about 35 seconds. A program started with `simctl spawn` read and wrote the home folder. (2026-12-25)
- **Which permission mode do the sessions use?** Claude Code's documentation says that sessions which skip all permission questions belong in a container, a virtual machine or its sandbox runtime. It does not mention a separate account. Decide this in the plan, for one account and for two. (2026-12-25)

### Milestone 3: pages and the first page

- Add a field for problems to the overview, and show "imports not checked" on the first page. (2, 12)
- The overview shows top-level parts only. A feature page that has only end-to-end behaviours belongs to no part, so the overview does not show it. (11)
- A contract without a producer or without consumers links to "an outside system". (11)
- The health view counts all sessions in "tokens per merged task", also shaping and planning. (11)
- The time spent waiting for the owner ends when work starts again. A wait that is not over counts until the last event, because the views have no clock. (11)
- What the owner says about the first page after trying the example goes into the plan of this milestone.

### Milestone 4: the full build loop

- Closing a change without its unfinished tasks, which also solves question 1. (6)
- A real compatibility check for contracts. (3)
- A contract inside one top-level part is not a structural change, so the owner is not asked about it. Check that this is still right when contracts can change during a run. (3)
- A task becomes exactly one commit, and a merge copies it onto the change, so the history is one line without merge commits. Merge groups must fit this. (7)
- **A behaviour names exactly one part, or none.** A product with separate apps for iOS and Android needs the same behaviour in two parts, each with its own proof and its own status. This changes the header of the feature pages, so decide it before such a product has many pages. (owner's choice for the first product, 2026-12-25)
- **A test that does not compile counts as "failed first".** On the commit before the task it writes no report, so no test passes too early. In a compiled language almost every new test ends like this, so the proof only shows that the code did not exist. Decide if that is enough. (tried with Swift, 2026-12-25)
- **What was tried with Swift 6.4:** `swift test --xunit-output` writes the name of the test function and not its display name, so the id must be in the function name, written between backticks. The report of Swift Testing gets a file name that ends in `-swift-testing.xml`, so the test command must copy it to `$MAKET_REPORT`. With both, the check adapter works as it is. (2026-12-25)
- **What was tried with tests in the iOS simulator:** `xcodebuild test` runs a Swift package in the simulator without an Xcode project, and the ids stay in the test names. It writes an `.xcresult` folder and no JUnit report, so the test command needs a small converter that reads `xcrun xcresulttool get test-results tests`. The converter was not written. (2026-12-25)
- **What was tried with Python 3.12 and pytest:** a function name can't hold brackets, so a fixture in `conftest.py` puts the ids of a marker into the report with `record_xml_attribute`. pytest calls this function experimental, so pin the version. The check adapter works as it is, and a test file that can't be imported counts as failed. `import-linter` refuses a forbidden import with an exit code, so it can be the check command of a part. (2026-12-25)
- **Not tried:** Kotlin. In Rust, the compiler refuses brackets in the name of a test function, so Rust would need a converter. (2026-12-25)
