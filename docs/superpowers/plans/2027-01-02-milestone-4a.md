# Milestone 4a: Languages, Large Documents, the Guide and the Commits - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, one session of the table below at a time. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Maket builds parts in TypeScript, Swift, Python, Go, Rust, Kotlin and Flutter, takes a whole folder of documents and design files, writes a guide that also says how to update and back up, and gives the owner its commits, a list of all tasks, and the changes since they last viewed them.

**Architecture:** The pure core stays as it is. A behaviour gets a list of parts, and a proof belongs to a behaviour in one part. Documents are kept beside the log, and the log holds only their names and counts. One scanner reads the imports of all languages. One new role, `coverage`, doubts what a proposal leaves out. The guide check uses one copy of the project for the new version, and one that is updated from the version before.

**Tech Stack:** As before: TypeScript run directly by Node 22, pnpm workspaces, `node:test`, zod 4, yaml 2, ajv 8, fast-xml-parser, es-module-lexer, and plain JavaScript in the browser. No new package from a registry, and no new part. The package `scanner-typescript` becomes `scanner-imports`.

**Spec:** `docs/superpowers/specs/2026-12-24-maket-design.md`, called "the design" below, sections 4.1, 4.3, 6, 7, 8 and 14. The approved mock-ups are `docs/superpowers/specs/2027-01-01-milestone-4a-mockup.html`, called "the mock-ups". Open them in a browser before each task that changes the browser. **Their texts are exact:** use them word for word, except for the invented content. The views are `#dashboard`, `#tasks`, `#task`, `#task-failed`, `#documents`, `#guide` and `#two-parts`. The reviewed task list is `docs/superpowers/plans/2027-01-01-milestone-4.md`.

## The four sessions

| Session | Tasks | At the end |
|---|---|---|
| 1 | 2 to 4 | Maket can test and check parts in Swift, TypeScript and Python, and one behaviour can belong to two apps |
| 2 | 15 and 16 | The same for Go, Rust, Kotlin and Flutter, without an emulator or a phone |
| 3 | 5 to 8 | You can send a folder of documents and pictures, read what was left out, and continue with the rest in a later request |
| 4 | 9 to 14 | The guide chapters, the history file, the task list, the changes, the second example, texts. Then the final review of the branch |

Task 1, the experiment, is done. Its results are in `docs/experiments/swift.md`, `docs/experiments/languages.md` and `docs/experiments/documents.md`.

## For the owner

| Question of the runbook (part 6, step 2) | Answer |
|---|---|
| What can I do at the end? | Send all your documents and design files at once. Build an iOS app, and parts in TypeScript, Python, Go, Rust, Kotlin and Flutter. Open a list of all tasks. Follow a guide with "Update" and "Back up". Pull the commits into your own account |
| Which requirement moved to a later milestone? | None from 4a. The way out of a failed task is still in 4b, and the human checks in 4c |
| How much may a real run spend? | While building: 1 dollar in task 2, 1 dollar in task 15 and 3 dollars in task 9, and nothing in the other tasks. Your own trial gets a limit of 15 dollars |
| Does a part or a contract change? | No new part. `local-api` gets new addresses and changed content. The ports `Store`, `Workspace`, `Checks` and `Harness` change |

### What changed from the tasks that you reviewed

| Change | Why |
|---|---|
| "All tasks" and "Changes since last viewed" are two tasks, 11 and 12. So the second example is task 13, and the texts are task 14 | Each can be tested and refused alone |
| The simulator exception and the larger write access count only for agents whose part is tested with Swift or in the simulator | A project without Swift keeps the strict sandbox of today |
| After "Update" and "Restore", Maket starts the product again, but does not repeat the chapter with the tests | A test often saves something, so its output can be different the second time |
| "Update" is checked on the same version when there is no earlier guide that worked | A first request has no version before it |
| `swift test` also needs `--parallel` | Found on 2027-01-02: without it, tests of XCTest are in no report, so a failure there has no name |
| The separate home folder needs a second variable, `CFFIXED_USER_HOME` | Programs that use the libraries of Apple ignore `HOME` |
| Go, Rust, Kotlin and Flutter are new, with a session of their own | You asked for it on 2027-01-02 |
| The commands `tasks` and `seen` in the terminal | The terminal shows the same as the Build Dashboard |

### Decisions of this plan, open to correction

1. **A behaviour in several parts** is written `part: [ios, android]`. `part: ios` and `part: null` stay valid.
2. **Two parts that share a behaviour need different test commands.** Maket refuses the page otherwise.
3. **What Maket accepts:** `.md`, `.markdown` and `.txt` as documents, `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` and `.pdf` as design files. It names every other file that it did not send. Hidden files are left out without a word.
4. **All files of one request together may have 70 MB.** This only protects the memory. There is no limit for entries or characters.
5. **The second agent does not correct the proposal.** You see its doubts. When you request changes, the next agent gets them too.
6. **A picture that is "included" must be named on a page,** so that the agent that builds the screen opens it.
7. **`--continue` and `--source` can't be used together.** A request with new documents starts a new list.
8. **Two steps of "Update" are written by code:** "Save the data first", when there is data, and `git pull --ff-only maket main`. An agent can't know the second one.
9. **The history file is called `<project>.bundle`** and lies beside the copy. Maket replaces one that is there only when its newest commit is known to the project.
10. **Before you press "I have seen this" for the first time,** the list counts from the beginning of the request.
11. **The check command of a part runs after a merge only when the part has files.** A part that nobody has built yet can't stop a merge.
12. **A part with code in a language that Maket can't read** says "imports not checked", also when its other files were read.

13. **Rust and Kotlin write the id as a name,** such as `notes_add_3_refuses_long_text`, because a function there can't have brackets in its name.
14. **Agents use a clone of Flutter,** so they can't change yours. Parts with Flutter get a weaker network protection, because its package tool can't work without it.
15. **You install the programs of a language yourself,** in the account of Maket: for Rust also `cargo-nextest`, for Kotlin also `gradle`.

## List 1: requirements of the design that are not built yet

| Requirement | Milestone |
|---|---|
| Documents in several files, ranges, second agent, continuing with "Later", design files, behaviours in several parts, import readers for six more languages, the new guide chapters and their checks, the history file, "Changes since last viewed", the list of all tasks, all checks after a merge | 4a, tasks 2 to 12, 15 and 16 |
| Structural changes during a run, restart of tasks with an old text, merge groups, compatibility, `deployed` contracts, replay of examples, splitting, about 400 changed lines, completing without failed tasks, taking in the commits of the owner | 4b |
| Sampled reviews, proofs for setup, restructuring and visual tasks, weakened tests, end-to-end tests when a feature is complete, human checks, comparing with earlier answers, approval of spending, release check | 4c |
| Tests S1, S4, S8, and S5 at the latest | Part 10 |
| Intake, the way in for a bug, defects traced to their task, test S2 | 5 |
| Adopt, "observed" and "guessed", routes, events and tables, test S3 | 6 |
| Tests with the Android SDK or in an Android emulator, and Flutter on a phone or in a simulator | After an experiment of their own, before the first request that needs them. The owner must accept the licence of the Android SDK first |
| Other harnesses, a second reviewer, Telegram, desktop app, maintain mode | After 6 |

## List 2: feedback, answers and open points

**Feedback on milestone 3b**

| Remark | Place |
|---|---|
| No diagram was drawn | Task 1 found that the proposals had at most 5 steps. Task 7 adds the question of the reader |
| The request cost more than its limit | The limit of your trial is 15 dollars |
| A list of all tasks | Task 11 |
| Test S6 | Passed |

Earlier feedback is solved, except the failed task (4b) and test S5 (part 10).

**Your answers:** 8 (update and back up) is task 9. 1 and 6 are for 4b. The others are done.

**Open points, solved here**

| Point | Task |
|---|---|
| Only text documents with at most 200 entries and 200,000 characters | 5 |
| A list with `a)` or `REQ-1:` is one entry. A file that is not UTF-8 is refused without naming the encoding. Thousands of lines with only code marks block Maket | 5 |
| A question of the owner puts all entries into the prompt | 6 |
| Code can't find an entry in a wrong group. No view shows the headings above an entry | 8 |
| The commands of a guide use the real home folder. The guide does not say how to update or back up | 9 |
| A new title of a contract or a part is shown only on its own page | 12: the list names it once. The other pages show the new title without a mark, and that stays |
| The notes on Swift, the simulator, Python, and a behaviour in two parts | 2, 3, 4 |
| Kotlin was not tried, and Rust needs another way for the ids | 15 |
| `local-api` has more than 600 words | 14 |

**Open points, later**

| Point | When |
|---|---|
| An agent can move `main`, the rough rule for "breaks", steps for tasks, "No record" and stopped requests, a refused merge builds everything again, new packages in all languages except TypeScript, lock files, `.npmrc`, 400 lines, a contract inside one part | 4b |
| All points on tests that failed first, a test that does not compile, reviewers who do not know the other tasks, temporary solutions that were not replaced, imports that the scanner misses, the growing log, control characters in the terminal, guide steps for a person in the queue | 4c |
| The first real plan limit, usage credits, the points on the reader check, the order of features, a page with all words, long flows, the real port of the product in the guide check | Part 10 |
| One gate for all roles, notifications without an open tab | After 6 |

**Open points, dropped,** because they are rare, wanted or documented: the other points on run data, traces, battery, stopped agents, the conversation, origins and the live view, a heading in indented code, and hand-written text in the guide.

**Where documents and code differ today:** the design runs all checks after each merge, and the code leaves out the check command (task 3). The design runs end-to-end tests when a feature is complete, and the code runs them only at the end of the request (4c). The log knows `viewer-looked`, but nothing sends it and nothing shows it (task 12).

## Global Constraints

