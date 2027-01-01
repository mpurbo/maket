# Open points after milestone 3b

This page collects what is still open: questions for the owner, known limits, and notes for later milestones. It began with the build of milestone 1. Each later milestone removed what it solved, and added its own points.

The number in brackets is the task of the plan where the point came up. "1b", "2", "3a" or "3b" stands before the tasks of the later milestones.

- Plan of milestone 1: `docs/superpowers/plans/2026-12-24-milestone-1.md`
- Plan of milestone 1b: `docs/superpowers/plans/2026-12-26-milestone-1b.md`. Its list 2 says what happened to each point of milestone 1.
- Plan of milestone 2: `docs/superpowers/plans/2026-12-27-milestone-2.md`. Its list 2 says what happened to each point of milestone 1b.
- Plan of milestones 3a and 3b: `docs/superpowers/plans/2026-12-29-milestone-3.md`. Its list 2 says what happened to each point of milestone 2. The details of 3a are in `docs/superpowers/plans/2026-12-29-milestone-3a.md`.
- Plan of milestone 3b: `docs/superpowers/plans/2026-12-31-milestone-3b.md`. Its list 2 says what happened to each point of milestone 3a, and when the others come.

## Questions for the owner

None at the moment.

The decisions that its sessions made are in the last message of each session. Say in `docs/feedback/milestone-3b.md` when one of them is wrong.

## Answers of the owner

These answers on milestone 1 still count for later milestones:

1. **A failed task blocks its request.** This is acceptable until milestone 4. Since milestone 1b, `delete-run-data` is a way out.
2. **Git hooks.** Maket runs only the hooks that the global or system setting `core.hooksPath` names. Hooks that git copies into each new repository from `init.templateDir` do not run for Maket's commits, because an agent could have written files there. A secret scan must therefore be set through `core.hooksPath`.
3. **A temporary solution has no button.** It has a list of its own.
4. **The approval of a structure has no recommended button.** It is the owner's own decision.
5. **A review that fails does not count as a failed attempt of the task.** The review is repeated. Milestone 2 built this.
6. **An agent can move every branch of the project, also `main`.** This stays an open point, see "The real agent". (2026-12-27)
7. **One notification when the agent can't be started or nobody is signed in,** and none for a crash that solves itself. Milestone 2 built this. (2026-12-27)

This answer is on milestone 3b:

8. **The guide should also say how to update the product, and how to back it up.** This is not built yet, see "Milestone 4" below. (2027-01-01)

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

### Time, battery and traces

- While Maket waits for the battery, it shows the level at which the wait began. (2, 10)
- "To repeat it" works only until the next attempt of the task begins, because each attempt gets a new folder. A merge that was refused has no such line. (2, 14)
- A step that ends in the moment in which Maket crashes is missing in the traces. The log has it. (2, 14)

### The shared folder

- The separate account protects the owner's files only as long as the product is not started in the owner's own account. The guide of a real product begins with a warning, and the owner chooses the account. (2, 15; 3b, 8)
- Files with `export-ignore` in `.gitattributes` are not in the copy. (2, 13)

### Run data

- **"No record" stays until a request changes the feature.** After the run data was deleted, Maket does not know the test results of the code in main, and it does not run the tests again to find out. (1b, 11)
- A request that stops after its proposal was saved leaves the features that it changes as "No record", although main still holds the old, tested code. (1b, 5)
- A failed task has no other way out than `delete-run-data` until milestone 4. The same is true when the tests across all parts fail at each attempt to finish. (1b, 5)
- `delete-run-data` lets git forget working copies whose folder is gone (`git worktree prune`). A working copy of the owner on a disk that is not connected at that moment is forgotten too. `git worktree lock` prevents this. (1b, 11)
- `--restore-main` refuses when files have changes that are not committed, also when another branch is checked out and nothing could be lost. (1b, 11)
- When a start is interrupted while Maket moves the run data of another project aside, the rest goes to a second folder `-old-<n>`, and the message names only that one. (1b, 10)
- A log that milestone 1b has written can't be opened with milestone 1, and a log that milestone 2 has written can't be opened with milestone 1b. In the same way, a log that milestone 3b has written can't be opened with milestone 3a. (1b, 2; 3b, plan)
- `delete-run-data` leaves the line about `maket/` in `.git/info/exclude` of the project. (2, 11)
- When two working copies of one repository (`git worktree`) both have run data, `delete-run-data` keeps the branches of all requests, because the copies share them. The last deletion removes them. (1b, final review)
- `--restore-main` takes a file that was renamed only in upper or lower case, such as `Readme.md` to `README.md`, for a file that is not in git, and refuses. This happens on disks that ignore case, as on macOS. Nothing is lost. (1b, final review)
- A clone without the full history (`git clone --depth`) with run data of milestone 1 counts as another project. The run data is only moved aside. (1b, final review)

### Reading imports

- The scanner does not see `require()`, `import("x").T` inside a type, path aliases from `tsconfig.json`, or `#name` imports. A forbidden import that is written in one of these ways passes. (2)
- A part with a file that can't be read is listed as "imports not checked". The command `check` prints this note, and the page of the part shows it. (2, 10)

