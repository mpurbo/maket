# Milestone 3b: the Conversation, Source Documents and the Guide - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, one session of the table below at a time. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner can ask about a proposal, give Maket a source document of which nothing is lost, see what each agent does now, and follow a guide whose commands Maket has run on a clean copy.

**Architecture:** Two new roles: `answer` answers a question of the owner, and `guide` writes the guide when all tasks are merged. Code numbers the source document and refuses a coverage list with a gap. The guide is data: the agent returns steps, code runs them on a clean copy and writes the file. The conversation is calculated from the log. What agents do now stays in memory and never enters the log.

**Tech Stack:** As before: TypeScript run directly by Node 22, pnpm workspaces, `node:test`, zod 4, yaml 2, ajv 8, and plain JavaScript in the browser. No new package and no new part.

**Spec:** `docs/superpowers/specs/2026-12-24-maket-design.md`, called "the design" below, sections 4.1, 4.3, 5, 7, 8.3 and 10. The approved mock-ups are `docs/superpowers/specs/2026-12-31-milestone-3b-mockup.html`, called "the mock-ups". Open them in a browser before each task that changes the browser. **Their texts are exact:** use them word for word. The views are `#ask`, `#conversation`, `#coverage`, `#guide`, `#guide-product`, `#guide-failed`, `#agents` and `#own`.

## The three sessions

| Session | Tasks | At the end |
|---|---|---|
| 1 | 1 to 4 | You can ask about a proposal, read the conversation, and send a document, which is numbered and saved |
| 2 | 5 to 7 | The coverage list, the two extra answers, and what each agent does now |
| 3 | 8 to 12 | The guide, the example, Maket's own pages, texts. Then the final review of the branch |

## For the owner

| Question of the runbook (part 6, step 2) | Answer |
|---|---|
| What can I do at the end? | Ask about a proposal without changing it. Read the whole conversation. Give Maket a document, and see what became of each entry. See what each agent does now. Follow a guide that Maket has tried (test S6) |
| Which requirement moved to a later milestone? | None. Only test S5 stays open, because it needs another person |
| How much may a real run spend? | 3 dollars in task 1, and nothing in the other tasks. In your own runs, each question and each guide costs something too. Task 1 measures how much. Your test with a source document gets a limit of 10 dollars |
| Does a part or a contract change? | No new part. The contract `local-api` gets new addresses and more content. The port `Harness` gets the roles `answer` and `guide`, `Workspace` gets a clean copy, and `Checks` can run the steps of a guide |

### What changed from the tasks that you reviewed

The number in brackets is the one in `docs/superpowers/plans/2026-12-29-milestone-3.md`.

| Change | Why |
|---|---|
| Three sessions instead of two. The live view (10) now comes before the guide, as task 7. So the guide pages are task 8, the writing 9 and the check 10 | A long session forgets details, and the guide tasks belong together |
| A guide step can say that its command keeps running (7, 9) | The service of the example never ends, so the check would wait for it until the time limit |
| After three failed guides you choose "Try again" or "Complete without a checked guide" (9) | Without the second choice, work that is built and paid for can't be completed |
| The agent returns the steps as data, and code writes `guide.md` (7, 8) | An agent can't make a mistake in the form of the file. The file can also be read without the Build Dashboard, for example in the copy in the shared folder |
| The live view is larger (10) | The document said that only the runner drops the activity. The adapter of the real agent does not report it at all |
| Each decision says where it comes from, and run health lists the extra answers (6) | This is the open half of remark 6. Nothing showed the answers before |
| A new attempt of a proposal or a plan gets the reasons of all earlier attempts (5) | The coverage check is a new way to fail. The open point said that only the last reasons were passed on |
| The limit for your test is 10 dollars, not 5 | The last small request cost 5.86 dollars |

### Decisions of this plan, open to correction

1. **You can decide while an agent still answers your question.** The answer then appears in the conversation and changes nothing. An answer that has not begun is dropped.
2. **The agent of the next proposal also gets your questions and the answers,** but the text says that they are no requests for a change.
3. **A question counts against the spending limit,** and an agent may use at most half of what is left.
4. **A proposal for a source document always waits for your approval,** also when the structure does not change.
5. **A heading is not an entry,** except when no text follows below it. The head row of a table is not an entry either. A block of code is one entry.
6. **A document must be text, with at most 200 entries and 200,000 characters.** Longer ones are refused with a message that says so. No PDF or Word files.
7. **When an agent does not say where a decision comes from, Maket says that the agent decided it.** So a decision is never shown as yours by mistake.
8. **The guide is written in the step "Complete".** There is no new step in the line, and no guide when nothing was built.
9. **There is one guide file,** `maket/description/guide/guide.md`. A later request updates it. The check runs every command again. What you wrote by hand below the header is replaced.
10. **The commands of the guide run like the tests of the project:** with the rights of the account where Maket runs, and one after the other with all other checks.
11. **The live view is kept in memory only.** After a restart it begins again. It shows the last 10 reports of each agent.
12. **The pages of the conversation and the coverage show the open request, or the last one.** For older requests, the document and the list are in `maket/sources/<request>/`.
13. **"You should have told me" can be taken back** as long as the decision is shown. It is not shown any more when the next request begins, but run health still lists the answer.

## List 1: requirements of the design that are not built yet

| Requirement | Milestone |
|---|---|
| Conversation about a proposal, source document, coverage list, guide with its view and its check, the two extra answers, test S6 | 3b, tasks 2 to 6 and 8 to 11 |
| Structure: structural changes during a run, restart of tasks with an old text, "Changed since you last looked", merge groups, `deployed` contracts, replay of examples, comparing with earlier answers, import check for other languages | 4 |
| Quality: splitting a task, about 400 changed lines, sampled reviews, proofs for setup, restructuring and visual tasks, weakened tests, human checks and their queue, approval of spending, release check, completing without failed tasks | 4 |
| Tests S1, S4 and S8 | After 4, part 10 |
| Intake, the way in for a bug, defects traced to their task, test S2 | 5 |
| Adopt, "observed" and "guessed", routes, events and tables, test S3 | 6 |
| Other harnesses, a second reviewer, Telegram, desktop app, maintain mode | After 6 |
| Test S5 | Later, when another engineer is available, at the latest in part 10 |

A step of a guide that needs a person is only marked here. The queue of such steps comes with the human checks in milestone 4.

## List 2: feedback, answers and open points

**Feedback on milestone 3a.** I checked each remark in the code.

| Remark | Place |
|---|---|
| 1 to 5, 7 to 11 | Solved in the code before the merge |
| 6, which decisions the agent made itself | Half solved. The rest is task 6 |
| 12, no way out of a failed task | 4 |
| 13, the limit in the runbook | Solved |
| Refused because two pages had the same sentence | Solved in `1d81931` |
| The last writing was refused, and you did not see it | Task 3: the conversation says it |
| Test S5 | Later, see list 1 |
| Diagrams of steps are not judged | At the first real run that has one. Your document in part 8b can lead to one |

**Feedback on earlier milestones:** the live view is task 7. The pause button stays dropped, because Ctrl+C pauses. The account tests are solved.

**Your answers:** 1 is for milestone 4. 2, 3, 4, 5 and 7 are done. 6 (an agent can move every branch) is for 4, together with merge groups.

**Open points, solved here**

| Point | Task |
|---|---|
| The product is started in your own account: the guide begins with a warning | 8 |
| Which decisions came from your answers and which from the agent | 6 |
| The Build Dashboard does not show what an agent does now | 7 |
| A rewrite that failed is not visible | 3 |
| A new attempt of a plan or a proposal gets only the last reasons | 5 |
| Text under "Request changes" stays in the tab after an approval | 2, in the same code |
| "Tokens for each merged task" counts all agents | 9. The text in run health also names questions and guides |

**Open points, later**

