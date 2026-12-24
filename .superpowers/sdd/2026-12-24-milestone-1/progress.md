# SDD ledger — plan: docs/superpowers/plans/2026-12-24-milestone-1.md
Scope of this session: tasks 1 to 6, then stop. No final review, no push, no worktree (owner's instruction).
Pre-flight 1 -> 2: Scanner, PartPage, ScanReport. Scanner needs PartPage.paths and ids only. No conflict.
Pre-flight 1 -> 3: description types. Header keys are the field names; SystemPage.endToEnd is `end_to_end`. No conflict.
Pre-flight 2 -> 3: ScanReport.imports {file, from, to} is what compareWithCode reads. No conflict.
Pre-flight 1,3 -> 4: planning gets Rule[] as data, so it does not import @maket/description. Its tests need the notes description; see the ruling in Task 4 if a dev dependency is needed.
Pre-flight 1 -> 5: Question, StructuralChange, SystemPage["risks"], StandIn -> NewItem. No conflict.
Pre-flight 1,4,5 -> 6: engine needs ready tasks and stand-in items, whose functions live in planning and attention, but modules depend on contracts only. Check when reading the Task 6 brief.
Task 1: Ruling: `packageManager` pinned to pnpm 9.14.2 and `@types/node` kept at version 22, matching the Node version in the constraints — the newest types describe functions that Node 22 lacks — cost if wrong: one line each.
Task 1: Ruling: counters (`seq`, `steps`, `attempt`) are whole numbers in the schemas; the plan only says number — cost if wrong: loosen a schema.
Task 1: Note for Task 10: a `session-ended` fact must carry `result: null`, not undefined. JSON drops undefined, and the strict schema then refuses the line in the log.
Task 1: complete (commits 6968ceb..1a453fe, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 85.98125)
Task 2: Ruling: dynamic imports use the lexer's decoded `specifier`, not the quoted slice that the plan describes — version 3.0.6 already gives it, and the result is the same — cost if wrong: none seen.
Task 2: Ruling: a part with a file that the lexer can't read (some JSX text does this) is listed in `notChecked`, instead of failing the scan or hiding the gap — the design says Maket states what it did not check — cost if wrong: a part shows "imports not checked" although most of its files were read.
Task 2: Ruling: imports without an extension, of a folder, or of the compiled `.js` name of a `.ts` file are also resolved, and a package is found even when the part's paths leave out its package.json — otherwise forbidden imports pass unseen — cost if wrong: some extra code.
Task 2: Known limits, not solved: `require()`, `import("x").T` inside a type alias, tsconfig path aliases and `#name` imports are not seen by the scanner.
Task 2: complete (commits 1a453fe..8e9009e, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 115.020125)
Task 3: Ruling: headers are strict, and a behaviour must write `part: null` when it is end to end — a misspelt field or a forgotten part would otherwise pass unseen — cost if wrong: pages need one more word.
Task 3: Ruling: optional header fields are rules, risks, end_to_end, contracts, behaviours, uses and commands.check; all others are required — the plan names only `paths` as required — cost if wrong: one line in a schema.
Task 3: Ruling: a Markdown page in an unexpected place under features, parts, contracts or decisions is a problem, instead of being ignored — cost if wrong: such files must move elsewhere.
Task 3: Ruling: checkDescription also reports two parts with one id, an unknown producer, a feature that names an unknown contract, an invalid schema, and a schema keyword that JSON Schema does not know — cost if wrong: schemas with custom keywords are refused.
Task 3: Ruling: `breaks` is true for a changed schema, a changed or removed example, a changed producer, and a removed part or contract; false for new examples, changed text, stability or consumers, and decisions — the plan fixes only schema and new examples — cost if wrong: a change is announced as breaking when it is not. Task 4 of the build order (milestone 4) adds a real compatibility check.
Task 3: Ruling: a contract whose producer and consumers are all inside one top-level part is not a structural change — design 4.1 says approval concerns contracts between top-level parts — cost if wrong: the owner is not asked about internal contracts.
Task 3: Ruling: a new, changed or removed decision gives `decision-changed` — there is no other kind for it — cost if wrong: small.
Task 3: Ruling: compareWithCode is literal: a part must list each part it imports from, also a module inside a listed part — cost if wrong: longer `uses` lists.
Task 3: complete (commits 8e9009e..c2b4a06, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 272.891333)
Task 4: Ruling: the planning tests hold their own small copy of the notes description as data — importing the fixture of @maket/description would break the rule that modules depend only on contracts, which Task 14 checks — cost if wrong: two copies of a small example.
Task 4: Ruling: checkTasks also reports unknown behaviours, unknown parts, a task with no path, a repeated task id, and an id that is not small letters, digits and hyphens — ids become branch and folder names, and an agent writes them — cost if wrong: a plan is sent back for a new attempt.
Task 4: Ruling: path patterns also match names that start with a dot — Node's matchesGlob does not, so a new cli/.gitignore would count as outside the part — cost if wrong: none seen.
Task 4: Ruling: an end-to-end task gets the contracts that its feature page names, and a task in an inner part gets the contracts of the outer part too — the plan's rule (producer or consumer) would give both of them nothing — cost if wrong: a longer context.
Task 4: Ruling: a decision is in the context when the text of the part, a contract or a rule contains its id — the plan names the heading but not the choice — cost if wrong: a decision nobody names is not given.
Task 4: complete (commits c2b4a06..2f015cc, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 304.295291)
Task 5: Ruling: the approval has no recommendation, so no button is marked — approving the structure is the owner's own judgement — cost if wrong: one line.
Task 5: Ruling: a stand-in item has no options, so it is shown but can't be answered in this milestone — the plan gives none, and only a later change can replace a stand-in — cost if wrong: add an option.
Task 5: Note for Task 10: check-proposal should report questions with a repeated id, without options, or with a recommendation that is not one of the options. A person could not answer them correctly.
Task 5: complete (commits 2f015cc..51f5b6b, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 297.772375)
Pre-flight 1,4,5 -> 6, result: conflict. planning.readyTasks and attention.standInItem are what the engine needs, but a module may depend on contracts only. See the first ruling of Task 6.
Task 6: Ruling: the engine has its own short versions of "which tasks are ready" and "the item for a stand-in", and imports neither planning nor attention — the design (8.1) and the constraints say that only runner, server and cli connect modules — cost if wrong: the same rule in two places, and planning.readyTasks and attention.standInItem have no user in production code. A test in the runner package (Task 10) can compare them.
Task 6: Ruling: the answers of all earlier rounds are notes of every later shape session, also after a failed check — otherwise the session forgets what the owner chose — cost if wrong: longer notes.
Task 6: Ruling: when one review rejects, the engine waits for the second review before the task is built again, and gives the findings of both — cost if wrong: some minutes.
Task 6: Ruling: a review session that crashes counts as a review that does not approve, so the task is built again — the plan's effect ids leave no place for a second try of a review — cost if wrong: one build attempt.
Task 6: Ruling: a proposal that can't be committed is tried 3 times, then the run stops — the plan says only "failed attempt of that step" — cost if wrong: small.
Task 6: Ruling: an effect-failed on close-change is treated as close-refused, and a failed notification is ignored — cost if wrong: small.
Task 6: Ruling: the owner is also notified when closing is refused — the run waits for them — cost if wrong: one extra notification.
Task 6: Ruling: the item of a refused close accepts only "try again" — any other answer would leave the run waiting for ever — cost if wrong: small.
Task 6: Ruling: a fact that does not fit its effect, and a session result that does not match its schema, never crash the engine. The first is ignored, the second is a failed attempt — cost if wrong: small.
Task 6: Ruling: when a new change starts, proven behaviours, stand-ins, their items and the structure history stay; tasks, questions and token counts start again. A behaviour that the new change alters is no longer proven — cost if wrong: a status shows wrong in the second change.
Task 6: Ruling: a review session gets the risk areas as a note — cost if wrong: one line.
Task 6: OPEN for the owner: after a task is set aside, nothing in this milestone can continue or end the change. The set-aside item has no options, and a new change is refused because one is active. The plan leaves closing without unfinished tasks to milestone 4.
Task 6: Note for Tasks 7 and 10: a fact and the decisions that follow from it must reach the log together. If a power cut stores the fact without them, nothing is pending and the run stands still. On start, the runner can apply the last incoming event again with decide and add what is missing.
Task 6: complete (commits 51f5b6b..eec7a33, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 404.937792)
Session 2 scope: tasks 7 to 11, then stop. No final review, no push, no worktree (owner's instruction).
Pre-flight 7,9,10: conflict. The runner needs the folder of a prepared task after a restart, and the Workspace port has no way to ask for it. See the first ruling of Task 7.
Task 7: Ruling: the Workspace port gets `taskDir(task)` — an interrupted build session and a repeated verify-task need the folder without preparing the task again — cost if wrong: one method.
Task 7: Ruling: the branch of the change moves only after the check of a merge has passed; until then the merge is only in the worktree — with the plan's order, a crash during the check would leave an unchecked commit that the restart takes for merged — cost if wrong: none seen.
Task 7: Ruling: a task becomes exactly one commit, and a merge copies it onto the change (cherry-pick), so the history is one line — cost if wrong: no merge commits in the history.
Task 7: Ruling: worktrees hold a commit and no branch, and the marks for a task are refs under refs/maket — git can't have both maket/<change> and maket/<change>/<task>, and the owner's branch list stays short — cost if wrong: small.
Task 7: Ruling: a commit that a hook refuses throws an error with the hook's output from commitTask and commitDescription; the runner turns it into effect-failed, which is a note for the next attempt — these two methods have no way to return problems — cost if wrong: small.
Task 7: Ruling: closing refuses changed tracked files, also when the change does not touch them. Untracked files block only when the change holds a file with the same name — nothing of the owner is lost, and a stray new file does not stop the run — cost if wrong: one option of git status.
Task 7: Ruling: when another branch is in the owner's working copy, main moves without touching that copy — cost if wrong: small.
Task 7: Ruling: when main has commits that the change lacks, closing is refused with the git commands that solve it — the plan says fast-forward only — cost if wrong: the owner runs three commands.
Task 7: Ruling: after closing, the worktrees are removed and the branch maket/<change> stays, because a repeated close needs it — cost if wrong: old branches.
Task 7: Ruling: a global core.hooksPath that is relative counts as none, because it would name a folder of the project — cost if wrong: such hooks don't run.
Task 7: OPEN for the owner: only the global core.hooksPath counts as "hooks of the account", as the plan says. Hooks that git copies into each new repository from init.templateDir are in .git/hooks, so they do NOT run for Maket's commits. On a machine that installs a secret scan in this way, the scan must also be set through core.hooksPath.
Task 7: Note for Task 13: the CLI must give `change` (from the log) to createGitWorkspace when it starts with a change that is in progress.
Task 7: complete (commits eec7a33..22f5e01, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 27913.862333)
Task 8: Ruling: `resume` of the fake harness plays the step of that session again — the plan does not say; a script has no second answer — cost if wrong: small.
Task 8: Ruling: a step that writes a path outside the folder writes nothing at all and ends as failed — cost if wrong: small.
Task 8: Ruling: the conformance package depends on ajv, to compare a result with `resultSchema` as any harness gets it — ajv is in the Tech Stack — cost if wrong: small.
Task 8: complete (commits 22f5e01..ee63452, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 27772.723042)
Task 9: Ruling: the tests of an end-to-end task (part null) need not fail before the task — the parts that they test are merged already, so the plan's rule 3 could never be satisfied, also not by e2e-notes in the example — cost if wrong: an end-to-end test that proves nothing is accepted. A review or a broken copy of a part could check this later.
Task 9: Ruling: when a behaviour had tests before the task, at least one of its tests must fail on the base, instead of all — the plan's rule names new behaviours only, and a changed behaviour can keep a test that still holds — cost if wrong: small.
Task 9: Ruling: `finished` in a TestRun means: ended before the time limit, wrote a report, and an exit code other than 0 is explained by a failed test — the port has no exit code, and a crash after good tests would otherwise count as success — cost if wrong: small.
Task 9: Ruling: when the test command does not finish, that is the only problem from the tests; "no passing test" and "removed test" are left out — they would repeat the same cause — cost if wrong: small.
Task 9: Ruling: processes that a command leaves behind are stopped also when it ends by itself — otherwise a forgotten server holds its port for the next check — cost if wrong: small.
Task 9: Known limits, not solved: a process that leaves the process group on purpose is not stopped. A check that runs when the engine is killed keeps running until it ends.
Task 9: complete (commits ee63452..4d152b1, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 27488.444084)
Task 10: Ruling: a shape result holds only new or changed pages. Pages that it does not name stay, and an empty text removes a page — with "all pages", an agent that forgets one would delete it, and results would grow with the system — cost if wrong: the prompt and one function.
Task 10: Ruling: a review works in the folder of the task, not in that of the change as the plan says — the code under review is not in the change yet — cost if wrong: one line.
Task 10: Ruling: on start the runner decides again about the last incoming event and adds the decisions that a crash cut off (note of Task 6). When the stored decisions differ from what this version decides, the log is left as it is — cost if wrong: a run stands still after an update of Maket in exactly that moment.
Task 10: Ruling: when the log can't be written, the runner stops, refuses commands and idle() throws; nothing happens that is not in the log — cost if wrong: Maket must be started again after the disk has space.
Task 10: Ruling: after stop() no fact is recorded, so the work that was running is done again on the next start — a session stopped by Maket would otherwise count as a failed attempt — cost if wrong: repeated work.
Task 10: Ruling: Runner.description() gives the proposal while it waits for approval, so the owner can see the structure that they approve; then that of the change, and after closing that of main — the plan names only the change and main — cost if wrong: one line.
Task 10: Ruling: a behaviour that moved to another part also counts as changed — its code must be built there — cost if wrong: one line.
Task 10: Ruling: `usage` events of a session are added up — the port does not say whether they are totals — cost if wrong: wrong token counts for an adapter that reports totals. Milestone 2 must know this.
Task 10: Ruling: default limits are 45 minutes for a session and 10 minutes for a command — the plan gives none — cost if wrong: two numbers.
Task 10: Ruling: a stand-in that names an unknown behaviour is a problem of the task — it would otherwise be shown nowhere — cost if wrong: small.
Task 10: Ruling: after a merge, a test command that several parts share runs once — cost if wrong: small.
Task 10: Ruling: the checks adapter adds the reason of each failed test from the report to the output — a run with the real adapters showed that node writes it only there, and the next attempt was told nothing — cost if wrong: small.
Task 10: Ruling: planning exports `matches`, which the runner uses to find the test files among the changed files — cost if wrong: none.
Task 10: Checked by hand, not in the repository: a complete run with the real git, store, checks and scanner adapters and the fake harness ends closed, with a clean working copy.
Task 10: Known limits, not solved: after a merge every part's test command runs, so a part that has no files yet must have a command that succeeds without tests. The checks of two tasks, or of a task and a merge, can run at the same time and must not use the same fixed port. `notChecked` of the scanner is not shown anywhere yet.
Task 10: Note for Tasks 12 and 13: the id of a change must be new and hold only letters, digits, "-" and "_", because it becomes a branch and a folder.
Task 10: complete (commits 4d152b1..f55d450, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 27965.992041)
Task 11: Ruling: the overview shows top-level parts only. Behaviours and contracts of the parts inside count for the part above them, and a contract inside one top-level part gives no link — design 4.1 says that the first page shows the top level — cost if wrong: one filter.
Task 11: Ruling: a contract without a producer or without consumers links to "an outside system" — the type needs two names, and leaving the contract out would hide it — cost if wrong: one text.
Task 11: Ruling: in a trace each new attempt starts at the left; inside an attempt, depth follows the cause — by cause alone, a third attempt would be about 20 levels deep — cost if wrong: one line.
Task 11: Ruling: tokensPerMergedTask counts all sessions, also shaping and planning — waste there should be visible too — cost if wrong: one line.
Task 11: Ruling: the wait for the owner ends when work starts again; a wait that is not over counts until the last event, because the module has no clock — cost if wrong: small.
Task 11: Known limit: a feature page with only end-to-end behaviours is in no part, so the overview does not show it.
Task 11: Checked by hand: overview, trace and health on the log of the run with the real adapters.
Session 2 ends here: tasks 7 to 11 are done. Next: tasks 12 to 14, then the final review.
Task 11: complete (commits f55d450..b9f8bc2, tests: sh -c 'pnpm types && pnpm test' → # duration_ms 27218.299834)