### The conversation and questions

- After the decision about a proposal, no agent starts any more for a question about it. An answer that was interrupted then stays without a text. (3b, 2)
- What a late answer costs during the next request is not counted for that request. Run health counts its tokens. (3b, 2)
- The conversation and the coverage show only the open request, or the last one. (3b, plan)
- A proposal that changes only the glossary stands in the conversation without a line about its change. (3b, 3)
- `status` has no command for the extra answers. They need the Build Dashboard. (3b, 6)

### Source documents and the coverage

- **Only text documents,** with at most 200 entries and 200,000 characters. PDF and Word files are refused. (3b, 4)
- **Code finds an entry that is missing in the coverage, but not one in a wrong group.** An agent can also name a behaviour that says something else than the entry. Only the owner sees this. (3b, 5)
- A title with a line of `-` below it counts as an entry and not as a heading, because it can also be a sentence before a divider. (3b, 4)
- A list with marks such as `a)`, or with lines such as `REQ-1:` directly below each other, is one entry. So one number stands for many requirements. (3b, final review)
- A line that begins with `#` in a block of code that is only indented counts as a heading. (3b, final review)
- A text file that is not UTF-8, such as Windows-1252, is refused with a sentence that says "only text", and does not name the encoding. (3b, final review)
- A document of thousands of lines with only code marks blocks Maket for some seconds. (3b, final review)
- The headings above an entry are in the data, but no view shows them. An entry that is clear only below its heading is harder to judge. (3b, 5)
- The document stays in the project in its first form. When a later request changes the description, nothing compares it with the document again. (3b, plan)

### Where a decision comes from

- The Build Dashboard believes the agent about the origin of a decision. When the agent says nothing, Maket says that the agent decided it. (3b, 6)
- A decision that is removed has no origin. (3b, 6)
- Decisions of a task that failed for good are not listed. (3b, 6)

### The guide

- **The check of a guide uses the real port of the product.** When the owner has started the product, in any account, the check fails, and an agent tries to repair a guide that is right. (3b, plan, 10)
- **Maket does not run the steps for a person.** The guide says so at each of them. (3b, plan)
- **The commands of a guide use the real home folder.** A product that keeps its data there gets test data from each check, and a guide that expects an empty product can fail. The agent that writes the guide is told this, but nothing prevents it. A home folder of their own for these commands needs a check of what git and the package managers read there. (3b, final review)
- **What a person writes by hand in `guide.md`, below the header, is lost** at the next request that builds something. (3b, plan)
- **The check depends on a text in the output.** A program that says nothing when it is ready needs another step that proves it. (3b, plan)
- The programs of a guide are ended at once, without a chance to clean up. A program that leaves its process group, or that starts containers through another program, keeps running. (3b, 10)
- The guide does not say how to update or back up the product. The owner wants both, see answer 8. (3b, 12)
- An agent that writes a proposal does not see the guide. (3b, 8)
- The commands of the guide run on one computer, in one account, with what is installed there. A program that is missing on another computer is not noticed. (3b, 12)

### The live view

- **It is empty after a restart,** until the agents report again. (3b, 7)
- The session "uses a tool" in the suite for the real agent was written, but nobody has run it. Part 8b.3 of the runbook has the command. (3b, 7)
- A report can name a path outside the project, because Claude Code saves long results in a folder of its own. (3b, 1)

### The description

- Whether a changed contract "breaks" its users is a rough rule: a changed schema, a changed or removed example, a changed producer, or a removed part or contract. Milestone 4 adds a real compatibility check. (3)
- The Build Dashboard believes the agent about temporary solutions. When an agent says that it replaced one, the entry leaves the list, and no test proves it. (1b, 3)

- **GitHub shows the text of a page, but no diagram.** The steps are in the header, and only the Build Dashboard draws them. (3a, plan)
- A task does not get the steps of its feature or contract, only the text, the behaviours and the rules. (3a, 2)
- The form check does not find a repeated sentence whose code between backticks is different. A word to avoid is found only in the form that the list has, so a plural must be in the list too. (3a, 3)
- Two pages may have the same sentence when it links to another page. So the form check does not find a repeated fact in a sentence with such a link. Only the instructions forbid it. (3a, second real run)
- When three or more old pages share a sentence and a proposal changes one of them, the form check can report the sentence on the others, which the proposal does not touch. The agent then needs one more attempt. (3a, final review)
- A project with a file `words.yaml` that can't be read stops at a request, also when the file is older than this meaning. The message names the file and the field. (3a, 2)
- Maket's own `words.yaml` leaves out "change", "link", "item" and "session", although `docs/terms.md` replaces them. They also have an ordinary meaning, and the check can't tell the difference. (3a, 11)
- Maket's own features say "No record", because no request has built them. Their tests exist, and a test compares the ids. (3a, 11)

### The reader check