| Point | When |
|---|---|
| "No record", requests that stopped, failed tasks without a way out, refusing what an agent asks for, imports that the scanner misses, the rough rule for "breaks", replaced temporary solutions, all points on tests that failed first, a reviewer who does not know the other tasks, each attempt starts without the work before, the growing log | 4 |
| Packages: shared folder, other package managers, lock files, `.npmrc` | 4, with the languages of the first product |
| A task does not get the steps of its feature or contract | 4, with the restart of tasks that have an old text |
| Titles of contracts and parts that change are not marked on other pages | 4, with "Changed since you last looked" |
| The first real plan limit, and usage credits | Part 10 |
| Reader check: questions for contracts and parts, a stronger model, all changed pages together, rules in the header, decisions without a question, how often it finds something | Part 10, with the experience of the first product |
| The order of features, a page with all words, one column beside a flow, long texts in a sequence, a repeated sentence with other code in it, a repeated sentence on old pages | Part 10, when real pages show the need |
| The findings of reviews with real data | Your real run in part 8b |
| One gate for all roles, notifications without an open tab, `usage` of a new adapter, the sandbox of macOS | After 6, with other harnesses |
| All notes for milestone 4: 400 lines, contracts, one commit for each task, a behaviour in two parts, tests that do not compile, Swift, the iOS simulator, Python, Rust and Kotlin | 4 |

**Open points, dropped**

| Point | Why |
|---|---|
| The other points on run data, processes that leave their group, one notification too many, a step missing in the traces | Rare, and nothing is lost |
| Old versions can't open new logs, request branches stay, you run git when main moved on, the token in the address, two rules that a test compares, GitHub shows no diagram, a wrong `words.yaml` stops a request, words with an ordinary meaning, "No record" on Maket's own features | Wanted or normal |
| Cost of stopped agents, missing things that an agent does not report, other sign-ins, battery level, "To repeat it", `export-ignore`, six tabs, `models.reader`, a reader that waits, every page "does not exist" while the description can't be read | Small, and documented |
| Drawing has no automatic test | It needs a new package. Each task looks at its views by hand |

A check that runs when the engine is killed keeps running. For a test this is dropped as before. For a guide it is **solved in task 10,** because a service would never end and would keep its port.

**Where documents and code differ today:** the open points say that the runner drops the activity, but the adapter for Claude Code never sends it. The design has `guide/`, but the code only says "Maket does not know this file".

## Global Constraints

- TypeScript on Node 22.18 or later, only syntax that Node can strip. Relative imports end in `.ts`.
- Pure modules (`description`, `planning`, `attention`, `engine`, `views`) import no `node:*` module except `node:path/posix`, and read no clock, file, environment variable or random number.
- Modules depend on `@maket/contracts` and never on each other. Only `runner`, `server` and `cli` connect modules. When a package gets a new import, its `package.json` and its page in `maket/description` change in the same task.
- No new package, neither at run time nor for tests.
- **No automatic test starts a real agent.** Only task 1 starts one, by hand, for at most 3 dollars.
- **Only `adapters/harness-claude-code`, `packages/cli/src/serve.ts` and `packages/cli/src/project.ts` may name Claude Code or Anthropic,** in code, texts and tests. `README.md`, `RUNBOOK.md` and `docs` may name it.
- Never use `--dangerously-skip-permissions`, `--permission-mode bypassPermissions` or `--bare`.
- The browser writes text only with `textContent`, never HTML. No `style` attribute: use `element.style`. Files in `packages/web/public` have flat names with letters, digits, `_` and `-`.
- Every new field in a page header, a result and an event is optional (`exactOptional` in the schema). Descriptions and logs of milestones 1, 1b, 2 and 3a stay valid. Names in the code and in the log do not change.
- Text for people uses the terms of `docs/terms.md`, plain words and full sentences, no idioms and no em dashes. "Page" means only a page of the description, so the text says "conversation" and "coverage", and not "coverage page".
- **This repository is public.** No name of a person, a private product, an organisation or an account, no email address and no path of a home folder, in a file or a commit message. This counts for recorded output too.
- Work in this directory on the branch `milestone-3b`, without a worktree. Commit after every task with the git identity that is already set. Do not push or merge. Maket never pushes.
- After every task these three are green, called "the three checks" below: `pnpm test`, `pnpm types`, `node packages/cli/src/main.ts check .`
- When a schema of the local API changes, write `maket/description/contracts/local-api/schema.json`, its examples and the table in `contract.md` again in the same task.
- **A new role** needs an entry in each of these places: `RoleSchema`, `resultSchemas`, `schemas` in `packages/runner/src/session.ts`, `Ports.harness` in `serve.ts` and `memory.ts`, `results` in `memory.ts`, `nameOf` in `state.ts`, `sessionEnded` in `decide.ts`, `share` in `hold.ts`, `tokensByRole` in `health.ts` with its row in `words.js` and in `text.ts`, `ROLES` in `harness-fake`, `FIELDS` in `replay.ts`, `models` in `settings.ts` and in `README.md`.

## Review Focus

1. **The owner decides while an agent answers,** or Maket is stopped then. The decision counts at once, the answer appears later or not at all, and no question looks open for ever. (Task 2)
2. **A requirement stands in a form that is easy to miss:** a heading without text, a nested list, a table without outer lines, Windows line ends. It is an entry, and no line of the document is lost. (Task 4)
3. **Maket is killed while the check of a guide runs a service.** The service ends too, so that the next check finds its port free. (Task 10)
4. **A command prints the expected text and then fails,** or a command that should keep running ends at once. The check fails, and shows the output. (Task 10)
5. **A project already has files in `guide/`,** written by hand for an older version. A request is not stopped, and `check` still ends with exit code 0. (Task 8)

## Facts

| Fact | Known from |
|---|---|
| The items `message.content[]` of an `assistant` line with the type `tool_use` have `name` and `input`. `Read`, `Write` and `Edit` have `file_path` | Recorded lines in `adapters/harness-claude-code/src/recorded`. **Not recorded:** `Bash`, `Grep` and `Glob`. Task 1 |
| The first recorded line does not hold the working folder, so the adapter takes it from the request | Recorded lines |
| `commitDescription` returns the head when nothing changed, so it can be repeated after a crash | `adapters/workspace-git/src/index.ts` |
| Only `maket/build/` is ignored by git, so `maket/sources/` is committed | `adapters/workspace-git/src/project.ts` |
| The example prints `The notes service listens on http://127.0.0.1:4318` and keeps running. `add "Buy milk"` prints `1`, and `list` prints `1 Buy milk`. `NOTES_PORT` and `NOTES_URL` change the address | `examples/notes/files` |
| A real agent fills a coverage list without a gap, writes a guide that runs, and answers from a proposal | **Not known.** Task 1 |

**When a result of task 1 contradicts this plan, stop and tell the owner before task 2.**

## Files

```text
packages/contracts/src/       sessions.ts events.ts ports.ts description.ts views.ts    changed
packages/description/src/     source.ts    new: a document -> numbered entries, and the check of the coverage
                              guide.ts     new: the guide as data, its check and its text
                              summary.ts   new: which pages a proposal changes, in a few words
                              parse.ts form.ts check.ts index.ts                         changed
packages/engine/src/          state.ts decide.ts hold.ts snapshot.ts run.ts              changed
packages/attention/src/       index.ts                                                   changed
packages/runner/src/          answer.ts    new: the prompt of a question
                              guide.ts     new: the prompt of the guide, and its check
                              live.ts      new: what runs now, in memory
                              effects.ts session.ts runner.ts prompts.ts templates.ts turns.ts memory.ts   changed
packages/views/src/           conversation.ts coverage.ts origins.ts agents.ts guide.ts  new
                              dashboard.ts decision.ts request.ts health.ts time.ts      changed
packages/server/src/server.ts                                                            changed
packages/web/public/          talk.js      new: question, conversation and coverage
                              agents.js    new    guide.js   new
                              app.js decision.js pages.js route.js words.js style.css index.html   changed
packages/cli/src/             main.ts text.ts serve.ts settings.ts                       changed
packages/conformance/src/     workspace.ts harness.ts                                    changed
adapters/checks-local/src/    guide.ts keeper.ts new, index.ts changed
adapters/workspace-git/src/index.ts, adapters/harness-fake/src/index.ts                  changed
adapters/harness-claude-code/ src/stream.ts src/index.ts src/replay.ts changed, experiments/guide.ts new
examples/notes/               script.ts changed, requirements.md new
docs/experiments/guide.md     new: the results of task 1
```

---

# Session 1

### Task 1: Experiment: a document, a question and a guide with the real agent

**Files:** Create `adapters/harness-claude-code/experiments/guide.ts`, `docs/experiments/guide.md`, `adapters/harness-claude-code/src/recorded/activity.jsonl`. Modify `docs/experiments/claude-code.md`.