- TypeScript on Node 22.18 or later, only syntax that Node can strip. Relative imports end in `.ts`.
- Pure modules (`description`, `planning`, `attention`, `engine`, `views`) import no `node:*` module except `node:path/posix`, and read no clock, file, environment variable or random number.
- Modules depend on `@maket/contracts` and never on each other. Only `runner`, `server` and `cli` connect modules. When a package gets a new import, its `package.json` and its page in `maket/description` change in the same task.
- No new package from a registry, neither at run time nor for tests.
- "The test files beside them" means `<name>.test.ts` beside each changed file. One that does not exist yet is created. The tests of the browser files are in `packages/web/test`.
- **No automatic test starts a real agent.** Only tasks 2, 15 and 9 start one, by hand, for at most 1, 1 and 3 dollars. All experiments of milestone 4 together stop at 30 dollars, counted in the file that `experiments/swift.ts` and `experiments/languages.ts` use.
- **Only `adapters/harness-claude-code`, `packages/cli/src/serve.ts` and `packages/cli/src/project.ts` may name Claude Code or Anthropic,** in code, texts and tests. `README.md`, `RUNBOOK.md` and `docs` may name it.
- Never use `--dangerously-skip-permissions`, `--permission-mode bypassPermissions` or `--bare`.
- The browser writes text only with `textContent`, never HTML. No `style` attribute: use `element.style`. Files in `packages/web/public` have flat names with letters, digits, `_` and `-`.
- Every new field in a page header, a result and an event is optional (`exactOptional` in the schema). Descriptions and logs of milestones 1, 1b, 2, 3a and 3b stay valid. Names in the code and in the log do not change.
- Text for people uses the terms of `docs/terms.md`, plain words and full sentences, no idioms and no em dashes.
- **This repository is public.** No name of a person, a private product, an organisation or an account, no email address and no path of a home folder, in a file or a commit message. This counts for recorded output too.
- Work in this directory on the branch `milestone-4a`, without a worktree. Commit after every task with the git identity that is already set. Do not push or merge.
- After every task these three are green, called "the three checks" below: `pnpm test`, `pnpm types`, `node packages/cli/src/main.ts check .`
- A test that needs a program of a language, such as `swift`, `python3`, `go` or `cargo`, is skipped with a reason when the program is missing. Tests that build Swift code run only with `MAKET_SWIFT_TESTS=1`, because they take minutes.
- When a schema of the local API changes, write `maket/description/contracts/local-api/schema.json`, its examples and the table in `contract.md` again in the same task.
- **A new role** needs an entry in each of these places: `RoleSchema`, `resultSchemas`, `schemas` in `packages/runner/src/session.ts`, `Ports.harness` in `serve.ts` and `memory.ts`, `results` in `memory.ts`, `nameOf` in `state.ts`, `sessionEnded` in `decide.ts`, `ALONE` in `hold.ts`, `tokensByRole` in `health.ts` with its row in `words.js` and in `text.ts`, `ROLES` in `harness-fake`, `FIELDS` in `replay.ts`, `models` in `settings.ts` and in `README.md`.

## Review Focus

1. **A request of milestone 3b with a document is open when Maket is updated.** It continues: its document is read from the log, its coverage in the old form still counts, and the owner can decide. (Tasks 5 and 6)
2. **Two files get the same safe name, or a file is called `coverage.md`.** Both are kept, under different names, and the message of the command shows the names. (Task 5)
3. **The simulator does not start, or its report can't be read.** The test run counts as not finished, and the reason shows what the program printed. It never counts as "no tests yet". (Task 2)
4. **Something changes between loading the page and pressing "I have seen this".** The new change stays in the list. (Task 12)
5. **The disk is full, or the shared folder is gone, while the copy and the history file are written.** The request is complete all the same, and the earlier two still belong together. (Task 10)

## Facts

| Fact | Known from |
|---|---|
| With the temporary folder of the account writable, `swift test --disable-sandbox` works in the sandbox. `xcodebuild *` and `xcrun simctl *` must be in `excludedCommands`. 3 of 3 runs | `docs/experiments/swift.md` |
| `swift test --parallel --xunit-output <f>.xml` writes XCTest to `<f>.xml` and Swift Testing to `<f>-swift-testing.xml`. When the code does not compile, it writes neither and ends with 1 | The same, 2027-01-02 |
| `-resultBundlePath "$MAKET_REPORT.xcresult"` works. `xcrun xcresulttool get test-results tests --path <folder>` prints JSON with `testNodes`, each with `name`, `nodeType`, `result` and `children`. The names have no backticks | The same |
| The report of Swift Testing has the function name with backticks and `()`, such as `` `[shop.prices/1] doubles`() ``. `behavioursIn` finds the id in it | The same |
| `xcodebuild` and `swift` work with `HOME` and `CFFIXED_USER_HOME` set to an empty folder | The same |
| Go, Rust, Kotlin without Android, and Flutter without a phone work in the sandbox with the chosen ways. 3 of 3 runs each | `docs/experiments/languages.md` |
| One session covers 10,025 entries in ranges, without a gap | `docs/experiments/documents.md` |
| `git clone -o maket -b main <file>.bundle` and later `git pull --ff-only maket main` work after the file was replaced. `git bundle list-heads` ends with 1 for a file that is no bundle | Tried on 2027-01-02 with small repositories, in one account |
| `git checkout --force --detach <commit>` replaces changed files and keeps files that git ignores | The same |
| An agent that first runs `cd ios` and then `xcodebuild …` as its next command runs the second one outside the sandbox | **Not known.** Task 2 |
| A real agent writes the new chapters so that the checks pass | **Not known.** Task 9 |

**When tasks 2 or 9 show that one of the last two facts is wrong, and the task has no other way, stop and tell the owner.**

## Files

```text
packages/contracts/src/       documents.ts   new: files, entries, ranges
                              description.ts sessions.ts tasks.ts events.ts ports.ts views.ts   changed
packages/description/src/     documents.ts   new: what Maket accepts, and the entries of several files
                              source.ts coverage.ts guide.ts parse.ts check.ts form.ts          changed
packages/planning/src/        tasks.ts context.ts                                               changed
packages/engine/src/          state.ts decide.ts hold.ts snapshot.ts                            changed
packages/runner/src/          documents.ts   new: keeps, loads and hands out the documents
                              toolchain.ts   new: what a test command needs from the sandbox
                              effects.ts runner.ts prompts.ts templates.ts reader.ts answer.ts guide.ts pages.ts verify.ts memory.ts   changed
                              logs/milestone-3b-{waiting,building,complete}.jsonl               new
packages/views/src/           tasks.ts since.ts   new
                              status.ts coverage.ts page.ts changes.ts guide.ts dashboard.ts decision.ts request.ts   changed
packages/server/src/server.ts                                                                  changed
packages/web/public/          tasks.js       new: all tasks, and one task
                              app.js route.js coverage.js guide.js pages.js decision.js words.js style.css   changed
packages/cli/src/             documents.ts   new: reads a file or a folder
                              main.ts text.ts serve.ts config.ts settings.ts                    changed
packages/conformance/src/     store.ts workspace.ts                                            changed
adapters/checks-local/src/    xcresult.ts json-lines.ts   new    index.ts guide.ts            changed
adapters/scanner-imports/     renamed from scanner-typescript: index.ts files.ts typescript.ts swift.ts python.ts go.ts rust.ts kotlin.ts dart.ts
adapters/store-file/src/index.ts, adapters/workspace-git/src/{index,copy}.ts                   changed
adapters/harness-claude-code/src/   toolchains.ts   new    arguments.ts index.ts            changed
examples/gardens/             new: three parts, documents, pictures, script
```

---

# Session 1

### Task 2: Swift, the simulator and pytest

**Files:** Create `packages/runner/src/toolchain.ts`, `adapters/checks-local/src/xcresult.ts`, `adapters/checks-local/src/recorded/{tests.json,swift-testing.xml,xctest.xml}`, `packages/runner/src/logs/milestone-3b-{waiting,building,complete}.jsonl`. Modify `packages/contracts/src/ports.ts`, `adapters/checks-local/src/index.ts`, `adapters/harness-claude-code/src/arguments.ts`, `packages/runner/src/{effects,templates,prompts,verify,memory}.ts`, `packages/cli/src/{serve,config}.ts`, `adapters/harness-claude-code/experiments/swift.ts`, `docs/experiments/swift.md`. Test: the test files beside them, and `packages/runner/src/milestone-1.test.ts`.

**Interfaces:**
- Produces:

```ts
// ports.ts, SessionRequestSchema gets:
/** What the commands of the part need: Swift must write to the temporary folder of the account, and the simulator can't run in a sandbox. */
toolchains: z.array(ToolchainSchema).exactOptional()          // Toolchain = "swift" | "simulator", and task 15 adds more
// runner/src/toolchain.ts
export const toolchainsOf: (commands: (string | null)[]) => Toolchain[];
// checks-local
export const createLocalChecks: (o: { folder: string; env?: Record<string, string>; now?: () => number }) => Checks;   // `folder` holds the reports, and from task 9 the home folder
export const readTestResults: (json: string) => { name: string; passed: boolean; reason: string }[] | null;             // null when it can't be read
// config.ts, ProjectData gets: checksDir: string      <dir>/checks
```

**Rules:**

- **First record the logs of 3b,** before any other change, as `milestone-3a-*` was recorded: the example with `--source examples/notes/requirements.md`, stopped before the decision, killed while two tasks are built, and complete. Replace each path by `/tmp/project`. `memory.ts` gets `milestone3bLog`, and `milestone-1.test.ts` uses it wherever it uses `milestone3aLog`.
- `toolchainsOf` gives `simulator` for a command with the word `xcodebuild`, and `swift` for `swift test`, `swift build` or `swift run`. A build session gets it from the commands of its part. An end-to-end task gets those of all parts. Sessions that can't write never get it.
- `arguments.ts`, with the sandbox on and only on macOS: both values add the real path of `getconf DARWIN_USER_TEMP_DIR` to `allowWrite`. `simulator` also adds `excludedCommands: ["xcodebuild *", "xcrun simctl *"]`. Without `toolchains`, the settings are exactly those of today.
- **Reports** go to a new folder below `checksDir/reports`, which is removed after the command. After a command, Maket reads every one of these that exists, and puts the tests together: `report.xml`, `report-swift-testing.xml`, `report.xml.xcresult`. The last one is read with `xcrun xcresulttool get test-results tests --path <folder>`.
- In the JSON, each node with the `nodeType` "Test Case" is a test, at any depth. "Passed" and "Expected Failure" passed. "Skipped" is left out. Everything else failed, with the names of its "Failure Message" nodes as the reason.
- A report folder that can't be read gives `finished: false`, with the output of `xcresulttool`. It never gives `isWithoutReport`.
- "To repeat it" uses `MAKET_REPORT="$(mktemp -d)/report.xml"`, because `xcodebuild` refuses a report folder that exists.
- **What the agents are told.** `pagesSection` gets this text after the sentence about `$MAKET_REPORT`:

````text
The name of each test in the report must hold the id of the behaviour in brackets. These commands were tried:

- Node: `node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "<files>"`
- Swift without a simulator: `swift test --disable-sandbox --parallel --xunit-output "$MAKET_REPORT"`. For a package in a folder, add `--package-path <folder>`. The id stands in the name of the function: @Test func `[shop.prices/1] doubles`().
- iOS simulator: `xcodebuild test -scheme <scheme> -destination 'platform=iOS Simulator,name=<device>' -derivedDataPath .derived -resultBundlePath "$MAKET_REPORT.xcresult"`. For a package in a folder, put `cd <folder> && ` before it. Write `xcodebuild` into the command itself, and not into a script. A Swift package needs no Xcode project, and its scheme has the name of the package.
- Python: `python3 -m pytest --continue-on-collection-errors -o junit_family=xunit1 --junitxml="$MAKET_REPORT"`, with the file `conftest.py` that puts the ids of a marker into the names.
````