- **The reader finds something on almost every page,** so most proposals are written twice. In the first real run, the first writing cost 0.26 dollars, the second one 0.17, and each reading less than 0.05. (3a, 1, first real run)
- **A real agent has written only one proposal with the templates, the form check and the rewrite.** The check found no problem in it. A proposal that changes existing pages was not written yet. Part 8a.2 of the runbook does this before the merge. (3a, first real run)
- **It sees all changed pages together.** A word that is explained on another changed page counts as clear, although a person may open only one page. (3a, 5)
- It does not see the rules in a header, and it does not start when only a schema, an example or `words.yaml` changed. (3a, 5)
- A feature with detail pages gets only the question who uses it. A page of a decision gets no question, and only its sentences are read. (3a, 5)
- The questions for contracts and parts were not tried with the real agent, and no model stronger than `sonnet` was tried. (3a, 1)
- Without the setting `models.reader`, it uses the default model of the agent, which can cost more than needed. (3a, 5)
- A reader that is interrupted waits like every other agent. So a spending limit, or a crash that repeats three times, also asks the owner while the pages are read. (3a, 5)

### Proof that tests failed first

- The tests of an end-to-end task need not fail before the task, because the parts that they test are merged already. An end-to-end test that proves nothing is accepted. A review, or a broken copy of a part, could check this later. (9)
- When a behaviour had tests before the task, one failing test is enough. (9)
- When the tests of a behaviour pass before the task, they must fail on the code from before the request. Only the files that the page of the part names as tests are copied there. So a test can also fail there because a helper file of an earlier task is missing. (2, first real run)
- A reviewer is not told which behaviours belong to other tasks. It could refuse a task because of something that a later task builds. (2, first real run)

### Running commands

- A process that leaves its process group on purpose is not stopped at the time limit. (9)
- A test or a check command that runs when the engine is killed keeps running until it ends by itself. The programs of a guide end. (9; 3b, 10)

### The run

- The rule for "which tasks are ready" and the entry of a temporary solution exist twice: in the engine, and in planning and attention. A module may not import another module. A test in the runner compares them. (6)
- **Each attempt of a task starts without the work of the one before.** When a merge is refused, the code is built and reviewed again, also when both reviewers had approved it. The new agent gets the reasons of all earlier attempts, but it can still build something worse. (3a, first real run)
- After a request is complete, its branch `maket/<request>` stays in the project until the run data is deleted. (7)
- When the main branch has commits that the request lacks, Maket can't complete the request, and shows the git commands that solve it. The owner runs them. (7)
- The log grows without limit, and holds each proposal three times. (final review)

### The Build Dashboard and the command line

- **Drawing in the browser has no automatic test.** The content, the positions in the diagram and the rules of the buttons are tested. The drawing was checked by hand in Chrome, in a light and a dark version. (1b, 9)
- Text of an agent reaches the terminal with its control characters, for example in `status`. A hostile text could change what the terminal shows. (3b, final review)
- A browser keeps at most six connections to one address, and each open tab of the Build Dashboard uses one. A seventh tab waits until another one is closed. (1b, 9)
- While the description can't be read, for example after an edit by hand, every page says that it does not exist or was removed. The Build Dashboard shows the real problem. (3a, final review)
- **A flow has one column beside the main one.** A flow with many side ways has long lines. (3a, 7)
- A long text in a sequence is not reported. The limit of 90 characters counts only for the boxes of a flow. (3a, 2)
- Features and detail pages are listed in the order of their file names, and not in the order in which a person needs them. (3a, 11)
- A new title of a contract or a part is shown as a change only on its own page, and not on the pages that name it. (3a, 8)
- The glossary is shown only in a proposal that changes it. No page shows all words of the project. (3a, 8)
- The list of what the reviews found was tested, but not looked at in the browser with real findings, because the example has none. (3a, 10)
- The token is part of the address that `serve` prints, so it stays in the history of the terminal and of the browser. (final review)

## Notes for later milestones

### Every milestone that adds a harness

- An adapter reports in `usage` only what this start of the session used, also when it continues an earlier one. Claude Code reports a total of the whole conversation, so its adapter uses another field. (2, 1)
- **What was tried with the sandbox of macOS (`sandbox-exec`), with reading the home folder forbidden:** shell commands were stopped. `swift test` needs `--disable-sandbox`, because Swift starts a sandbox of its own and macOS does not allow one inside another. `xcodebuild test` built the code, but the tests did not finish in 10 minutes. Without the sandbox they took about 35 seconds. A program started with `simctl spawn` read and wrote the home folder. An agent that runs such commands itself will have the same problems in its sandbox. Test commands that Maket starts have no sandbox. (2026-12-25)

### Milestone 4: the full build loop

- The table "Open points, later" in list 2 of the plan of milestone 3b names the known limits above that belong to this milestone.
- The guide also says how to update the product and how to back it up. See answer 8. The design says now that both are not in it yet. (3b, 12)
- The steps of a guide that need a person come into the queue of the human checks. (3b, plan)
- The way out of a failed task. (3a, feedback 12)
- The contract page `local-api` has more than 600 words, so `check` prints a note. It needs a detail page. (3b, 4)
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