**Interfaces:**
- Consumes: `argumentsFor`, `environmentFor`, and the counting of the money from `experiments/reader.ts`.
- Produces: `docs/experiments/guide.md` with the final text of the three prompts, one line for each run, and the cost of each kind. Tasks 2, 5 and 9 take their prompts from there. `activity.jsonl` holds one line for each of the tools Read, Bash, Grep and Glob. Task 7 tests with them.

**The first version of the prompts.** Each begins with the pages or files that it names.

- **Coverage,** a section of `shapePrompt`: "The request has a source document. Each entry below has a number. In `coverage`, list every number exactly once. `included`: the proposal does what the entry asks. Name the behaviours or rules under `where`. `later`: it is a requirement, but not part of this proposal. `dropped`: it is a requirement that nobody should build, for example because another entry replaces it. `not-a-requirement`: it only explains or describes. The last three need a reason in one sentence under `why`, written for the person who wrote the document. When you are not sure whether an entry is a requirement, it is one."
- **Question:** "A person must decide about the proposal below, and asks you a question. Answer only from the request, the proposal and the files of the project. If they do not say it, say so. Do not change the proposal, and do not promise a change. When the person should request a change, say that they can press "Request changes". Use at most 150 words, common words and no idioms."
- **Guide:** "All tasks of this product are built and tested. Write the guide for a person who has never seen it, and who has a clean copy of the project. Read the code, and do not guess. `start`: everything from the clean copy to the running product, also the installation of packages. `test`: how the person sees that it works, with a real example. `stop`: how to end it. Each command runs in the folder of the project, in a new shell, on one line, and must work without an answer from the keyboard. `expect` is a short text that the command prints each time, without a time, a path or a random number. Set `stays` for a command that keeps running. Set `person` only when a person must do the step, such as pressing Ctrl+C or typing a password. A program runs every other step after you, in this order." It then lists the temporary solutions in use, the guide that exists, and why earlier attempts failed.

- [ ] **Step 1: Write `guide.ts`.** `node guide.ts <document|question|guide>` runs one session and prints the result and the cost. At most 0.60 dollars for each start, and no start above 2.40 dollars together, so that the last one can't pass 3 dollars. The sum is in `spent-guide.json`, in the same temporary folder as before.
- [ ] **Step 2: Run `document` twice.** The document has 13 numbered entries: 10 requirements for a small tool that lends out books (2 of them say "later", 1 contradicts another one and is replaced by it) and 3 sentences of background. The prompt is `shapePrompt` for an empty project, with the section on the coverage of task 5. Good enough, for each run: no entry is missing or listed twice, each behaviour named under `where` exists, and no requirement is marked as "not a requirement".
- [ ] **Step 3: Run `question` once,** with the proposal of step 2 and the question "Why does the service keep the data, and not the command line tool?". Good enough: the answer names pages of the proposal, invents nothing, and has at most 150 words.
- [ ] **Step 4: Run `guide` twice,** in a clean copy of `examples/notes/files` with its description, with the prompt and the result schema of task 9. Run the commands by hand as task 10 describes. Good enough: each run passes at the first or second attempt. For a second attempt, add the reason to the prompt.
- [ ] **Step 5: Record the activity** of one run of step 4. Keep only lines with `tool_use`, one for each tool. Replace the folder by `/tmp/project`.
- [ ] **Step 6: Judge.** You may change each prompt at most twice. Write down each version. If one of the three is not good enough, or the money is used, stop and tell the owner.
- [ ] **Step 7: Write the results.** Check that `grep -rniE "/Users/|/private/|/var/folders|$(id -un)" docs/experiments adapters/harness-claude-code/src/recorded` prints nothing.
- [ ] **Step 8: Commit** `docs: a real agent covers a document, answers a question and writes a guide that runs`, or what is true instead.

---

### Task 2: Ask a question about a proposal

**Files:** Create `packages/runner/src/answer.ts`, `packages/web/public/talk.js`, `packages/runner/src/logs/milestone-3a-{waiting,building,complete}.jsonl`. Modify all places for the new role `answer`, `packages/contracts/src/{events,views}.ts`, `packages/engine/src/{state,decide,hold,snapshot}.ts`, `packages/runner/src/{effects,prompts,memory}.ts`, `packages/views/src/{decision,request}.ts`, `packages/server/src/server.ts`, `packages/cli/src/{main,text}.ts`, `packages/web/public/{app,decision,route}.js`, `examples/notes/script.ts`, `maket/description/contracts/local-api/*`. Test: the test files beside them, and `packages/runner/src/milestone-1.test.ts`.

**Interfaces:**
- Produces, in `@maket/contracts`:

```ts
export const AnswerResultSchema = z.strictObject({ answer: z.string().trim().min(1) });
export const QuestionBodySchema = z.strictObject({ request: z.string(), proposal: z.int(), text: z.string() });
// Command:  QuestionBodySchema.extend({ kind: z.literal("question-asked"), by: z.string() })
/** What the owner asked about a proposal. `failed` means that no agent could answer. */
export type OwnerQuestion = { number: number; proposal: number; text: string; state: "open" | "answered" | "failed"; answer: string | null };
// Snapshot gets: ownerQuestions: OwnerQuestion[]
// Dashboard.decision gets: asked: { number: number; text: string; state: OwnerQuestion["state"]; answer: TextBlock[] | null }[]
```
- Produces, in `packages/runner/src/answer.ts`: `answerPrompt(i: { request: string; files: Files; proposal: ShapeResult; earlier: OwnerQuestion[]; question: string }): string`.
- Produces: `POST /api/questions` with a `QuestionBody`: 200, 400, or 409 with the reason. The command `ask <project> --request <id> --proposal <n> <text>`. `milestone3aLog(name: "waiting" | "building" | "complete"): Event[]` in `memory.ts`.

**Rules:**

- The id of the session is `answer:<request>:<number>:<attempt>`. It holds the request, because an answer can arrive after the next request has begun. It reads files in the project, and writes nothing.
- A question is refused with one of these reasons: `No proposal waits for a decision.`, `This question is for another request.`, `Proposal <n> does not wait for a decision. Proposal <m> does.`, `Write what you want to know.`, `An agent still answers your last question.`
- A session without a result is started again, up to 3 attempts. Then the state is `failed`, and the text is `No agent could answer this. You can ask again.` The proposal still waits.
- An interrupted session waits and continues as every other one. When the owner decides, a held session of the role `answer` is dropped, and its question is `failed`. One that runs goes on.
- `shape` adds to its notes, for each answered question of the request: `The owner asked about proposal <n>: <text>\nAnswer: <answer>\nThis was only a question, and no request for a change.`
- The time stands still while an agent answers, because the request still waits for the owner. The text under "now" is `Action is required. An agent answers your question, and proposal <n> stays the same.`
- In the browser, the third button opens a field of its own, with its own draft key `question: maket:<request>:question`. Only one of the two fields is open. An approval deletes the drafts of both.

- [ ] **Step 1: Record three logs of the example with the code as it is,** as in task 2 of the plan of 3a: before the decision, killed while two tasks are built, complete. Replace local paths, and check them with the `grep` of task 1. Add the tests that each log opens and that the first two can be completed.
- [ ] **Step 2: Write the failing tests**

```ts
// decide.test.ts
test("a question starts one agent, and the proposal still waits", () => {
  const after = asked("Why two parts?");
  assert.deepEqual(after.effects.map((e) => e.id), ["answer:c1:1:1"]);
  assert.equal(snapshot(after.state).change!.phase, "waiting-for-owner");
  assert.equal(snapshot(after.state).proposal!.number, 1);
});
test("the owner decides while an agent answers: the request goes on, and the late answer is kept", …);    // phase "planning", then state "answered"
test("a held answer is dropped when the owner decides", …);              // ownerQuestions[0].state === "failed", held is empty
test("an answer that arrives during the next request changes nothing there", …);     // ownerQuestions of the new request is []
test("after 3 sessions without a result the question has failed, and the proposal waits", …);
test("each reason for which a question is refused", …);                  // a table with the 5 reasons above
test("the next proposal is written with the questions and answers in view", …);
// hold.test.ts: "a question gets half of what is left": limit 10, used 2 -> budgetUsd 4
// time.test.ts: "the time stands still while an agent answers"
// decision.test.ts: "asked" holds the questions of this proposal only, the oldest first
// server.test.ts: POST /api/questions gives 200, 400 for a missing field, and 409 for a second question
// route.test.js: "an approval deletes both drafts", "a half-typed question is kept when the answer to another one arrives"
// text.test.ts: status prints the questions, the answers and a complete command `ask`
```
- [ ] **Step 3: Run** `node --test "packages/engine/src/*.test.ts" "packages/views/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 4: Implement.** The example gets one step for the role `answer`, with the answer of the mock-ups.
- [ ] **Step 5: Run** the three checks. Expected: PASS.
- [ ] **Step 6: Look at it.** Start the example, and compare with `#ask`: before, during and after an answer, 1280 and 420 wide, light and dark. For "during", use `delayMs` in a copy of the script.
- [ ] **Step 7: Commit** `feat: ask a question about a proposal, and the proposal stays the same`