- `buildPrompt` adds, only for `simulator`: "Run `xcodebuild` and `xcrun simctl` as commands of their own: first change the folder in one call, then run the program in the next. With `cd`, a redirection or a script in the same call, they can't reach the simulator. Leave out `-resultBundlePath` when you run the tests yourself. Git must ignore `.derived`." For a part whose command has `pytest`, it adds this file, which was tried in task 1:

```python
import pytest


def pytest_configure(config):
    config.addinivalue_line("markers", "behaviour(*ids): the behaviours that the test proves")


@pytest.fixture(autouse=True)
def _ids_in_report(request, record_xml_attribute):
    marker = request.node.get_closest_marker("behaviour")
    if marker is not None:
        record_xml_attribute("name", f"[{', '.join(marker.args)}] {request.node.name}")
```

- [ ] **Step 1: Record the logs of 3b,** and run `node --test packages/runner/src/milestone-1.test.ts`. Expected: PASS, also with the new logs. Commit `test: the logs of milestone 3b`.
- [ ] **Step 2: Write the failing tests**

```ts
// toolchain.test.ts
const rows: [(string | null)[], Toolchain[]][] = [
  [["pnpm test", null], []], [["swift test --parallel", null], ["swift"]], [["swift test", "xcodebuild build -scheme A"], ["swift", "simulator"]],
  [["cd ios && xcodebuild test"], ["simulator"]], [["node swift.js"], []],
];
// arguments.test.ts
test("without a toolchain the sandbox is the one of milestone 3b", …);                  // deepEqual with the object written out
test("swift may write to the temporary folder of the account, and runs nothing outside", …);
test("the simulator also has the two excluded commands", …);
test("a toolchain changes nothing when the sandbox is off", …);
// xcresult.test.ts, with the recorded JSON of docs/experiments/swift.md: 4 tests, of which one passes, two fail and one is skipped
test("each test case is read at any depth, and a skipped one is left out", () => {
  assert.deepEqual(readTestResults(recorded)!.map((t) => [t.name, t.passed]), [["[shop.prices/2] is wrong on purpose", false], ["[shop.prices/1] doubles", true], ["test_old()", false]]);
});
test("text that is not the expected JSON gives null", …);
// checks-local/src/index.test.ts, with commands that only copy recorded files to $MAKET_REPORT
test("the reports of XCTest and Swift Testing are put together", …);
test("no report lies in the temporary folder of the account, and none stays", …);
test("a report folder that can't be read is not finished, and says why", …);             // Review Focus 3
// prompts.test.ts: the simulator text only for a part with xcodebuild, conftest.py only for pytest
```
- [ ] **Step 3: Run** `node --test "packages/runner/src/*.test.ts" "adapters/checks-local/src/*.test.ts" "adapters/harness-claude-code/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** the three checks. Expected: PASS.
- [ ] **Step 6: Try it with the real agent,** at most 1 dollar. `swift.ts` gets the case `folder`: the package of the experiment in the folder `ios`, the settings from `argumentsFor` with `toolchains: ["simulator"]`, and the commands `cd ios` and then `xcodebuild test …` in two calls. It must pass twice. When it does not, tell the agent to use `xcodebuild -workspace <folder>/.swiftpm/xcode/package.xcworkspace` from the project folder, and try that twice. Write the result into `docs/experiments/swift.md`.
- [ ] **Step 7: Try `conftest.py`** in a virtual environment with pytest 8.4.2, and keep the report as `recorded/pytest.xml` with a test in `junit.test.ts`.
- [ ] **Step 8: Commit** `feat: tests in Swift, in the iOS simulator and in Python`

---

### Task 3: Import readers for Swift and Python, and the check command after a merge

**Files:** Rename `adapters/scanner-typescript` to `adapters/scanner-imports`, with its page in `maket/description/parts/local-service`. Create `adapters/scanner-imports/src/{files,typescript,swift,python}.ts`. Modify its `index.ts`, every import of the package, `packages/runner/src/effects.ts`. Test: `adapters/scanner-imports/src/{typescript,swift,python,index}.test.ts`, `packages/runner/src/runner.test.ts`.

**Interfaces:**
- Produces:

```ts
// files.ts
export type Project = { files: string[]; ownerOf(file: string): string | null; read(file: string): Promise<string> };
/** `prepare` looks at the project once. Its function gives the parts that a file imports, or null when the file can't be read. */
export type Reader = { extensions: string[]; prepare(p: Project): Promise<(file: string, source: string) => (string | null)[] | null> };
// index.ts
export const createScanner: (readers?: Reader[]) => Scanner;       // without an argument: TypeScript, Swift and Python
```

**Rules:**

- The port `Scanner` stays as it is. `typescript.ts` is the code of today, moved.
- The walk also leaves out `.build`, `.derived`, `.swiftpm`, `DerivedData`, `Pods`, `.venv`, `venv`, `__pycache__`.
- A part is `notChecked` when it has no file that a reader knows, when one of its files can't be read, or when it has a file with one of these endings: `.kt .kts .java .go .rs .c .cc .cpp .m .mm .cs .rb .php .dart`.
- **Swift.** Comments (nested too) and texts (`"…"`, `"""…"""`, `#"…"#`) are removed first. Then `import X`, `import struct X.Y`, with any attributes and access words before it, such as `@testable`, `@preconcurrency` or `public`. A module belongs to the folder `Sources/X` or `Tests/X` beside a `Package.swift`, or to the `path:` of the target `X` in that file. Its owner is the owner of the first file in the folder. A module that is not in the project gives nothing. When files of two parts are in the folder of one module, both parts are `notChecked`, because Swift needs no import between them.
- **Python.** Comments and texts are removed first. Then `import a.b, c as d`, and `from a.b import c, (d, e)`, over several lines, also below a function or `if TYPE_CHECKING`. A relative import begins at the folder of the file. An absolute one is looked for from the folder of the file up to the project folder, and in `src` in each of them: `a/b/c.py`, `a/b/c/__init__.py`, `a/b.py`, `a/b/__init__.py`, and then the folder `a/b`. The first that exists counts.
- **The check command.** `checkMerged` also runs each different `commands.check` once, after the tests, for the parts with at least one file that matches their `paths`. The problem is `The check command failed: <command>` with the end of the output, at the ids of the parts.

- [ ] **Step 1: Write the failing tests**

```ts
// swift.test.ts
const swift: [string, string[]][] = [
  ["import Store", ["store"]], ["@testable import Store", ["store"]], ["public import struct Store.Note", ["store"]],
  ["// import Store", []], ["/* a /* b */ import Store */", []], [`let t = """\nimport Store\n"""`, []], ["import Foundation", []],
];
test("a target with its own path belongs to the part that owns this path", …);
test("two parts in one module are not checked", …);
// python.test.ts
const python: [string, string[]][] = [
  ["import store.notes", ["store"]], ["import os, store as s", ["store"]], ["from store import (\n  notes,\n  add,\n)", ["store"]],
  ["from ..store import notes", ["store"]], ["def f():\n    from store import notes", ["store"]], ['"""\nimport store\n"""', []], ["# import store", []], ["import requests", []],
];
test("a package below src is found", …);
// index.test.ts
test("a part with Swift and Kotlin code is not checked, and its Swift imports are still listed", …);
test("a forbidden import is refused in each language", …);                      // through compareWithCode, in packages/runner/src/runner.test.ts
// runner.test.ts
test("a check command that fails after the merge refuses the merge", …);
test("the check command of a part without files does not run", …);
test("two parts with the same check command run it once", …);
```
- [ ] **Step 2: Run** `node --test "adapters/scanner-imports/src/*.test.ts" packages/runner/src/runner.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The page of the scanner gets the title "Import scanner" and names the three languages.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Maket reads the imports of Swift and Python, and runs all checks after a merge`

---

### Task 4: A behaviour can belong to several parts

**Files:** Modify `packages/contracts/src/{description,tasks,views}.ts`, `packages/description/src/{parse,check}.ts`, `packages/planning/src/{tasks,context}.ts`, `packages/engine/src/state.ts`, `packages/runner/src/{pages,prompts,reader,templates,effects}.ts`, `packages/views/src/{refs,status,dashboard,page,changes,coverage}.ts`, `packages/web/public/{pages.js,style.css}`, `packages/cli/src/text.ts`, `maket/description/contracts/local-api/*`. Test: the test files beside them.

**Interfaces:**
- Produces:

```ts
// description.ts: BehaviourSchema = { id: string; parts: string[]; text: string }      no part means: all parts together, end to end
// tasks.ts
/** The name of a proof. A behaviour is proven in one part, or end to end. */
export const proofOf = (id: string, part: string | null): string => (part === null ? id : `${id}@${part}`);
// views.ts: BehaviourRowSchema gets, in place of `part` and `status`:  parts: { part: Ref; status: FeatureStatus }[] (empty: all parts together), status: FeatureStatus
// views/src/status.ts
export const statusOf: (proofs: { id: string; part: string | null }[], s: Snapshot, required: string[]) => FeatureStatus;
export const proofsOf: (b: Behaviour) => { id: string; part: string | null }[];
```

**Rules:**

- The header accepts `part: null`, `part: ios` and `part: [ios, android]`. An empty list, or a part that is named twice, is a problem of the page.
- `checkDescription`: `The behaviour <id> belongs to <a> and <b>, which have the same test command. Maket can't tell their tests apart, so each needs its own`.
- **The log does not change.** Tasks still name behaviours by their id, together with their `part`. `State.proven` and `Snapshot.proven` hold names from `proofOf`. Because the state is calculated from the log, old logs get them too.
- `newBehaviours` gives the id for a behaviour that is new, or whose text changed, and `<id>@<part>` when only this part is new. In `proposal-committed` and in `required`, a name without `@` means the behaviour in all its parts. `proposal-committed` removes the matching proofs, and no others.
- `checkTasks`: each required behaviour is in exactly one task for each of its parts. `No task builds the behaviour <id> for <part>`. A task may name a behaviour only when its own part is one of the parts of this behaviour.
- A temporary solution counts only in the part of the task that registered it, when this task builds the behaviour. Otherwise it counts in all parts.
- The prompt of a plan shows `[<id>] (<part>, <part>) <text>`. The prompt of a build names a behaviour of another task as "in <part>", also when its own task builds the same one.
- The status of a behaviour, and of a feature, is calculated over all their proofs with the rules of today.
- The page of a feature is that of `#two-parts`. With one part, the row stays as it is today. `FIELDS` in `templates.ts` says: "When two apps must do the same, write the behaviour once, with all its parts: `part: [ios, android]`. Each of them gets its own test."