---

### Task 3: The conversation

**Files:** Create `packages/description/src/summary.ts`, `packages/views/src/conversation.ts`. Modify `packages/contracts/src/{events,views}.ts`, `packages/runner/src/effects.ts`, `packages/server/src/server.ts`, `packages/cli/src/text.ts`, `packages/web/public/{talk,route,app,style}`, `maket/description/contracts/local-api/*`. Test: `packages/description/src/summary.test.ts`, `packages/views/src/conversation.test.ts`, `packages/server/src/server.test.ts`, `packages/web/test/route.test.js`.

**Interfaces:**
- Produces, in `@maket/contracts`:

```ts
export type PageChange = { kind: "Overview" | "Feature" | "Contract" | "Part" | "Decision"; title: string; mark: "New" | "Changed" | "Removed" };
// The fact proposal-checked gets: pages?: PageChange[]
export type ConversationView = {
  kind: "Conversation"; project: string; request: { id: string; title: string }; canDecide: boolean;
  entries: { at: string; who: "You" | "Agent" | "Maket"; title: string; text: TextBlock[]; items: string[]; notes: string[]; more: { label: string; text: string } | null }[];
};
```
- Produces: `pageChanges(before: Description | null, after: Description): PageChange[]` in `@maket/description`. `conversation(events: Event[], s: Snapshot, project: string): ConversationView | null` in `@maket/views`, null before the first request. `GET /api/conversation`, 404 without a request. The address `#/conversation`.

**Rules:**

- The entries are those of the last accepted request, the oldest first. The titles are `Request`, `Proposal <n>`, `Question about proposal <n>`, `Answer`, `Changes requested`, `Answers`, `Approved`, `Complete` and `Stopped`. Refused commands are left out.
- There is one entry `Proposal <n>` for each round: the last valid version, with the time at which it was shown to the owner or accepted. `items` has one line for each kind and mark, such as `2 new parts: Notes service, Command line tool`, and one `The agent asks: <text>` for each question. A log without `pages` gives no such lines.
- `notes` of a proposal: `An agent read the pages, and Maket asked for a clearer text.` when it was rewritten. `Maket asked for a clearer text of “<titles>”, but the new text had problems, so you see the text from before.` when all attempts of the rewrite failed.
- A text of the owner is shown as it was typed, in one paragraph for each line, and not read as Markdown. An answer of an agent is read with `readText`.

- [ ] **Step 1: Write the failing tests**

```ts
// conversation.test.ts
test("the whole conversation, in order", () => {
  assert.deepEqual(conversation(talk, state, "Notes")!.entries.map((e) => [e.who, e.title]), [
    ["You", "Request"], ["Agent", "Proposal 1"], ["You", "Question about proposal 1"], ["Agent", "Answer"], ["You", "Changes requested"],
    ["Agent", "Proposal 2"], ["You", "Approved"], ["Maket", "Complete"],
  ]);
});
test("a rewrite that failed is told, and the version before it is shown", …);
test("a question without an answer has the text of its state", …);         // open and failed, with the texts of the mock-ups and of task 2
test("the conversation begins with the last request that was accepted", …);
test("text of the owner that looks like a link or HTML stays as it is", …);   // "[x](javascript:alert(1)) <b>" is one plain Inline with to null
test("the recorded logs of all earlier milestones give a conversation", …);
// summary.test.ts: a new part, a changed behaviour, a removed contract, a decision, only the order of rules, and no change at all
```
- [ ] **Step 2: Run** `node --test "packages/views/src/conversation.test.ts" "packages/description/src/summary.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** `text.ts` prints the address of the conversation. The links in the request card stand as in the mock-ups. "Show the coverage of your source document" follows in task 5.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Look at it.** Compare with `#conversation`, at both widths, light and dark, and with a request of 60 lines.
- [ ] **Step 6: Commit** `feat: the conversation about a request on one page`

---

### Task 4: A request with a source document

**Files:** Create `packages/description/src/source.ts`, `examples/notes/requirements.md`. Modify `packages/contracts/src/{events,ports}.ts`, `packages/engine/src/{state,snapshot}.ts`, `packages/runner/src/{runner,effects}.ts`, `adapters/workspace-git/src/index.ts`, `packages/conformance/src/workspace.ts`, `packages/server/src/server.ts`, `packages/cli/src/main.ts`, `packages/views/src/conversation.ts`, `maket/description/contracts/local-api/contract.md`. Test: `packages/description/src/source.test.ts`, `packages/server/src/server.test.ts`, `packages/cli/src/main.test.ts`.

**Interfaces:**
- Produces:

```ts
// contracts. `under` holds the headings above the entry, the outermost first.
export type SourceEntry = { number: number; text: string; under: string[] };
export type Source = { name: string; text: string; entries: SourceEntry[] };
// The command change-requested gets: source?: Source       Snapshot gets: source: Source | null

// @maket/description
export const sourceEntries: (text: string) => SourceEntry[];
/** The name of the document as a file name, and the entries. The error is a sentence for the owner. */
export const readSource: (name: string, text: string) => Result<Source>;

// Runner gets: request(r: { change: string; text: string; by: string; limitUsd: number | null; source?: { name: string; text: string } }): ReturnType<Runner["send"]>
// Workspace: commitDescription(files: Files, message: string, sources?: Files): Promise<string>     paths of `sources` are below maket/sources
```
- Produces: `POST /api/requests` with `{ text, source?: { name, text } }`. The command `request <project> [<file>] [--source <document>]`. Without a file, the text of the request is `Build what the source document <name> describes.`

**Rules for the entries:**

- An entry is a paragraph, one list item, one table row or one block of code. A nested list item is an entry of its own. A second paragraph of a list item belongs to the item.
- A heading is an entry only when the next heading of the same or a higher level, or the end, follows without any entry between. Lines such as `---` and the head of a table are no entries. A table row is written as `<cell> | <cell>`.
- The text of an entry is what stands in the document, with line breaks as spaces. Marks such as `**` stay.
- File name: only letters, digits, `.`, `_` and `-`, others become `-`. A name that begins with a dot gets `document` before it. `coverage.md` becomes `document-coverage.md`, in upper and lower case.
- Refused: no entry (`The document has no text.`), a NUL character or invalid UTF-8 (`Maket can read only text, such as Markdown.`), more than 200 entries or 200,000 characters (`The document has <n> entries. Maket accepts at most 200. Divide it, and send one part after the other.`).

- [ ] **Step 1: Write the failing tests**