- [ ] **Step 1: Write the failing tests**

```ts
// parse.test.ts: the three forms, an empty list, a part twice
// check.test.ts: "two parts with one test command can't share a behaviour"
// tasks.test.ts
test("each part of a behaviour needs its own task", () => {
  assert.deepEqual(problems([task("a", "ios", ["x.y/1"])], ["x.y/1"]), ["No task builds the behaviour x.y/1 for android"]);
});
test("only the new part is required", …);                                        // required ["x.y/1@android"]
// state.test.ts
test("a merge proves the behaviour only in the part of the task", …);
test("a part that is added later keeps the proof of the first one", …);           // proposal-committed with ["x.y/1@android"] keeps x.y/1@ios
test("the recorded logs prove the same features as before", …);                   // for 1 to 3b: featureStatus of every feature is the one that milestone 3b calculated, written down in the test
// status.test.ts: Complete in one part and Planned in the other gives Building, a temporary solution in one part only
// pages.test.ts: newBehaviours for a new text, a new part, a removed part, null to a part
// page.test.ts: the content of `#two-parts`
```
- [ ] **Step 2: Run** `node --test "packages/*/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Look at it.** Open a feature of the example with a behaviour in `service` and `cli`, and compare with `#two-parts`, in a light and a dark window.
- [ ] **Step 6: Commit** `feat: a behaviour can belong to several parts, each with its own test`

---

# Session 2

Tasks 15 and 16 are built before task 5. They have these numbers so that the other tasks keep theirs.

### Task 15: Tests in Go, Rust, Kotlin and Flutter

**Files:** Create `adapters/checks-local/src/json-lines.ts`, `adapters/checks-local/src/recorded/{go.jsonl,go-broken.jsonl,flutter.jsonl,flutter-broken.jsonl,nextest.xml,gradle.xml}`, `adapters/harness-claude-code/src/toolchains.ts`. Modify `packages/contracts/src/ports.ts`, `packages/runner/src/{toolchain,verify,effects,templates,prompts}.ts`, `packages/description/src/check.ts`, `adapters/checks-local/src/index.ts`, `adapters/harness-claude-code/src/{arguments,index}.ts`, `packages/cli/src/settings.ts`. Test: the test files beside them.

**Interfaces:**
- Consumes: `Toolchain`, `toolchainsOf` (task 2).
- Produces:

```ts
// ports.ts: Toolchain = "swift" | "simulator" | "go" | "rust" | "kotlin" | "flutter"
// runner/src/verify.ts
/** `known` holds the ids of all behaviours. A name without brackets can begin with an id that is written as a name, such as notes_greet_1_greets. */
export const behavioursIn: (name: string, known: string[]) => string[];
// checks-local/src/json-lines.ts
export const readGoTests: (text: string) => { name: string; passed: boolean; reason: string }[];
export const readDartTests: (text: string) => { name: string; passed: boolean; reason: string }[];
// harness-claude-code/src/toolchains.ts
export type ToolchainRules = { hosts: string[]; env: Record<string, string>; weakerNetwork: boolean };
export const rulesFor: (toolchains: Toolchain[], packages: string, path: string) => ToolchainRules;
/** Writes the two files for Gradle, and clones Flutter when the clone is missing or has another version. */
export const prepareToolchains: (toolchains: Toolchain[], packages: string) => Promise<void>;
```

**Rules:**

- **Everything about the sandbox** is the chosen way of `docs/experiments/languages.md`. It counts only for an agent whose part needs it, as for Swift. Take the start script for Gradle and its properties from `experiments/languages.ts` word for word. `SSL_CERT_FILE` is set only on macOS.
- `toolchainsOf`: the word `go` gives `go`, `cargo` gives `rust`, `gradle` or `gradlew` gives `kotlin`, `flutter` or `dart` gives `flutter`. Each counts only at the beginning of a command, also after `&&`, `;` or `cd <folder> &&`.
- `JAVA_HOME`, `RUSTUP_HOME` and `ANDROID_HOME` are passed on to agents and to the commands of Maket, when they are set.
- The clone is in `<packages>/flutter-<version>`, so that two versions can be used. It is made under another name and then renamed, because two agents can start at the same time. Flutter is found through `PATH`. When it is missing, the agent starts without it, and its command fails with its own message.
- **Reports.** After a command, Maket also reads `report.xml.go.json`, `report.xml.dart.json` and every `.xml` in the folder `report.xml.d`, at any depth.
  - Go: each `pass` or `fail` with a `Test` is a test, and its `output` lines are the reason. A `skip` is left out. A `build-fail` is a failed test with the name `<ImportPath> does not compile`, and the `build-output` lines are its reason.
  - Flutter: each `testDone` that is not `hidden` is a test. A skipped one is left out. The `error` events are the reason.
  - A last line that is not complete is left out, because a stopped command can leave one.
- **Ids.** In brackets, `_` at the beginning of an id is removed, because Go writes it for a space. Without brackets, each word of the form `[A-Za-z0-9_]+` is compared with the known ids, written in small letters with `_` for each other character. The word must begin with such an id, followed by `_` or its end. The longest one counts. When the rest begins with another id, this one counts too.
- `checkDescription`, only for a part with `cargo` or `gradle` in its test command: `The ids <a> and <b> look the same in the names of tests in this language. Give one of the features another name`.
- **What the agents are told,** added to the list of task 2:

````text
- Go: `go test -json ./... > "$MAKET_REPORT.go.json"`. The id stands in the name of a subtest: t.Run("[shop.prices/1] doubles", …).
- Rust: `rm -f target/nextest/maket/report.xml; cargo nextest run --no-fail-fast --no-tests=pass --profile maket; code=$?; cp target/nextest/maket/report.xml "$MAKET_REPORT"; exit $code`, with [profile.maket.junit] and path = "report.xml" in .config/nextest.toml. A name can't hold brackets, so the function is called shop_prices_1_doubles. Tests in comments are not in the report.
- Kotlin: `gradle test --continue`. In the build file, each task of the type Test sets reports.junitXml.outputLocation to the folder "$MAKET_REPORT.d/<project>-<task>" when MAKET_REPORT is set. The function is called shop_prices_1_doubles. Use the installed `gradle`, and not `./gradlew`.
- Flutter: `flutter test --file-reporter "json:$MAKET_REPORT.dart.json"`. Dart without Flutter: `dart test` with the same option. The id stands in the text of the test: test('[shop.prices/1] doubles', …).
````

- [ ] **Step 1: Record the reports** with the small projects of the experiment, and replace each path by `/tmp/project`.
- [ ] **Step 2: Write the failing tests**

```ts
// json-lines.test.ts
test("the tests of Go, with a reason and without the skipped one", …);
test("Go code that does not compile is a failed test with the message of the compiler", …);
test("the tests of Flutter, and a file that can't be loaded", …);
test("a last line that is not complete is left out", …);
// verify.test.ts
const names: [string, string[]][] = [
  ["TestA/[notes.greet/2,_notes.greet/3]_is_wrong", ["notes.greet/2", "notes.greet/3"]],
  ["tests::notes_greet_1_greets", ["notes.greet/1"]], ["notes_greet_12_greets()", ["notes.greet/12"]],
  ["notes_greet_1_notes_greet_2_both", ["notes.greet/1", "notes.greet/2"]], ["notes_greetings_1", []], ["my_notes_greet_1_x", []],
];
// check.test.ts: two ids that look the same, with `cargo` and with `node --test`
// checks-local/src/index.test.ts: a folder with the reports of two test classes
// arguments.test.ts
test("a part in TypeScript gets no address and no variable of another language", …);
test("only Flutter gets the weaker network isolation", …);
// toolchains.test.ts, with a small folder in place of Flutter: cloned once, again for another version, and two at the same time
```
- [ ] **Step 3: Run** `node --test "packages/*/src/*.test.ts" "adapters/*/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 4: Implement.**
- [ ] **Step 5: Run** the three checks. Expected: PASS.
- [ ] **Step 6: Try it with the real agent,** at most 1 dollar. `experiments/languages.ts` gets the case `maket`, which uses `argumentsFor` and `prepareToolchains` without any change. Each language must pass twice. This needs the programs of all four languages. When one is missing, ask the owner before you install it.
- [ ] **Step 7: Commit** `feat: tests in Go, Rust, Kotlin and Flutter`

---

### Task 16: Import readers for Go, Rust, Kotlin and Dart

**Files:** Create `adapters/scanner-imports/src/{go,rust,kotlin,dart}.ts`. Modify its `index.ts` and its page. Test: `adapters/scanner-imports/src/{go,rust,kotlin,dart,index}.test.ts`.

**Interfaces:**
- Consumes: `Project`, `Reader` (task 3).
- Produces: `createScanner()` uses all seven readers. `.kt`, `.kts`, `.java`, `.go`, `.rs` and `.dart` leave the list of endings that Maket can't read.

**Rules:**

- The walk also leaves out `target`, `build`, `.gradle`, `.dart_tool` and `vendor`, but only beside a `Cargo.toml`, a Gradle file, a `pubspec.yaml` or a `go.mod`. A part may have a folder called `build`.
- Each reader removes comments and texts first, as the one for Swift does. In Go and Dart, the text after `import` stays.
- **Go:** `import "a/b"` and the form with parentheses, with any name before the path. The path begins with the `module` of a `go.mod`, and the rest is the folder.
- **Rust:** a crate of the project counts when its name stands before `::`, or after `use` or `extern crate`, and when the `Cargo.toml` of the file names it. `-` becomes `_`. When two parts are in one crate, both are `notChecked`, because Rust needs no import between them. So is a part whose `Cargo.toml` gives a dependency another name with `package =`.
- **Kotlin and Java:** the line `package a.b` says to which package a file belongs. Each place where the code names a known package, followed by `.`, is an import of it, also without the word `import`. The longest known package counts. A package with files of two parts makes both `notChecked`.
- **Dart:** `import`, `export` and `part`, also the files after `if (…)`. `package:<name>/x.dart` is `lib/x.dart` beside the `pubspec.yaml` with this name. Every other path begins at the folder of the file.

- [ ] **Step 1: Write the failing tests,** one table for each language, as in task 3:

```ts
const go = [[`import "example.com/notes/store"`, ["store"]], [`import (\n\ts "example.com/notes/store"\n\t"fmt"\n)`, ["store"]], [`// import "example.com/notes/store"`, []]];
const rust = [["use notes_store::name;", ["store"]], ["fn f() { notes_store::name(); }", ["store"]], ["use serde::Serialize;", []], [`let t = "notes_store::x";`, []]];
const kotlin = [["import notes.store.name", ["store"]], ["import notes.store.*", ["store"]], ["val n = notes.store.name()", ["store"]], ["import java.io.File", []]];
const dart = [["import 'package:store/store.dart';", ["store"]], ["export '../../store/lib/store.dart';", ["store"]], ["import 'a.dart' if (dart.library.io) 'package:store/io.dart';", ["store"]], ["import 'dart:io';", []]];
test("two parts in one crate, and in one package of Kotlin, are not checked", …);
test("a folder called build in a part with TypeScript is still read", …);
test("a forbidden import is refused in each of the seven languages", …);          // in packages/runner/src/runner.test.ts
```
- [ ] **Step 2: Run** `node --test "adapters/scanner-imports/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** In the test of task 3 with Swift and Kotlin code, C# takes the place of Kotlin.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Maket reads the imports of Go, Rust, Kotlin and Dart`

---

# Session 3

### Task 5: Several documents, kept beside the log

**Files:** Create `packages/contracts/src/documents.ts`, `packages/description/src/documents.ts`, `packages/runner/src/documents.ts`, `packages/cli/src/documents.ts`. Modify `packages/contracts/src/{events,ports}.ts`, `packages/description/src/source.ts`, `packages/engine/src/{state,snapshot}.ts`, `packages/runner/src/{runner,effects,memory,build-folder}.ts`, `adapters/store-file/src/index.ts`, `adapters/workspace-git/src/index.ts`, `packages/conformance/src/{store,workspace}.ts`, `packages/server/src/server.ts`, `packages/cli/src/{main,text}.ts`, `maket/description/contracts/local-api/*`. Test: the test files beside them.

**Interfaces:**
- Produces:

```ts
// contracts/src/documents.ts
/** A file of the owner, as it is sent and kept. `path` is below the folder that was sent. */
export type SentFile = { path: string; text: string } | { path: string; base64: string };
export type DocumentFile = { path: string; kind: "text" | "picture" | "pdf"; entries: number };
export type DocumentEntry = { file: string; number: number; text: string; under: string[] };
export type EntryRange = { file: string; from: number; to: number };
/** The documents of a request in memory. `request` is the one under which the files are kept, and `entries` holds those that this request must cover. */
export type Documents = { request: string; files: DocumentFile[]; entries: DocumentEntry[] };
// events.ts: change-requested gets
documents?: DocumentFile[]
continues?: { request: string; open: EntryRange[] }          // used from task 8
// RequestBodySchema gets: documents?: SentFile[].  `source` stays for old clients, and means one text file
// ports.ts: Store gets   keep(request: string, files: SentFile[]): Promise<void>   and   kept(request: string): Promise<SentFile[]>
//           Workspace.commitDescription(files, message, sources?: Record<string, string | Uint8Array>)
// description/src/documents.ts
export const readDocuments: (files: SentFile[]) => Result<{ files: DocumentFile[]; sent: SentFile[] }>;     // `sent` has the safe names
export const entriesIn: (sent: SentFile[], open?: EntryRange[]) => DocumentEntry[];
// State and Snapshot: `source` becomes  documents: { request: string; files: DocumentFile[]; open: EntryRange[] | null } | null
// Runner: documents(): Promise<Documents | null>.  Shell gets the same.  request() gives { ok: true; documents: DocumentFile[] } | { ok: false; reason: string }
```

**Rules:**

- **Entries.** Each text file is numbered from 1 with `sourceEntries`. A picture or a PDF is one entry with the number 1 and the text `A picture. Open the file to see it.` or `A PDF file. Open the file to see it.`
- `sourceEntries` also knows the marks `a)`, `a.`, `(a)`, `(1)`, `i)` and a label such as `REQ-1:`, `FR-2.3:` or `[REQ-1]` at the start of a line. A label begins an entry also directly below another line. `a.` and `i)` count only when the line before is empty or is an item, because they can be the end of a sentence. The label stays in the text.
- `sourceEntries` needs less than a second for 20,000 lines, also when they hold only code marks. The closing mark of a block is looked up in a list that is made once.
- **Names.** Each piece of a path gets the rules of `fileName`. `coverage.md` in the top folder becomes `document-coverage.md`. A second file with the same safe name gets `-2` before its ending. Nothing leaves the folder: `..`, an absolute path and an empty piece are refused.
- **Refused,** each with a sentence that names the file: no readable file at all, a text file with NUL (`Maket can read only text, such as Markdown`), one that is not UTF-8 (`The file is not UTF-8. Save it as UTF-8 to send it`), one without text, a kind that Maket does not know. The CLI leaves files of an unknown kind out before it sends, and names them.
- **Keeping.** The runner calls `keep` before it writes the event. The adapter writes to `<run data>/sources/<request>/`, next to the log, first into a folder with the ending `.new`, and then renames it. A request that is refused leaves no folder. `kept` fails with `The documents of this request are not in the run data any more.`
- **A log of 3b** has the text in the event. The state makes `documents` from it, and `Runner.documents()` takes the text from there.
- The entries are calculated once for each request and then kept in memory.
- `commitProposal` writes each file to `maket/sources/<request>/<path>` without a change, byte for byte.
- **The body** of `POST /api/requests` may have 100 MB, because base64 makes files longer. All other addresses keep 1 MB. The sum of all files may be 70 MB: `The files have <n> MB together. Maket accepts 70.`
- **The command** `request <project> [<file>] [--source <file or folder>]` prints what `#documents` shows below "How you send them": the sentence, one line for each text file with its entries, one line for each folder with pictures, and the files that were not sent. Links are not followed. Above 600,000 characters it adds: `This is more than the 600,000 characters that were tried. One agent reads everything, so check the coverage with more care.`

- [ ] **Step 1: Write the failing tests**

```ts
// source.test.ts, added to the table of today
["letters", "a) add\nb) list\n(c) remove", ["a) add", "b) list", "(c) remove"]],
["labels directly below each other", "REQ-1: add\nREQ-2: list", ["REQ-1: add", "REQ-2: list"]],
["a letter at the end of a sentence", "Choose plan\na. Then go on.", ["Choose plan a. Then go on."]],
test("20,000 lines of code marks take less than a second", …);
// documents.test.ts
test("each file begins with the number 1", …);
test("two files with the same safe name are both kept", () => {                   // Review Focus 2
  assert.deepEqual(paths(["Ü ber.md", "Ä ber.md", "coverage.md", "a/coverage.md"]), ["--ber.md", "--ber-2.md", "document-coverage.md", "a/coverage.md"]);
});
test("each reason for which a file is refused", …);                                // also "../a.md" and "/a.md"
test("only the open ranges give entries", …);
// store.ts (conformance): "kept files come back byte for byte", "a request without files fails with a sentence"
// workspace.ts (conformance): "a picture is committed byte for byte"
// runner.test.ts
test("the log holds no text of a document", …);
test("a request of milestone 3b that waits keeps its document", …);               // milestone3bLog("waiting"), Review Focus 1
test("killed after keep and before the event: the request can be sent again", …);
// server.test.ts: 2 MB of pictures are accepted, 2 MB for /api/decisions are not
// main.test.ts: the output of `#documents` for a folder with 5 documents, 3 pictures and budget.docx
```
- [ ] **Step 2: Run** `node --test "packages/*/src/*.test.ts" "adapters/*/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** Until task 6, a proposal for several files is checked by entry number within the only file, so this task tests only the sending, keeping and committing of several files.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: a request can come with a folder of documents and pictures`

---

### Task 6: The coverage in ranges

**Files:** Modify `packages/contracts/src/sessions.ts`, `packages/description/src/coverage.ts`, `packages/runner/src/{prompts,answer,effects,build-folder}.ts`, `packages/attention/src/index.ts`, `packages/views/src/coverage.ts`, `examples/notes/script.ts`. Test: the test files beside them.

**Interfaces:**
- Consumes: `DocumentEntry`, `Documents` (task 5).
- Produces:

```ts
// sessions.ts
export type CoveredRange = { file: string; from: number; to: number; status: Covered["status"]; where?: string[]; why?: string };
// ShapeResultSchema.coverage accepts Covered and CoveredRange. The JSON Schema in resultSchemas.shape has only CoveredRange
// description/src/coverage.ts
export type Fate = { entry: DocumentEntry; status: Covered["status"]; where: string[]; why: string | null };
export const expandCoverage: (entries: DocumentEntry[], coverage: (Covered | CoveredRange)[]) => Fate[];       // entries that no line covers are left out
export const checkCoverage: (entries: DocumentEntry[], coverage: (Covered | CoveredRange)[] | undefined, d: Description) => Problem[];
export const coverageText: (documents: Documents, coverage: (Covered | CoveredRange)[], d: Description) => string;
```

**Rules:**

- A line of the old form counts for the only file. With several files it is a problem.
- **Problems,** each at `coverage`: `<file>: <from> to <to> are missing. The first one is: "<80 characters>"`, one for each gap. `<file>, <n> is covered twice`. `<file>, <from> to <to>: this file has the entries 1 to <n>`. `There is no file <file>`. `<file>, <from> to <to>: an included entry needs a line of its own`. The problems about `where` and `why` stay, with the new name of the entry. When an entry is not open in this request, it does not exist.
- At most 50 problems go to the agent, and then `and <n> more`.
- `checkCoverage` and `expandCoverage` need less than a second for 10,000 entries with a line each.
- **`coverage.md`** has one row for each line of the coverage: `Entry` (`product.md, 120 to 310`), `What the document says` (only for a single entry), `What happened to it`, `Where it is, or why not`.
- **The prompt** of a proposal uses the text `RANGES`, `STATUS` and `PICTURE_RULE` of `adapters/harness-claude-code/experiments/documents.ts` word for word, and the entries with their files and headings in the form of `linesOf` there. A single file uses the same text.
- **The files for the agents.** Before a proposal or an answer starts, Maket writes all files of the request to `maket/build/sources/<request>/` in the folder where the agent works. The prompt names this path. Git ignores the folder already.
- **The answer to a question** gets the lines of the coverage in place of all entries, and the sentence: "The documents are in `maket/build/sources/<request>`. Search them with the tool Grep when the question is about what they say."

- [ ] **Step 1: Write the failing tests**