```ts
// source.test.ts
test("the document of the example has 10 entries", …);                    // the 10 texts of `#coverage` in the mock-ups, in this order
const rows: [string, string, string[]][] = [
  ["a heading without text is an entry", "# Tool\n\n## It works offline\n\n## Export\n\nAs CSV.", ["It works offline", "As CSV."]],
  ["nested items", "- a\n  - b\n\n    more of b\n- c", ["a", "b more of b", "c"]],
  ["a table without outer lines", "Name | Must\n--- | ---\nadd | yes\nlist | no", ["add | yes", "list | no"]],
  ["Windows line ends", "One\r\ntwo.\r\n\r\n1. three\r\n2) four", ["One two.", "three", "four"]],
  ["a block of code is one entry, also with a list in it", "```\n- a\n\n- b\n```", ["- a - b"]],
  ["a list directly after a paragraph", "It must:\n- add\n- list", ["It must:", "add", "list"]],
];
test("no word of a document is lost", () => {
  // For the documents above, README.md and docs/terms.md: every word stands in an entry, a heading, the head of a table or a line of only marks.
});
test("the numbers begin with 1 and have no gap", …);
test("each reason for which a document is refused, and each file name", …);
// workspace.ts (conformance): "sources are committed beside the description", "a path of a source outside maket/sources is refused", "without changes, the head is returned"
// main.test.ts: `request --source` without a file, with a file, with a missing document, and with a picture
```
- [ ] **Step 2: Run** `node --test packages/description/src/source.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `commitProposal` gives the document as `<request>/<name>`. The coverage list joins it in task 5.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: a request with a source document, of which each entry has a number`

---

# Session 2

### Task 5: The coverage list

**Files:** Create `packages/views/src/coverage.ts`. Modify `packages/contracts/src/{sessions,events,views}.ts`, `packages/description/src/source.ts`, `packages/attention/src/index.ts`, `packages/engine/src/{state,decide,snapshot}.ts`, `packages/runner/src/{effects,prompts,templates}.ts`, `packages/views/src/{decision,conversation}.ts`, `packages/server/src/server.ts`, `packages/cli/src/text.ts`, `packages/web/public/{talk,decision,app,route,style}`, `examples/notes/script.ts`, `maket/description/contracts/local-api/*`. Test: the test files beside them.

**Interfaces:**
- Consumes: `Source`, `sourceEntries` (task 4), the prompt of `docs/experiments/guide.md` (task 1).
- Produces:

```ts
/** `where` holds ids of behaviours, such as "notes.add/3", or rules, such as "system.md#no-direct-access". `why` is needed for the last three. */
export type Covered = { entry: number; status: "included" | "later" | "dropped" | "not-a-requirement"; where?: string[]; why?: string };
// ShapeResult gets: coverage?: Covered[]        Snapshot gets: coverage: Covered[] | null

// @maket/description
export const checkCoverage: (s: Source, coverage: Covered[] | undefined, d: Description) => Problem[];
/** The text of maket/sources/<request>/coverage.md. */
export const coverageText: (s: Source, coverage: Covered[], d: Description) => string;

// @maket/attention:  itemsBeforeRun(questions, changes, decisions = [], hasSource = false)

type CoverageRow = { number: number; text: string; under: string[]; status: "Complete" | "Temporary solution" | "Building" | "Planned" | "No record" | "Rule" | "Later" | "Dropped" | "Not a requirement"; where: Ref[]; why: string | null };
export type CoverageView = { kind: "Coverage"; project: string; title: string; folder: string; rows: CoverageRow[] };
// Dashboard.decision.approval gets: coverage: { included: CoverageRow[]; later: CoverageRow[]; dropped: CoverageRow[]; notRequired: CoverageRow[] } | null
```
- Produces: `coverageView(i: DashboardInput): CoverageView | null`, `GET /api/coverage`, 404 without a document. The address `#/coverage`.

**Rules:**

- The problems of `checkCoverage`, each at `coverage`: `Entry <n> is missing: "<first 80 characters>"`, `Entry <n> is listed twice`, `Entry <n> does not exist`, `Entry <n> is included, but says nothing under where`, `Entry <n> names <x>, which is neither a behaviour nor a rule`, `Entry <n> needs a reason under why`. Without a source document, `coverage` is ignored.
- The list is checked against the whole description with the proposal, so an entry can lead to a behaviour that existed before.
- `coverage` of the state is that of the latest valid proposal. It stays after the commit, so that the page shows it when the request is complete.
- The text of the approval item says `The proposal includes <a> of <b> entries of your source document.` when the structure does not change. With a document there is always an approval.
- **All reasons for a new attempt.** The state gets `failures: string[]`: the problems of each failed attempt of the proposal in this round, or of the plan. It is emptied when a round begins and when the proposal is committed. `shapeAgain` and `planAgain` pass on all of it without repetitions, as `reasonsFor` does for tasks. `stop` still gets only the last ones.

- [ ] **Step 1: Write the failing tests**

```ts
// source.test.ts
test("each problem of a coverage list", …);                               // a table with the 6 problems above
test("a list without a gap has no problem, also when an entry leads to a behaviour that main had before", …);
// attention: "a proposal for a document waits for an approval, also when nothing changes in the structure"
// decide.test.ts
test("the third attempt of a proposal knows the reasons of the first and the second", () => {
  assert.deepEqual(third.notes, ["coverage: Entry 4 is missing: \"The list shows the oldest note first.\"", "words.yaml: The word is empty"]);
});
test("the third attempt of a plan knows the reasons of the first and the second", …);
test("the reasons of an earlier round are not passed on", …);
// coverage.test.ts: the rows of `#coverage` in the mock-ups for the complete example, and for a waiting proposal "Planned"
// effects.test.ts: maket/sources/<request>/ holds the document and coverage.md after the commit, and a second proposal replaces the list
```
- [ ] **Step 2: Run** `node --test "packages/description/src/*.test.ts" "packages/engine/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** The prompt gets the numbered entries with their headings only when there is a document. The example gets a second step for the role `shape` whose `when` is the name of the document, with the coverage of the mock-ups.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Look at it.** `request --source examples/notes/requirements.md`. Compare the section in the approval with the mock-ups `#ask`, and the page with `#coverage`.
- [ ] **Step 6: Commit** `feat: the coverage list of a source document, without a gap`

---

### Task 6: Where a decision comes from, and the two extra answers

**Files:** Create `packages/views/src/origins.ts`. Modify `packages/contracts/src/{sessions,events,views}.ts`, `packages/engine/src/{state,decide,snapshot}.ts`, `packages/runner/src/{effects,prompts}.ts`, `packages/views/src/{decision,dashboard,health}.ts`, `packages/server/src/server.ts`, `packages/cli/src/text.ts`, `packages/web/public/{app,decision,pages,words,style}`, `examples/notes/script.ts`, `maket/description/contracts/local-api/*`. Test: the test files beside them.

**Interfaces:**
- Produces:

```ts
// ShapeResult gets: origins?: { decision: string; from: "request" | "answer" | "agent"; question?: string }[]      `decision` is the id of a page in decisions/
export type ProposedDecision = { id: string; title: string; text: string; from: "request" | "answer" | "agent"; question: string | null };
// The fact proposal-checked gets: decisions?: ProposedDecision[]      only new and changed ones
// Snapshot.proposal gets: decisions: ProposedDecision[]     Snapshot gets: decided: ProposedDecision[], those of the request after the commit
// Snapshot.tasks[] gets: decisions: { what: string; why: string }[], those of the last build of the task

export const SaysSchema = z.enum(["not-needed", "should-have-told"]);
export const FeedbackBodySchema = z.strictObject({ request: z.string(), about: z.string(), says: SaysSchema, isOn: z.boolean() });
// Command:  FeedbackBodySchema.extend({ kind: z.literal("feedback-sent"), text: z.string(), by: z.string() })
// Snapshot gets: feedback: { about: string; says: Says; text: string }[]
/** What a person can press an extra answer on. */
export type Subject = { about: string; says: Says; text: string; isOn: boolean };
// Dashboard gets: decidedAlone: { title: string; why: TextBlock[]; who: string; subject: Subject }[]
// decision.questions[], decision.approval and retries[] get: subject: Subject
// decision.approval.decisions[] gets: origin: string; subject: Subject | null       null when the agent did not decide it itself
// Health gets: feedback: { says: string; about: string; request: string }[]
```
- Produces: `subjects(d: Dashboard): Subject[]` in `@maket/views`. `POST /api/feedback` with a `FeedbackBody`. The server takes the text from `subjects`, and answers 409 with `This is no longer shown, so nothing was recorded.` for another `about`.

**Rules:**

- The values of `about`: `proposal:<n>:question:<id>`, `proposal:<n>:approval`, `proposal:<n>:decision:<id>`, `task:<id>:<attempt>:<index>`, `retry:<item>`. The text of a question is `Question: <text>`, and that of a decision `Decision: <title>`.
- The origin as a sentence: `Where it comes from: your request.`, `Where it comes from: the recommended answer to “<question>”.` while the question waits, `Where it comes from: your answer “<choice>” to “<question>”.` after it, and `Where it comes from: the agent decided this itself.` An origin `answer` with a question that does not exist counts as `agent`, and so does a decision without an origin.
- `decidedAlone` holds the decisions of the committed proposal with `from: "agent"`, and then those of the tasks. `who` is `Decided in proposal <n>` or `Decided by the agent of “<task>”`. The list stays when the request is complete, until the next one begins.
- `feedback-sent` leads to no decision of the engine, and is refused only for another request (`This request is not shown any more.`). The last command for one `about` counts. Run health lists all that are on, of all requests, the newest first.