```ts
// coverage.test.ts
test("a range covers its entries, and a gap is one problem", () => {
  assert.deepEqual(whats([range("a.md", 1, 3, "later", "Another journey."), range("a.md", 6, 9, "later", "Another journey.")]), [`a.md: 4 to 5 are missing. The first one is: "four"`]);
});
test("each other problem", …);                                                     // a table with one row for each sentence above
test("the old form counts for a single file, and not for two", …);                 // Review Focus 1
test("10,000 entries with a line each take less than a second", …);
test("200 problems give 50 and a number", …);
// sessions.test.ts: the JSON Schema for a proposal has no property `entry`
// prompts.test.ts: two files, each heading once, a picture with its path
// runner.test.ts: "the agent of a proposal finds the pictures in its folder", also in the second round, in the folder of the change
// answer.test.ts: the prompt for 2,500 entries has less than 20,000 characters
```
- [ ] **Step 2: Run** `node --test "packages/*/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** Change the coverage in `examples/notes/script.ts` to ranges.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: a proposal covers thousands of entries in several files without a gap`

---

### Task 7: Design files on pages, and the question about a missing diagram

**Files:** Modify `packages/contracts/src/{description,sessions,views}.ts`, `packages/description/src/{parse,form}.ts`, `packages/runner/src/{pages,templates,reader,effects}.ts`, `packages/planning/src/context.ts`, `packages/engine/src/state.ts`, `packages/views/src/page.ts`, `packages/web/public/pages.js`, `packages/cli/src/check.ts`, `maket/description/contracts/local-api/*`. Test: the test files beside them.

**Interfaces:**
- Consumes: `Documents`, `expandCoverage`.
- Produces:

```ts
// description.ts: FeaturePageSchema gets   designs?: string[]      paths below maket/sources, such as "<request>/design/garden.png"
// sessions.ts: ReadResultSchema gets       steps?: { page: string; why: string }[]
// runner/src/pages.ts: checkProposal(files, proposal, designs: string[])       `designs` holds every path that may be named
// views.ts: the view of a feature gets     designs: string[]       complete paths in the project
```

**Rules:**

- `designs` may name the pictures and PDF files of this request, and what a page in main names already. Anything else: `The design file <path> does not exist. The design files of this request are: <list>`. `check` looks for the files in `maket/sources`, and a missing one is a problem.
- A picture or PDF with the status `included` must be named under `designs` of at least one page: `<path> is included, but no page names it under designs`.
- The template of a detail page gets `designs: ["{{request}}/{{file}}"]`, and `FIELDS` says: "`designs` names the pictures that show the screen of this page. Leave it out when there is none." The prompt lists each picture with the exact text for `designs`.
- The context of a task gets the section "Design files" when a page of its behaviours has some: "Open each of these with the tool Read before you build the screen: `maket/sources/<path>`. Do not open the other files in maket/sources. The description replaces them."
- The view of the feature shows "Design files" with the paths as text. The pictures themselves are not shown.
- **The diagram.** The prompt of the reader gets, for each page, the line `Diagram: none`, `Diagram: flow` or `Diagram: sequence`, and the question of the experiment: "In `steps`, name each page that describes more than five steps that happen one after the other, and that has no diagram. A list of rules is not a list of steps. When there is none, the list is empty." Each answer becomes an unclear point with the text `An agent read only the changed pages, and found more than five steps without a diagram. <why>`. So the page is written again once, as for every other unclear point.

- [ ] **Step 1: Write the failing tests**

```ts
// parse.test.ts: a page with and without `designs`
// pages.test.ts: an unknown design file, one of an earlier request that main names, an included picture that no page names
// context.test.ts: "a task gets the design files of its own pages only"
// reader.test.ts: the line about the diagram for each kind, and the exact question
// state.test.ts: "a page without a diagram is unclear", "a result without the field `steps` says nothing"
// check.test.ts: "a design file that is missing in maket/sources"
```
- [ ] **Step 2: Run** `node --test "packages/*/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: the agent that builds a screen opens its design file`

---

### Task 8: A second agent, the folded list, and continuing with "Later"

**Files:** Modify all places for the new role `coverage`, `packages/contracts/src/{sessions,events,views}.ts`, `packages/engine/src/{state,decide,hold,snapshot}.ts`, `packages/runner/src/{effects,runner,prompts,memory}.ts`, `packages/views/src/{coverage,decision,request,conversation,agents}.ts`, `packages/server/src/server.ts`, `packages/cli/src/{main,text}.ts`, `packages/web/public/{app,coverage,route,words,style}.*`, `examples/notes/script.ts`, `maket/description/contracts/local-api/*`. Test: the test files beside them.

**Interfaces:**
- Consumes: `expandCoverage`, `Documents`.
- Produces:

```ts
// sessions.ts
export type CoverageResult = { wrong: { file: string; entry: number; why: string }[] };
// events.ts: proposal-checked gets   leftOut?: number            how many entries are dropped or not a requirement
// State.proposal gets   leftOut: number; doubts: CoverageResult["wrong"]; unread: number       `unread` counts the groups without a result
// State gets            left: { request: string; files: DocumentFile[]; open: EntryRange[] } | null     what the last complete request left for later
// session ids: coverage:<round>:<group>, with groups of 100, one after the other
// views.ts
export type CoverageGroups = {
  documents: number; pictures: number; all: number; included: number; isFullyRead: boolean;
  doubts: (CoverageRow & { says: string; doubt: string })[]; dropped: CoverageRow[]; notRequired: CoverageRow[];
  later: { file: string; count: number; headings: { title: string; count: number; why: string | null }[] }[];
};
// CoverageRow gets file: string | null, which is null when the request has one file
// approval.coverage: CoverageGroups | null.   CoverageView = { kind: "Coverage"; project; proposal: number; folder: string; groups: CoverageGroups | null }
// GET /api/entries/included   and   GET /api/entries/later:<file>   ->   { kind: "Entries"; rows: CoverageRow[] }
// POST /api/requests accepts continues?: true.    The command request gets --continue
```

**Rules:**

- **When.** After the reader, and after the one rewrite, for the proposal that the owner will see. Without a dropped entry or one that is no requirement, no agent starts. The role has no tools, runs alone, and gets the prompt `checkPrompt` of the experiment word for word, with the entries `(n-1)*100+1` to `n*100` of those that are left out.
- A group that fails is not tried again. It adds 1 to `unread`, and the next group starts. An interrupted one waits like every other agent.
- An answer about an entry that is not in the two groups is left out by the view. The doubts are added to the notes of the next proposal: `A second agent doubts <file>, <n>: <why>`.
- **What the owner reads** is `#documents`: "Look at these first", "Dropped", "Not a requirement", "Later", and the included entries on demand. An empty group is left out. When `unread` is above 0, "Look at these first" says: `The second agent could not read all entries that are left out, so read them with more care.`
- "Later" is grouped by file and by the headings above the entries. A heading shows a reason only when all its entries have the same one. Entries without a heading stand under "Without a heading". The single entries are loaded and drawn when a heading or "Show the entries that are in this proposal" is opened for the first time.
- The same nodes draw the approval and `#/coverage`. After the approval, `#/coverage` shows the status of each included entry. `status` prints the doubts, "Dropped" and "Not a requirement", and for "Later" one line for each file.
- **Continuing.** When a request with documents is complete, `left` holds the ranges that are "later". A request that stopped leaves the earlier `left` as it was. `--continue` sends no files: the runner puts `documents` and `continues` from `left` into the event. Without `left`: `No earlier request has entries that are "Later". Send your documents with --source.` With `--source` too: `Use --source or --continue, and not both.`
- The log of 3b has the document in its first request, so a later `--continue` works for it too. The runner then reads the text from that event.
- The second request writes only its `coverage.md`. The documents stay in the folder of the first one, and the paths for `designs` name that folder.
- The sentence after sending: `The request is sent. The agent gets the <n> entries that are "Later", with the same numbers.`

- [ ] **Step 1: Write the failing tests**

```ts
// decide.test.ts
test("250 entries that are left out are read in three groups, after the reader", () => {
  assert.deepEqual(ids, ["shape:1:1", "check-proposal:1:1", "read:1:1", "coverage:1:1", "coverage:1:2", "coverage:1:3"]);
});
test("a rewrite is read, and not the proposal before it", …);
test("a group that fails is counted, and the owner is asked all the same", …);
test("no entry is left out: no agent starts", …);
test("a group waits at the spending limit and continues", …);
// state.test.ts: `left` after a complete request, after a stopped one, and after a second request that leaves some again
// coverage.test.ts (views): the content of `#documents`, a doubt about an included entry, a heading with two reasons, one file
// runner.test.ts
test("the second request covers only what was left, with the same numbers", …);
test("a request of milestone 3b can be continued", …);                             // milestone3bLog("complete")
// server.test.ts: both addresses, a file name with a slash, an unknown one gives 404
// main.test.ts: --continue, both options, nothing left
```
- [ ] **Step 2: Run** `node --test "packages/*/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** The notes example gets one doubt.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Look at it.** A script in the scratch folder sends 2,500 entries of `experiments/gardens.ts` with a simulated proposal. Compare with `#documents`, in light and dark. The Build Dashboard must answer in less than a second.
- [ ] **Step 6: Commit** `feat: a second agent doubts what a proposal leaves out, and a later request continues with the rest`

---

# Session 4

### Task 9: The guide says how to update and back up

**Files:** Modify `packages/contracts/src/{description,sessions,events,ports,views}.ts`, `packages/description/src/{guide,parse}.ts`, `packages/runner/src/{guide,effects,memory}.ts`, `adapters/checks-local/src/{index,guide}.ts`, `adapters/workspace-git/src/index.ts`, `packages/conformance/src/workspace.ts`, `packages/views/src/guide.ts`, `packages/web/public/guide.js`, `packages/cli/src/text.ts`, `examples/notes/script.ts`, `adapters/harness-claude-code/experiments/guide.ts`, `docs/experiments/guide.md`, `maket/description/contracts/local-api/*`. Test: the test files beside them.

**Interfaces:**
- Produces:

```ts
// description.ts: GuideResultSchema gets, all exactOptional
update?: { before: GuideStep[]; after: GuideStep[] }       // `before` runs with the old files, and `after` with the new ones
data?: string                                              // where the data is, or that there is none
backup?: GuideStep[]; restore?: GuideStep[]; deploy?: GuideStep[]
keys?: { name: string; purpose: string; from: string; to: string }[]
// GuideCheck with passed: true gets   updatedFrom?: "before" | "same"
// resultSchemas.guide requires update, data and backup
// description/src/guide.ts
export const PULL = "git pull --ff-only maket main";
export const guideSteps: (g: GuideResult) => Numbered[];    // Numbered gets  chapter: Chapter  and  isFixed: boolean
type Chapter = "start" | "test" | "update" | "backup" | "restore" | "deploy" | "stop";        // in this order, "Keys" stands after "Deploy"
// ports.ts
// Workspace: cleanCopy(from?: "main" | "change"): Promise<{ dir: string }>.   renewCopy(): Promise<void>   moves that copy to the head of the change, and keeps what git ignores
// Checks.follow gets   home: "new" | "same"
```

**Rules:**