- [ ] **Step 1: Write the failing tests**

```ts
// origins.test.ts
test("each origin as a sentence", …);                                     // the 4 sentences above, and both cases that count as "agent"
test("the example: one decision from an answer, and one of an agent", …);  // "Keep notes only in memory", and `ids` of the task service-notes
test("a decision of a failed attempt is not shown after the next one", …);
// state.test.ts
test("an extra answer changes nothing in the request", () => {
  const { feedback: _, ...before } = snapshot(waiting), { feedback, ...after } = snapshot(sent);
  assert.deepEqual(after, before);
  assert.deepEqual(feedback, [{ about: "proposal:1:approval", says: "not-needed", text: "Approval of proposal 1" }]);
});
test("it can be taken back, and pressed again", …);
// health.test.ts: "answers of two requests, one of them taken back": one row, with the title of its request
// server.test.ts: 200, 400, 409 for an `about` that is not shown. The text of the body of a client is never used
```
- [ ] **Step 2: Run** `node --test "packages/views/src/*.test.ts" "packages/engine/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** `shapePrompt` asks for `origins`, with one example for each value.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Look at it.** Compare with `#own` and the decisions in `#ask`. Press, take back, and load the browser tab again.
- [ ] **Step 6: Commit** `feat: decisions say where they come from, and the owner can say what Maket should ask`

---

### Task 7: What each agent does now

**Files:** Create `packages/runner/src/live.ts`, `packages/views/src/agents.ts`, `packages/web/public/agents.js`. Modify `adapters/harness-claude-code/src/{stream,index}.ts`, `packages/contracts/src/views.ts`, `packages/runner/src/{session,effects,runner}.ts`, `packages/views/src/dashboard.ts`, `packages/server/src/server.ts`, `packages/cli/src/text.ts`, `packages/web/public/{app,style,index.html}`, `packages/conformance/src/harness.ts`, `maket/description/contracts/local-api/*`. Test: the test files beside them, `packages/web/test/agents.test.js`.

**Interfaces:**
- Consumes: `SessionEvent` `activity { summary }`, `activity.jsonl` (task 1).
- Produces:

```ts
// adapters/harness-claude-code/src/stream.ts:  begin(cwd: string): Reading      play(program, started, wasStopped, cwd)

// contracts
export type Report = { at: string; text: string };
export type LiveWork = { effect: Effect; since: string; reports: Report[] };
export type AgentRow = { id: string; title: string; detail: string | null; isAgent: boolean; since: string; reports: Report[]; reasons: string[] };
export type AgentsView = { rows: AgentRow[]; limitMinutes: number };
// Dashboard gets: agents: AgentsView

// packages/runner/src/live.ts
export type Live = { begin(e: Effect, at: string): void; report(id: string, text: string, at: string): void; end(id: string): void; all(): LiveWork[] };
export const createLive: (onChange: () => void) => Live;
// Runner gets: live(): LiveWork[]; onLive(f: () => void): () => void
// @maket/views: agentsView(s: Snapshot, live: LiveWork[], sessionMs: number): AgentsView
// packages/web/public/agents.js: agoText(ms): string; silentText(ms, limitMinutes): string | null; agentsNodes(view, now): Node[]
```
- Produces: `GET /api/agents` with an `AgentsView`. The stream sends `agents` when it changes, at most once in a second, and always once after the last change.

**Rules:**

- The reports of the adapter: `Reads <path>`, `Changes <path>` for Write and Edit, `Runs <command>`, `Searches for <pattern> in <path>` (`in the project` without a path), `Writes its result` for StructuredOutput, `Uses <name>` for others. Paths below the working folder are relative, also when one of them goes through a symbolic link such as `/tmp`. Line breaks become spaces, and the text is cut at 200 characters.
- `live` keeps the last 10 reports. It is never written to the log or to a file. `activity` also counts after an interrupted session continues.
- The titles: `Writes proposal <n>`, `Reads the changed pages`, `Answers your question`, `Plans the tasks`, `Builds “<task>”`, `Reviews “<task>”`, `Writes the guide`. For Maket's own work: `Maket checks “<task>”`, `Maket merges “<task>”`, `Maket runs the steps of the guide`, `Maket runs the tests across all parts`. Other effects are not shown, because they take less than a second. The titles for the guide are added in task 9, together with its role and its effects.
- `detail` is `Attempt <n> of 3`, or `Review <n> of 2`. `reasons` holds why the last attempt failed.
- `agoText`: `just now` below 5 seconds, then `<n> seconds ago`, `1 minute ago`, `<n> minutes ago`. `silentText` is `No report for <n> minutes. Maket stops an agent after 45 minutes.` from 5 minutes on, and only for agents.
- The browser loads `/api/agents` on the event `agents`, and not the whole dashboard. It writes the times again every 5 seconds without a request. What a person has opened stays open.

- [ ] **Step 1: Write the failing tests**

```ts
// stream.test.ts
test("each tool gives one report", …);       // the lines of activity.jsonl, and the exact texts for each kind above
test("a path below the working folder is relative, also through a link", …);
test("a long command with line breaks is one line of 200 characters", …);
// live.test.ts: "the last 10 reports are kept", "a report for work that has ended is ignored"
// runner.test.ts: "nothing of the live view is in the log": no event holds the text of a report
// agents.test.ts: two builds, a review, a check of Maket. An effect `commit-proposal` gives no row
// server.test.ts: "50 reports in a moment give at most 2 events, and the last state is told"
// agents.test.js: agoText for 0, 4999, 5000, 60000 and 120000. silentText for 299999 and 300000
// harness.ts (conformance): "an agent that uses a tool reports it"
```
- [ ] **Step 2: Run** `node --test "adapters/harness-claude-code/src/*.test.ts" "packages/runner/src/live.test.ts" "packages/views/src/agents.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Look at it.** Compare with `#agents`, with `delayMs` in a copy of the script. Open "Show the last reports", and see that it stays open for 10 seconds.
- [ ] **Step 6: Commit** `feat: the Build Dashboard shows what each agent does now`

---

# Session 3

### Task 8: The guide as data, and its page

**Files:** Create `packages/description/src/guide.ts`, `packages/views/src/guide.ts`, `packages/web/public/guide.js`. Modify `packages/contracts/src/{description,views}.ts`, `packages/description/src/{parse,form,check,index}.ts`, `packages/runner/src/pages.ts`, `packages/server/src/server.ts`, `packages/cli/src/text.ts`, `packages/web/public/{app,route,style,index.html}`, `maket/description/contracts/local-api/*`. Test: `packages/description/src/{guide,parse,form}.test.ts`, `packages/views/src/guide.test.ts`, `packages/runner/src/pages.test.ts`.

**Interfaces:**
- Produces, in `@maket/contracts`:

```ts
/** `run` is a command in the folder of the project. `expect` is a text in its output. `stays`: it keeps running, and `expect` says that it is ready. `person`: Maket does not run it. */
export type GuideStep = { text: string; run?: string; expect?: string; stays?: true; person?: true };
export type GuideResult = {
  title: string; intro: string; start: GuideStep[]; test: GuideStep[]; stop: GuideStep[];
  configure: { variable: string; meaning: string; without: string }[]; problems: { see: string; do: string }[];
};
/** `step` counts through all chapters, from 1. It is null when no agent could write a guide. */
export type GuideCheck = { at: string; passed: true } | { at: string; passed: false; step: number | null; saw: string };
export type GuidePage = GuideResult & { checked: GuideCheck | null; temporary: { title: string; effect: string | null; todo: string }[]; warning: boolean };
// Description gets: guide?: GuidePage

export type GuideView = {
  kind: "Guide"; title: string; project: string; intro: string; warning: string | null; state: "Checked" | "Not checked"; note: string; folder: string; file: string;
  chapters: { title: string; steps: { number: number; text: string; run: string | null; expect: string | null; stays: boolean; look: "Checked" | "Only a person can do this" | "Not checked" }[] }[];
  configure: GuideResult["configure"]; problems: GuideResult["problems"]; temporary: GuidePage["temporary"];
};
```
- Produces, in `@maket/description`: `guideSteps(g: GuideResult): (GuideStep & { number: number })[]`, `checkGuide(g: GuideResult): Problem[]`, `guideText(g: GuidePage): string`, `GUIDE = "guide/guide.md"`. In `@maket/views`: `guideView(i: DashboardInput): GuideView | null`. `GET /api/guide`, 404 without a guide. The address `#/guide`.