- **The form.** An agent must return `update`, `data` and `backup`. Without steps under `backup`, `restore` must be empty too. An old guide without the new fields stays valid, and shows no new chapter.
- **Two fixed steps** in "Update", written by code: first `Save the data first, as in “Back up”.`, when `backup` has steps, and between `before` and `after` `Get the new version into your clone.` with the command `PULL`. Both are for a person. The note of the second is in `#guide`. They have numbers like all other steps.
- **"Deploy":** code sets `person` on each step, whatever the agent says.
- **Keys.** `checkGuide` refuses a guide in which any text looks like a key: `The guide seems to contain a real key. Write only its name`. It looks for `-----BEGIN`, for the beginnings `sk-`, `ghp_`, `gho_`, `github_pat_`, `xoxb-`, `xoxp-`, `AKIA` and `AIza` followed by at least 16 letters or digits, and for a run of at least 32 letters, digits, `+`, `_` or `-` that has a small letter, a capital letter and a digit. The problem does not repeat the text.
- **The home folder.** `follow` sets `HOME` and `CFFIXED_USER_HOME` to `checksDir/home`. `new` empties it first. Tests and check commands keep the real one.
- **The copy** lies one folder deeper, in `<run data>/copy/project`, so that a step can write beside it, such as a backup. `cleanCopy` removes all of `<run data>/copy`.
- **The check,** in this order. Only steps without `person` run.
  1. A clean copy of the change, `home: "new"`: `start`, `test`, `backup`.
  2. When there are steps for it, `home: "same"`: `restore`, then `start`.
  3. When main has a guide with `checked.passed`: a clean copy of `main`, `home: "new"`, with `start` and `test` of that old guide. Then `before`. Then `renewCopy()`, `after`, and the new `start`. `updatedFrom` is `before`.
  4. When main has no such guide, `before`, `after` and `start` run in the copy of step 1, with `home: "same"`, and `updatedFrom` is `same`. When the old guide fails now, the new one is not at fault. Maket then makes a clean copy of the change again, runs `start` and `test` in it, and goes on in the same way.
- A step that fails when it runs again has the sentence `This step worked before. It failed after the chapter “<Restore or Update>”.` in its reason.
- **The view** is that of `#guide`, with these lines below the titles: Update `When Maket has completed a later request. Maket checked these steps from the version before.`, or for `same` `When Maket has completed a later request. There was no version before this one, so Maket checked these steps on the same version.` Back up: the text `data`. The others as in `#guide`. Steps of "Deploy" have the label "Only a person can do this".
- **The prompt** gets these lines:

```text
- `update`: how to go from the version before to this one, when the product runs and has data. `before` holds the steps with the old files, such as stopping it. `after` holds the steps with the new files, such as installing packages and changing the data to a new form. Do not write how to get the new files, and do not write how to start the product again. Code adds both. The steps must also work when nothing has changed.
- `data`: one or two sentences that say where the product keeps its data. When it has none, say that there is nothing to save.
- `backup`: how to save the data to a place beside the folder of the project, such as `../<name>-backup`. Leave it empty only when there is no data.
- `restore`: how to bring this backup back, when the product does not run. Leave it out when there is no data.
- `deploy`: only when the product runs on another computer. Nobody runs these steps before the person does.
- `keys`: only when the product needs keys or passwords: the name, what it is for, where a person gets it, and where it goes. Never write a real key.
The commands run with an empty home folder, and a program runs `start` again after `restore` and after `update`.
```

- [ ] **Step 1: Write the failing tests**

```ts
// guide.test.ts (description)
test("the numbers go through all chapters, with the two fixed steps", …);
test("without data, Update does not begin with the backup", …);
test("a guide of milestone 3b is read and written without a change", …);
test("each text that looks like a key is refused, and is not repeated", …);        // the texts are put together from two pieces, so that no scanner of repositories reports the test
test("a commit id, a path and an address are no keys", …);
// guide.test.ts (runner), with simulated ports: the exact order of the calls for a first request, for a second one, without data, and with an old guide that fails now
// checks-local/src/guide.test.ts: `new` empties the home folder, `same` keeps it, and both variables point to it
// workspace.ts (conformance): "a copy of main", "a renewed copy has the new files and keeps ignored ones", "a file beside the copy is gone in the next one"
// views/guide.test.ts: the content of `#guide`
```
- [ ] **Step 2: Run** `node --test "packages/*/src/*.test.ts" "adapters/*/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** The notes example says that the service keeps its notes in memory, so there is nothing to save. With the answer "In a file" it has steps for both.
- [ ] **Step 4: Run** the three checks, and `pnpm test` two more times. Expected: PASS each time.
- [ ] **Step 5: Try it with the real agent,** at most 3 dollars: `node experiments/guide.ts update` lets it write the guide for the notes example with the file store, once as a first version and once after a change of the file format. Good enough: each guide passes all checks at the first or second attempt. You may change the prompt twice. Write the results into `docs/experiments/guide.md`.
- [ ] **Step 6: Look at it.** Compare with `#guide`, in light and dark.
- [ ] **Step 7: Commit** `feat: the guide says how to update the product and how to back it up, and Maket tries both`

---

### Task 10: The history file

**Files:** Modify `packages/contracts/src/{events,ports}.ts`, `adapters/workspace-git/src/copy.ts`, `packages/engine/src/decide.ts`, `packages/views/src/request.ts`, `packages/conformance/src/workspace.ts`. Test: `adapters/workspace-git/src/copy.test.ts`, `packages/views/src/request.test.ts`, `packages/engine/src/decide.test.ts`.

**Interfaces:**
- Produces: `copyMain(shared)` gives `{ folder: string; history: string } | { problem: string }`. The field `copy` of `change-closed` gets `history?: string`.

**Rules:**

- Both are made from one commit, which is read once at the beginning. The bundle holds the branch `main` with its complete history: `git bundle create <file> refs/heads/main`. When `git bundle list-heads` then names another commit, the copy fails with `The main branch changed while it was copied.`
- Maket writes `<name>.new-<pid>` and `<name>.bundle.new-<pid>` first. Only when both are complete, it renames them: the old folder away, the new folder, the new file. When a rename fails, it puts the old ones back. So the two always belong together.
- A file `<name>.bundle` is replaced only when its newest commit exists in the project. Otherwise: `<file> was not made by Maket for this project, so it was not changed. Move it, or choose another shared folder.` A link counts as not made by Maket. Nothing is written then, also not the folder.
- The file has the mode 0644. Files with `.bundle.new-` that an earlier copy left behind are removed when their newest commit is known, or when they can't be read and carry the name of this project.
- The texts: ` A copy is in <folder>. All commits are in <file>.` A log without `history` gives the text of today.

- [ ] **Step 1: Write the failing tests**

```ts
// copy.test.ts
test("the owner clones the file and pulls the next request", async () => {
  // git clone -o maket -b main <shared>/project.bundle clone. Then a second request, copyMain again, and in the clone: git pull --ff-only maket main
  assert.equal(await head(clone), await head(repo));
});
test("the copy and the file have the same commit", …);
test("a file of another project, a text file and a link are not changed, and the copy stays too", …);
test("the file can't be written: the earlier two stay and still belong together", …);   // Review Focus 5: the target of the file is a folder that is not empty
test("the shared folder is gone: a problem, and no error", …);
test("what an earlier copy left behind is removed", …);
// runner.test.ts: "a copy that fails does not stop the end of a request"
```
- [ ] **Step 2: Run** `node --test adapters/workspace-git/src/copy.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: the owner can pull the commits of the product from a file in the shared folder`

---

### Task 11: A list of all tasks, and a page for each

**Files:** Create `packages/views/src/tasks.ts`, `packages/web/public/tasks.js`. Modify `packages/contracts/src/{events,views}.ts`, `packages/runner/src/{effects,verify}.ts`, `packages/server/src/server.ts`, `packages/web/public/{app,route,style}.*`, `packages/cli/src/{main,text}.ts`, `maket/description/contracts/local-api/*`. Test: `packages/views/src/tasks.test.ts`, `packages/web/test/route.test.js`, and those of the changed files.

**Interfaces:**
- Produces:

```ts
// events.ts: task-verified gets   changed?: string[]   and   tests?: { passed: number; failed: number; failedFirst: number }
type TaskState = "Failed" | "Waits for you" | "In review" | "Building" | "Waiting" | "Merged";
export type TasksView = {
  kind: "Tasks"; project: string; request: string; counts: string;
  tasks: { id: string; title: string; part: string; behaviours: string[]; attempts: number; state: TaskState; now: string | null }[];
};
export type TaskView = {
  kind: "Task"; project: string; id: string; title: string; state: TaskState; part: Ref | null; features: Ref[]; needs: { id: string; title: string }[];
  attempts: number; behaviours: string[]; command: string;
  rounds: { number: number; result: "Merged" | "Failed" | "In work"; workedMs: number; costUsd: number | null;
    entries: { at: string; title: string; texts: string[]; files: string[]; output: string | null }[] }[];
};
export const tasksView: (i: DashboardInput) => TasksView | null;
export const taskView: (i: DashboardInput, task: string) => TaskView | null;
// GET /api/tasks, GET /api/task/<id>.   Addresses #/tasks and #/task/<id>.   The command: tasks <project>
```

**Rules:**

- The views are `#tasks`, `#task` and `#task-failed`, word for word. Order of the states as in the type. A task without a part says "All parts together". The filter by part is there only with two parts or more, and stays while the page is refreshed.
- `set-aside` is "Failed", `blocked` is "Waits for you", `reviewing` is "In review", `waiting` is "Waiting", `merged` is "Merged", and every other state is "Building". `now` says what happens: `An agent works on it for <time>`, `Maket prepares a clean folder`, `Maket runs the tests`, `<One agent or Two agents> review it`, `Maket merges it`, `Waits for “<title>”`, `Waits for <n> tasks`, `Waits for a free agent`.
- `counts` names only what is there, as in `#tasks`: `5 merged, 2 in work, 2 waiting, 1 failed.`
- Only events since the last `tasks-accepted` count. A task that does not exist gives 404 and the sentence `This task does not exist, or it belongs to an earlier request.`
- The latest round stands first. Each entry comes from one event, with the titles of `#task`. An older log has no changed files and no numbers of tests. It then says `All checks passed`, or the problems. Waits for the agent are entries too: `The agent was not available`, with the reason.
- The command below is `trace`, with full paths. The card of the request gets "Show all tasks" when there are tasks, and the list of failed tasks links to its pages.

- [ ] **Step 1: Write the failing tests**

```ts
// tasks.test.ts
test("the content of #tasks", …);                                                  // ten tasks as in the mock-up, built from events
test("each state has its words", …);                                               // a table with one row for each TaskStatus
test("the content of #task and #task-failed", …);
test("a task of a log of milestones 1 to 3b has a page", …);                       // every task of every recorded log, without an error
test("the same id in two requests: only the last one counts", …);
// verify.test.ts: the numbers of tests, and of those that failed first
// route.test.js: #/tasks, #/task/a-b, #/task/%
// server.test.ts, main.test.ts: both addresses, and the command `tasks`
```
- [ ] **Step 2: Run** `node --test "packages/views/src/tasks.test.ts" "packages/web/test/*.test.js"`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Look at it.** Run the example, and compare each of the three views, in light and dark, while tasks are built.
- [ ] **Step 6: Commit** `feat: a list of all tasks, and what happened to each`

---

### Task 12: Changes since last viewed

**Files:** Create `packages/views/src/since.ts`. Modify `packages/contracts/src/{events,views}.ts`, `packages/engine/src/{state,snapshot}.ts`, `packages/runner/src/runner.ts`, `packages/server/src/server.ts`, `packages/views/src/dashboard.ts`, `packages/web/public/{app.js,index.html,style.css}`, `packages/cli/src/{main,text}.ts`, `maket/description/contracts/local-api/*`. Test: `packages/views/src/since.test.ts`, and those of the changed files.

**Interfaces:**
- Produces:

```ts
// events.ts: ViewerLookedSchema gets   until?: number            the last event that the person had on the screen
// state.ts: lookedAt is `until`, or the number of the event without it
// Runner gets   seen(until: number, by: string): Promise<{ ok: true } | { ok: false; reason: string }>
//               views() also gives  before: { snapshot: Snapshot; required: string[] } | null      the state at lookedAt
// Dashboard gets
since: { from: string | null; until: number; items: { title: string; text: string; links: { title: string; to: string }[] }[] } | null
export const sinceView: (i: DashboardInput) => Dashboard["since"];
// POST /api/seen  { "until": 412 }.   The command: seen <project>
```

**Rules:**

- The section stands below the request, as in `#dashboard`. It is null without an item, and then the section is not there. `from` is the time of the last view, and null before the first one. Then the line says `Since the request began. Only what is different now. Something that changed and changed back is not in the list.`
- **The start** is the event `lookedAt`, or the beginning of the last request when that is later. So a project of milestone 3b does not list its whole past.
- **The items,** in this order, from a comparison of the two states: each task that failed since then. How many tasks were merged. The features whose status is different, with the old and the new one. The titles of parts and contracts that are different. The temporary solutions that were added. How many decisions agents made themselves. Singular and plural are written out.
- When the proposal of the request was accepted after the last view, a feature has no "before", and the text is only `“<title>” is now <status>.` A feature that is now "Planned" is then left out, because the owner has just approved it.
- **Nothing is lost when something changes meanwhile:** the button sends the `until` that came with the list on the screen. `seen` refuses a number above the last event, and ignores one below `lookedAt`.
- The view has its own record in the log, so it counts in every browser. It leads to no decision, and can be sent when no request is active.
- `status` prints the same list, and the complete command `seen`.

- [ ] **Step 1: Write the failing tests**

```ts
// since.test.ts
test("the content of #dashboard", …);
test("a feature that changed and changed back is not in the list", …);
test("nothing is different: no section", …);
test("before the first view, the list begins with the request", …);                // also for milestone3bLog("complete")
test("a feature that the owner has just approved is not listed as planned", …);
// runner.test.ts
test("what happens after the page was loaded stays in the list", …);               // Review Focus 4
test("a number above the last event is refused, and a smaller one changes nothing", …);
// server.test.ts: /api/seen with and without a number.   main.test.ts: `seen`, and the list in `status`
```
- [ ] **Step 2: Run** `node --test packages/views/src/since.test.ts packages/runner/src/runner.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** The state at `lookedAt` is calculated once for each value, because the browser asks often.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Look at it.** Run the example, press the button while tasks are built, close the tab, and open it again. Light and dark.
- [ ] **Step 6: Commit** `feat: the Build Dashboard lists what changed since it was last viewed`

---

### Task 13: A second example with three parts

**Files:** Create `examples/gardens/{package.json,request.md,second-request.md,script.ts}`, `examples/gardens/documents/{product,service,content}.md`, `examples/gardens/documents/design/{near,garden}.png`, `examples/gardens/files/**`, `packages/cli/src/gardens.test.ts`. Modify `.github/workflows/check.yml`, `packages/cli/src/behaviours.test.ts`, `README.md`.

**Interfaces:**
- Consumes: everything before.
- Produces: one example that uses each new rule, with the simulated agent and real test commands.

**Rules:**

- The product is the invented one of the mock-ups: **Gardens.** The parts are `service` (TypeScript, keeps its data in a file), `pipeline` (Python, reads the content files) and `app` (a Swift package, without a simulator, so that it also runs where no device is installed).
- Each has few files. `pipeline` uses `unittest` and a file of its own of about 40 lines that writes the report, because pytest may be missing. The documents have about 40 entries together. The pictures are made by `experiments/gardens.ts`.
- One behaviour belongs to `service` and `app`: "A message with more than 500 characters is refused."
- **The script has one case for each new rule,** in one run:

| Rule | What happens |
|---|---|
| A gap in the coverage | The first proposal leaves out two entries of `content.md` and is written again |
| An included picture without a page | The same first proposal |
| A doubt of the second agent | One dropped entry |
| A missing diagram | The reader names one page, and the rewrite has a flow |
| A forbidden import | The first attempt of a task in `pipeline` imports from `service`. The merge is refused |
| A check command that fails after a merge | The first attempt of a task in `service` |
| A behaviour in two parts | Planned in one part while it is complete in the other |
| A guide whose "Restore" fails | The first guide names a wrong file |
| The second request | `--continue`, a new form of the data, and "Update" from the version before |

- [ ] **Step 1: Write the failing test** in `gardens.test.ts`, through the API and the command line only. It is skipped without `MAKET_SWIFT_TESTS=1`, and when `swift` or `python3` is missing:

```ts
test("the gardens example goes from a folder of documents to a second request", async () => {
  // request 1, approve, wait until complete. Then:
  assert.deepEqual(reasonsOf("read-gardens"), [/imports .* of service/]);          // the forbidden import
  assert.equal(statusIn(feature, "service"), "Complete");
  assert.equal(guide.checked.updatedFrom, "same");
  // clone the history file, request 2 with --continue, approve, wait. Then:
  assert.equal(guide2.checked.updatedFrom, "before");
  assert.equal(await head(clone), await head(project));                             // after git pull --ff-only maket main
  assert.ok(everyEntry.every((e) => e.status !== null));                            // the two coverage lists together
});
```
- [ ] **Step 2: Run** `MAKET_SWIFT_TESTS=1 node --test packages/cli/src/gardens.test.ts`. Expected: FAIL.
- [ ] **Step 3: Write the example** until the test passes.
- [ ] **Step 4: Check the time.** `pnpm test` without the variable takes at most 20 percent longer than before this milestone. Note both times in the commit message.
- [ ] **Step 5: GitHub.** The step `pnpm test` gets `MAKET_SWIFT_TESTS: ${{ matrix.os == 'macos-latest' && '1' || '' }}`. Nobody can try this before the owner pushes, so say that in the final message.
- [ ] **Step 6: Play it by hand** with the Build Dashboard, and compare every view with the mock-ups.
- [ ] **Step 7: Run** the three checks, then commit `feat: a second example with a service, a pipeline and an app`

---

### Task 14: Texts, Maket's own pages and the final review

**Files:** Modify `docs/terms.md`, `README.md`, `RUNBOOK.md`, `docs/open-points.md`, the design, `maket/description/**`. Create `docs/feedback/milestone-4a.md`.

- [ ] **Step 1: `docs/terms.md`.** "Source document" now means one or several files. Add "Design file", "Coverage check", "Shared folder", "Copy", "History file", "All tasks" and "Changes since last viewed", each with one meaning. "Update", "Back up", "Restore", "Deploy" and "Keys" are chapters of the guide.
- [ ] **Step 2: `README.md`.** What can be sent, and how a later request continues. How the owner gets the commits: the clone, `origin`, the later pull, that the remote must be private because the history holds the documents, and that commits of the owner can't be taken in before 4b. What `xcodebuild` may do outside the sandbox. `models.coverage`. What to install for each language, in which account, and what the weaker network protection for Flutter means. The commands `tasks` and `seen`. Both examples.
- [ ] **Step 3: `RUNBOOK.md`.** Part 9 becomes three parts of milestone 4, as in the overview plan, and gets a section "Try 4a" with at least these rows: the gardens example, the clone and the pull in the owner's own account, a folder of documents with the real agent and a limit of 15 dollars, and "Changes since last viewed" after a night. Part 10.3 says `--source <folder>`, and 10.7 says `--continue`.
- [ ] **Step 4: `docs/open-points.md`.** Remove what list 2 calls solved. Move the rest as list 2 says. Add the new limits, at least these: Swift modules are found only through `Package.swift`, so a project with only an Xcode project finds no import inside it. Two simulator tests at the same time use one device. An excluded command runs code of the agent without limits. The commands of a guide download their packages again. A program that finds the home folder in another way can still use the real one. `importlib`, `NSClassFromString` and reflection in Java are not seen. Maket does not ask about new packages in any language except TypeScript before 4b, and Gradle and Cargo run code of packages while they build. `./gradlew` can't download Gradle in the sandbox. Android and Flutter on a phone were not tried. The history file grows with each design file. A log of 4a can't be opened with 3b.
- [ ] **Step 5: Maket's own pages.** Divide the page `local-api` so that no page has more than 400 words, and no note is left in `check .`. New or changed features: documents, coverage, the guide, tasks, changes. Each behaviour has its id in a test, and `behaviours.test.ts` finds it.
- [ ] **Step 6: The design.** Correct it where the code is different now, and say so in the commit message.
- [ ] **Step 7: Prepare `docs/feedback/milestone-4a.md`** with the headings of the runbook, and nothing filled in.
- [ ] **Step 8: Run** the three checks, and `MAKET_SWIFT_TESTS=1 pnpm test` once. Look for private names: `git diff main... | grep -niE "/Users/|/private/|$(id -un)|@[a-z]+\.(com|org)"` shows only addresses that belong to a test or to the attribution line of a commit.
- [ ] **Step 9: Commit** `docs: how to send a folder, how to get the commits, and how to try milestone 4a`
- [ ] **Step 10: Final review** of the whole branch with superpowers:requesting-code-review. Give the reviewer the Review Focus. Repair what is wrong, each with a test that failed before. Copy open questions, limits and notes to `docs/open-points.md`.
- [ ] **Step 11: Tell the owner** what to try, what it may cost, and that nothing was pushed.