**Rules:**

- `guideText` writes the header with everything, and below it the same content as Markdown, so that a person can follow the guide in an editor. In this order: the warning, "This guide was not checked. Step <n> failed: <saw>", the intro, the chapters, "Temporary solutions in use". Reading takes only the header.
- `checkGuide`, each at `guide, step <n>`: `The step has no command, and does not say that a person does it`, `A command that keeps running needs a text under expect, which says that it is ready`, `The command has more than one line`, `The command names a home folder, which does not exist on another computer`. At `guide`: `No step has a command that Maket can run`.
- A `guide.md` that can't be read never stops anything: `Description.guide` is left out, and `check` prints a note. Other files in `guide/` give the note that Maket does not know them, as today.
- A proposal that writes below `guide/` is refused: `Maket writes the guide after the build. Leave this file out`. A proposal never removes the guide.
- `folder` is a complete command `cd <full path>`. The link "Guide" in the head of the Build Dashboard is there only when there is a guide.

- [ ] **Step 1: Write the failing tests**

```ts
// guide.test.ts
test("what guideText writes is read again as the same guide", …);           // with quotes, colons, `#`, line breaks and "---" in the texts
test("the steps are numbered through all chapters", …);
test("each problem of a guide", …);                                          // a table with the 5 problems above
test("the text can be followed without the header", …);                      // each command, each expected text and the warning stand below the header
test("a guide that was not checked says so first", …);
// parse.test.ts
test("a guide of another form is left out, and the description can still be read", () => {
  assert.equal(parsed({ ...notesFiles, "guide/guide.md": "# My own guide\n" }).guide, undefined);
});
// main.test.ts: `check` prints a note for it and ends with 0
// pages.test.ts: "a proposal can't write the guide", "a proposal keeps the guide"
// views/guide.test.ts: the content of `#guide` and `#guide-product` in the mock-ups
```
- [ ] **Step 2: Run** `node --test "packages/description/src/*.test.ts" "packages/views/src/guide.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** The button "Copy" uses `navigator.clipboard`, and is left out when the browser has none.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Look at it.** Write the guide of the mock-ups into a copy of the example with `guideText`, and compare with `#guide` and `#guide-product`.
- [ ] **Step 6: Commit** `feat: the guide of the product has a page`

---

### Task 9: An agent writes the guide

**Files:** Create `packages/runner/src/guide.ts`. Modify all places for the new role `guide`, `packages/contracts/src/{sessions,events}.ts`, `packages/engine/src/{state,decide,hold,run,snapshot}.ts`, `packages/runner/src/{effects,runner,memory}.ts`, `packages/views/src/{dashboard,request,spans,health}.ts`, `packages/server/src/server.ts`, `packages/cli/src/{main,text,serve}.ts`, `packages/web/public/{app,words}.js`, `examples/notes/script.ts`, `maket/description/contracts/local-api/*`. Test: the test files beside them.

**Interfaces:**
- Consumes: `GuideResult`, `checkGuide`, `guideText` (task 8), the prompt of task 1.
- Produces:

```ts
// Effects:  { id, kind: "check-guide", result: GuideResult }
//           { id, kind: "commit-guide", result: GuideResult | null, failed: { step: number | null; saw: string } | null }
// Facts:    { effect, kind: "guide-checked", problems: Problem[], failed?: { step: number; saw: string } }       no problem means that it works
//           { effect, kind: "guide-committed", commit: string }
export const WITHOUT_GUIDE = "complete without a checked guide";
// State gets: guide: { attempts: number; failed: number; reasons: string[]; last: GuideResult | null; saw: { step: number | null; saw: string } | null; isDone: boolean }
// packages/runner/src/guide.ts: guidePrompt(i: { description: Description; standIns: StandIn[]; notes: string[] }): string
// Runner Options get: hasWarning?: boolean, true when it is left out. serve.ts gives `o.script === null`
// Dashboard.retries[] gets: other: { answer: string; label: string; effect: string } | null
// POST /api/retry accepts { item?, answer? }.  The command retry gets --complete-without-guide
```

**Rules:**

- When all tasks are merged, the phase becomes `closing`, and the session `guide:1` starts, instead of `close:1`. It reads the folder of the request, and writes nothing. Then `check-guide:<n>`, `commit-guide:<n>` and `close:1`. In this task `check-guide` only calls `checkGuide`. Task 10 runs the commands.
- A request that built nothing has no guide session. A log in which `close:<n>` was asked for already goes on without a guide.
- A failed session and a failed check are failed attempts. The next one gets the reasons of all attempts. After 3, the item `guide` waits, of the kind `retry`, with the options `try again` and `complete without a checked guide`. The phase stays `closing`. "Try again" gives 3 more attempts, and the number goes on: `guide:4`.
- "Complete without a checked guide" commits the last guide with `failed`. When no agent returned one, the guide that main has is marked instead, with `step: null` and `saw: "No agent could write a guide for the last request."`. When there is none either, nothing is committed.
- Code adds `temporary` from the temporary solutions in use, `warning`, and `checked` with the time. The commit has the text `Guide: how to operate <title>`.
- A `commit-guide` that can't be carried out counts as a refused end with the id `close:<n>`. "Try again" then repeats `commit-guide`. After the guide is committed, "Try again" repeats only `close-change`.
- `refusal` accepts each option of a blocking item outside a proposal, and not only `try again`.
- `agentsView` gets the titles `Writes the guide` and `Maket runs the steps of the guide` (task 7). Run health says that the tokens for each merged task also count proposals, questions, plans, reviews and guides.
- The words: "now" is `Maket waits, because the guide does not work.`, and the action `Action is required. All tasks are built and tested.` The card is that of `#guide-failed`.

- [ ] **Step 1: Write the failing tests**

```ts
// decide.test.ts
test("the guide is written after the last merge, and before the request is completed", () => {
  assert.deepEqual(idsAfterLastMerge, ["guide:1", "check-guide:1", "commit-guide:1", "close:1"]);
});
test("a request without tasks has no guide", …);
test("the third attempt knows the reasons of the first two, and after it the owner is asked", …);
test("try again gives three more attempts, with all reasons", …);              // guide:4, notes hold the reasons of 1 to 3
test("complete without a checked guide: the last one is committed with its failed step", …);
test("no agent returned a guide: null is committed, and the request is complete", …);
test("a refused end does not write the guide again", …);
test("a session of the guide waits at the spending limit and continues", …);
// milestone-1.test.ts: the recorded logs of 1, 1b, 2 and 3a are completed, those in the phase "closing" without a guide
// effects.test.ts: the file in the branch has the temporary solution of the example, the time and no warning. With hasWarning it has one
// time.test.ts: "the time stands still while the guide waits for the owner"
// main.test.ts: `retry --complete-without-guide`, and that it is refused when no guide waits
```
- [ ] **Step 2: Run** `node --test "packages/engine/src/*.test.ts" "packages/runner/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** The example gets one step for the role `guide`: 4 steps with the texts of the mock-ups. Step 4, Ctrl+C, is for a person.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Look at it.** Compare with `#guide-failed`, with a copy of the script whose guide has a step without a command.
- [ ] **Step 6: Commit** `feat: an agent writes the guide when everything is built`

---

### Task 10: The commands of the guide run on a clean copy

**Files:** Create `adapters/checks-local/src/{guide,keeper}.ts`. Modify `packages/contracts/src/ports.ts`, `adapters/checks-local/src/index.ts`, `adapters/workspace-git/src/index.ts`, `packages/conformance/src/workspace.ts`, `packages/runner/src/{guide,effects,turns,memory}.ts`, `packages/cli/src/serve.ts`, `packages/cli/src/end-to-end.test.ts`. Test: `adapters/checks-local/src/guide.test.ts`, `packages/runner/src/{guide,turns}.test.ts`.

**Interfaces:**
- Consumes: `guideSteps` (task 8), the effect `check-guide` (task 9).
- Produces:

```ts
// ports.ts
export type Followed = { ok: true } | { ok: false; index: number; why: "ended" | "failed" | "late" | "other text"; output: string };
// Workspace gets: cleanCopy(): Promise<{ dir: string }>       the head of the request, in a new folder, without anything that git does not know
// Checks gets:    follow(i: { dir: string; steps: { run: string; expect: string | null; stays: boolean }[]; timeLimitMs: number }): Promise<Followed>
// packages/runner/src/guide.ts:  checkOnCopy(s: Shell, g: GuideResult): Promise<{ problems: Problem[]; failed?: { step: number; saw: string } }>
```

**Rules:**

- The steps with a command and without `person` run in order, all in one turn of `inTurns`. A step is good when it ends with 0 and its output contains `expect`. With `stays` it is good as soon as the output contains `expect`, and it must still run then. Output is stdout and stderr together, without colours.
- A command that keeps running and is not ready after 2 minutes is `late`. Each other command has the limit of 10 minutes. When a later step fails, the output also holds what the running commands printed since.
- At the end, after a failure and at `stopAll`, all commands that run are ended with their process groups.
- **`keeper.ts`** starts each command with `stays`. It is a Node program of its own that holds a pipe to Maket. When the pipe closes, because Maket was killed, it ends the process group of the command, and then itself.
- The reason for the agent, at `guide, step <n>`: `` `<command>` `` with one of `ended, but it must keep running`, `ended with an error`, `was not ready in time`, `did not print "<expect>"`, then `It printed:` with the last 2,000 characters.
- Only for tests: `MAKET_CHECK_ENV` holds JSON with variables that the commands get. The end-to-end tests give a free `NOTES_PORT` and the `NOTES_URL` for it, because several run at the same time.

- [ ] **Step 1: Write the failing tests**

```ts
// checks-local/src/guide.test.ts, with small Node programs in a temporary folder
test("a service keeps running while the next steps use it, and has ended afterwards", …);     // the port can be used again
const rows: [string, Step[], Followed][] = [
  ["prints the text and fails", [step(`node -e "console.log('ready'); process.exitCode = 3"`, "ready")], { ok: false, index: 0, why: "failed", output: "ready\n" }],
  ["keeps running, but ends at once", [stays(`node -e "console.log('ready')"`, "ready")], { ok: false, index: 0, why: "ended", output: "ready\n" }],
  ["prints another text", [step(`echo 2`, "1")], { ok: false, index: 0, why: "other text", output: "2\n" }],
];
test("a text that arrives in two pieces, and one with colours, is found", …);
test("a service that never says that it is ready is late, and is ended", …);                   // with a limit of 300 ms
test("when the process that called follow is killed, the service ends too", …);                // SIGKILL to a child process, then the port is free within 5 seconds
test("stopAll ends a service", …);
// workspace.ts (conformance): "a clean copy has the head of the request, and none of the files that a task left", "a second one is clean again"
// turns.test.ts: "no test command starts between two steps of a guide"
// runner/guide.test.ts: the 4 reasons, and that a step for a person is not run but counted, so the number of the failed step is that of the page
// end-to-end.test.ts: "the example has a checked guide in main", "a guide that fails twice is corrected", "the engine is killed during the check: the request is completed"
```
- [ ] **Step 2: Run** `node --test "adapters/checks-local/src/guide.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the three checks, and `pnpm test` two more times, because these tests use ports. Expected: PASS each time.
- [ ] **Step 5: Commit** `feat: Maket runs the commands of the guide on a clean copy before the request is complete`

---

### Task 11: The example from the document to the guide, and Maket's own pages

**Files:** Modify `packages/cli/src/{end-to-end,behaviours}.test.ts`, `examples/notes/script.ts`, `maket/description/system.md`, `maket/description/words.yaml`, `maket/description/features/request/{feature,propose,decide,build,wait}.md`, `maket/description/parts/**` where an import or a duty changed. Create `maket/description/features/request/{ask,source}.md`, `maket/description/features/guide/feature.md`. Test: as named.

**Interfaces:**
- Consumes: everything before.
- Produces: one run of the example that uses each new thing, and feature pages whose behaviours all have a test.

- [ ] **Step 1: Write the failing end-to-end tests,** through the API and the command line only:

```ts
test("the example goes from a document to a checked guide", async () => {
  // request --source, ask one question, read the answer, approve, wait until complete. Then:
  assert.deepEqual(coverage.rows.map((r) => r.status), ["Complete", "Temporary solution", "Complete", "Temporary solution", "Complete", "Rule", "Later", "Later", "Dropped", "Not a requirement"]);
  assert.equal(guide.state, "Checked");
  assert.deepEqual(filesOnMain("maket/sources"), [`${request}/coverage.md`, `${request}/requirements.md`]);
  assert.deepEqual(talk.entries.map((e) => e.title), ["Request", "Proposal 1", "Question about proposal 1", "Answer", "Approved", "Complete"]);
});
test("a person who does only what the guide says sees what it says", …);      // reads the commands from guide.md in main, and runs them in a new clone
test("the terminal shows the same questions, coverage, agents and guide as the Build Dashboard", …);
```
- [ ] **Step 2: Run** `node --test packages/cli/src/end-to-end.test.ts`. Expected: FAIL.
- [ ] **Step 3: Correct the example** until the tests pass. Two requests one after the other must work too: the second one updates the guide.
- [ ] **Step 4: Write Maket's own pages.** `ask`: a question, its answer, a late answer, no answer. `source`: the entries, the coverage, the approval. `guide`: writing, the check, the choice after three attempts. The live view goes into `build`, the extra answers and the origins into `decide`. Put each id into the name of a test that proves it, such as `[request.ask/1]`.
- [ ] **Step 5: Run** the three checks. Expected: PASS, and `behaviours.test.ts` finds each id.
- [ ] **Step 6: Commit** `feat: the example goes from a source document to a guide that was tried`

---

### Task 12: Texts and the final review

**Files:** Modify `docs/terms.md`, `README.md`, `RUNBOOK.md`, `docs/open-points.md`, `docs/superpowers/specs/2026-12-24-maket-design.md`. Create `docs/feedback/milestone-3b.md`.

- [ ] **Step 1: `docs/terms.md`.** Add "source document", "entry", "coverage", "guide", "conversation" and "decided by the agent itself", each with one meaning.
- [ ] **Step 2: `README.md`.** How to ask, how to send a document and what Maket accepts, where the guide is, `models.answer` and `models.guide`, and that the commands of a guide run with the rights of the account of Maket. "Follow an agent while it works" now begins with the Build Dashboard.
- [ ] **Step 3: `RUNBOOK.md`, part 8b.** Three rows to try: the guide of the example in the owner's own account (test S6), with the exact commands. A question, an extra answer and the live view with the example. A document of one or two pages with 10 requirements with the real agent, with a limit of 10 dollars. S5 stays open, and says when it is done.
- [ ] **Step 4: `docs/open-points.md`.** Remove what list 2 calls solved. Move the rest as list 2 says. Add the new limits, at least these: the check of a guide can use the same port as a product that the owner has started. Maket does not run the steps for a person. The live view is empty after a restart. A change by hand below the header of the guide is lost. Only text documents. `follow` depends on a text in the output. A log that this milestone has written can't be opened with milestone 3a.
- [ ] **Step 5: The design.** Correct it where the code is different now, and say so in the commit message. The four approved changes are in it already.
- [ ] **Step 6: Prepare `docs/feedback/milestone-3b.md`** with the headings of the runbook, and nothing filled in.
- [ ] **Step 7: Run** the three checks, and look for private names: `git diff main... | grep -niE "/Users/|/private/|$(id -un)|@[a-z]+\.(com|org)"` shows only addresses that belong to a test or to the attribution line of a commit.
- [ ] **Step 8: Commit** `docs: how to ask, how to send a document, and how to follow the guide`
- [ ] **Step 9: Final review** of the whole branch with superpowers:requesting-code-review. Give the reviewer the Review Focus. Repair what is wrong, each with a test that failed before. Copy open questions, limits and notes to `docs/open-points.md`.
- [ ] **Step 10: Tell the owner** what to try, what it may cost, and that nothing was pushed. Test S6 and the real run belong to the owner.
