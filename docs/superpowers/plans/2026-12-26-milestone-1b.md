# Milestone 1b: a Clear Build Dashboard - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The owner can say, without an explanation, what Maket asks, what each button does and how the parts are connected, and can repeat a run from a clean start.

**Architecture:** The owner sends one decision with all answers. The engine handles it as one event and keeps every decision of the request. A pure function in `views` computes everything that the Build Dashboard and `status` show, also the positions in the diagram. The browser only draws it. Two new files in `cli` and one in `workspace-git` handle the run data of a project.

**Tech Stack:** As in milestone 1: TypeScript run directly by Node 22, pnpm workspaces, `node:test`, zod 4. No new package.

**Spec:** `docs/superpowers/specs/2026-12-26-milestone-1b-design.md`, called "the design" below, with its mock-up `2026-12-26-milestone-1b-mockup.html`. The main design is `2026-12-24-maket-design.md`.

## The two sessions

| Session | Tasks | At the end |
|---|---|---|
| 1 | 1 to 6 | The engine, the views and the API can do everything. The old page still works |
| 2 | 7 to 12 | The command line, the example, the Build Dashboard, the run data and the texts. Then the final review of the branch |

## For the owner

| Question of the runbook (part 6, step 2) | Answer |
|---|---|
| What can I do at the end? | Everything in the table of part 6b.4 of `RUNBOOK.md` |
| Which requirement moved to a later milestone? | None of the approved design. Two of the main design are missing in the code and had no milestone: the field `repo` (now 3) and the limit of about 400 changed lines (now 4) |
| How much may a real run spend? | Nothing. No real agent is started |
| Does a part or a contract change? | No new part. The contract `local-api` gets new addresses and content |

**Decisions of this plan,** open to correction:

1. The old page stays until task 9, so that the project works after every task.
2. While Maket saves an accepted proposal, the Build Dashboard says so. In the code this moment has no name of its own.
3. The function that writes commands is in `contracts`, the only module that every other module may import.
4. Drawing in the browser is checked by hand. An automatic test would need a new package.
5. When the project folder no longer exists, `delete-run-data` still deletes the run data, and refuses `--restore-main`.

## List 1: requirements of the main design that are not built yet

It confirms the milestones that `RUNBOOK.md` proposes under "Requirements that no milestone names yet".

| Requirement | Section | Milestone |
|---|---|---|
| One decision with all answers, "Request changes" with a text, effect of each choice, approval after a proposal was sent back | 5 | **1b** |
| The Build Dashboard: request and step, action required, diagram with status or changes, lists of temporary solutions and failed tasks, status "No record" | 6, 7 | **1b** |
| Run data belongs to a project, a command deletes it | 4.1 | **1b** |
| Each command in a message works when it is copied | 10 | **1b** |
| Claude Code as harness, its limits for time and spending, its sign-in and the end date of it | 9, 14 | 2 |
| A failed review is repeated and is no failed attempt (owner's answer 5) | 8.3 | 2 |
| Lost network, sleep, low battery, usage limits, a harness that fails repeatedly, keeping the Mac awake | 8.3, 14 | 2 |
| How long a run worked and how long it stood still | 17 | 2 |
| OpenTelemetry export, and the command that repeats a failure | 11 | 2 |
| Shared folder, rules for new packages, installation for one and for two accounts | 14 | 2 |
| Templates, `words.yaml`, page length, the word check, the reader check, diagrams of parts, features and contracts, the check of diagrams | 4.1, 4.2 | 3 |
| The conversation about a request, the source document and its coverage list | 4.1, 5 | 3 |
| The guide and its test | 4.3 | 3 |
| Views of features, contracts, the guide, the conversation and run health; "imports not checked" on the Build Dashboard; modules inside a part | 4.1, 6, 10 | 3 |
| The answers "you didn't need to tell me" and "you should have told me" | 7 | 3 |
| Default rules for new projects | 11 | 3 |
| The field `repo` on the page of a part. **The design says "from the start", but the code does not have it** | 2 | 3 |
| Structural changes during a run, restart of tasks with an old text, "Changed since you last looked" | 6, 7 | 4 |
| Merge groups, `deployed` contracts, replay of contract examples by Maket, comparing a change with earlier answers | 4.1, 5, 7 | 4 |
| Splitting a task, and the limit of about 400 changed lines. **The code checks only the 8 steps** | 5, 8.3 | 4 |
| Sampled reviews, proofs for setup, restructuring and visual tasks, a test that was weakened but not removed | 5 | 4 |
| Queue of human checks, approval of spending, the release check, completing a request without its failed tasks | 5, 7 | 4 |
| Import check for other languages | 6 | 4 |
| Intake, the way in for a bug, defects traced to their task | 5, 11 | 5 |
| Adopt, the status "observed", routes, events and tables found in the code | 5, 6 | 6 |
| Tests S1 to S8 | 12 | S5, S6: 3. S1, S4: after 4. S2: 5. S3: 6. S7: 2. S8: with S1 |
| Other harnesses, a second reviewer, Telegram, desktop app, maintain mode | 13 | After 6 |

## List 2: open points, answers and feedback

**Answers of the owner** in `docs/open-points.md`:

| Answer | What happens |
|---|---|
| 1. A blocked request is acceptable until milestone 4 | Later (4). This milestone adds the command that deletes the run data |
| 2. Git hooks | Nothing to do |
| 3. No button for a temporary solution, a list of its own | Solved (5, 9) |
| 4. No recommended button for the approval | Solved (9) |
| 5. A failed review is repeated | Later (2), as the answer says |
| 6, 7. History, name of the author | Nothing to do |

**Feedback on milestone 1:**

| Remark | What happens |
|---|---|
| After the project folder was deleted, the old run came back. There is no way to clean up | Solved (10, 11) |
| `maket status` is not found | Solved: messages show the full command (7) |
| "What needs you" is not formal | Solved: "Action required" (9) |
| "This change alters..." is unclear. The two items look the same, and items disappear and return | Solved: question and approval look different, one decision, a reason for each new proposal (2, 5, 9) |
| Nothing can be undone | Solved: a selection can be changed until it is sent (9) |
| Capital letters of buttons differ | Solved (8, 9) |
| "Stand-in" was never explained | Solved: "Temporary solution" (5, 12) |
| No diagram, too many words | Solved (4, 9) |
| "Changed since you last looked" | Removed until milestone 4 (9) |
| `system.md`: "scripted fake", "Shape", "A session proposes", who checks what | Solved: the new text of section 7 (12) |

**Known limits and notes** in `docs/open-points.md`, in the order of the file:

| Point | What happens |
|---|---|
| Imports: `require`, aliases, `import()` types | Later (4) |
| "Imports not checked" is not shown on the first page | Later (3) |
| Long `uses` lists | Dropped: the lists are correct |
| "Breaks" is a rough rule | Later (4) |
| Unknown keywords in a schema are refused | Dropped: this is wanted |
| A decision reaches a task only when a text names it | Later (3), with the templates |
| No field for problems in the overview | Later (3) |
| Maket's own description has no features | Later (3) |
| End-to-end tests that prove nothing; one failing test is enough | Later (4) |
| Processes that leave their group; checks that survive the engine; Ctrl+C waits for a command | Later (2) |
| A part without files needs a test command that succeeds | Dropped: documented |
| Checks of two tasks run at the same time | Later (2) |
| A review that crashes | Later (2) |
| Two rules exist twice | Dropped: a test compares them |
| An update of Maket at the moment after a crash | Dropped: rare, and the log is not damaged |
| 5 seconds of waiting after a restart | Later (2) |
| Old branches collect | Solved in part: the new command deletes them (11) |
| Main has commits that the request lacks | Solved: the commands stand on separate lines and name the folder (7) |
| The id of a change is hard to read | Dropped: the Build Dashboard shows the first line of the request |
| End-to-end tests that fail at every attempt to finish | Solved in part: the way out is shown (5). The rest is later (4) |
| An item without options accepts any answer | Solved: the command and the address for items go away (7, 9) |
| `maket/` is untracked until the first request is complete | Later (2) |
| The log grows, results are stored three times | Later (4) |
| The page has no automatic test | Solved in part: layout, content and rules of the buttons are tested (4, 5, 9). Drawing is checked by hand |
| The GitHub check has not run | Solved: it is green on main |
| `serve` works only with a script | Later (2) |
| Only one `serve` for a project | Dropped: this is wanted |
| Errors shown as the system gives them; the token in the address; port 4317 | Later (2) |
| Test helpers that import a file of another package | Dropped: only tests do it |
| No address for the tasks | Solved: the dashboard names them (5) |
| "In a file" asks the same question again | Solved (8) |
| All notes for milestone 2 | Later (2) |
| Notes for milestone 3: problems, top-level parts only, "tokens per task", waiting time | Later (3) |
| Note for milestone 3: "an outside system" | Solved: a box of its own (5) |
| All notes for milestone 4 | Later (4) |

## Global Constraints

- TypeScript on Node 22.18 or later, only syntax that Node can strip. Relative imports end in `.ts`.
- Pure modules (`description`, `planning`, `attention`, `engine`, `views`) import no `node:*` module except `node:path/posix`, and read no clock, file, environment variable or random number.
- Modules depend on `@maket/contracts` and never on each other. Only `runner`, `server` and `cli` connect modules. When a package gets a new import, its `package.json` and its page in `maket/description` change in the same task.
- No new package at run time. No automatic test starts a real agent.
- Maket never pushes to a remote repository.
- Text for people uses the terms of section 2 of the design, plain words and full sentences, no idioms and no em dashes.
- Names in the code and in the log do not change: `shape`, `stand-in`, `set-aside`, `change-requested`. Every event of milestone 1 stays valid. New fields of existing events are optional (`exactOptional`).
- **This repository is public.** No name of a person, a private product, an organisation or an account, and no path of a home folder, in a file or a commit message.
- Work in this directory on the branch `milestone-1b`, without a worktree. Commit after every task with the git identity that is already set. Do not push or merge.
- After every task these three are green: `pnpm test`, `pnpm types`, `node packages/cli/src/main.ts check .`

## Review Focus

1. **Two browser tabs, or a tab and the terminal, decide about the same proposal.** The second decision is refused with a sentence, and the tab then shows the new state. (Tasks 2, 6, 9)
2. **The text of "Request changes", a choice or a path holds quotes, `$`, line breaks or HTML.** The agent receives the text unchanged, the browser shows it as text, and a copied command still works. (Tasks 3, 5, 7, 9)
3. **The project folder no longer exists when its run data is deleted.** The command deletes the run data and does nothing else. (Task 11)
4. **A run of milestone 1 waits, and the owner starts the new version.** The choices appear without an effect, an earlier single answer is selected, and the decision can be sent. (Tasks 2, 5)
5. **Another branch is checked out, or an untracked file is in the way, when main goes back.** The working copy is not touched, and no file of the owner is overwritten. (Task 11)

## Facts that were tested before this plan

| Fact | Result |
|---|---|
| The search for a good layout, with at most 600 tries | 8 parts and 10 contracts: 10 ms, 1 crossing. 30 parts, 12 in one column: 120 ms. The same input gives the same picture. A circle of parts works. An empty system needs its own rule |
| `git reset --keep <commit>` | Refuses changed files, and also an untracked file that would be overwritten. Keeps other untracked files |
| An id in the local git config | Visible in worktrees, not copied by `git clone`, gone when the project is made again |
| A mark as the ref `refs/maket/start` | Does not appear among the branches, and lives beside `refs/maket/<request>/...` |
| Logs of milestone 1, recorded as in task 1 | They open, and a waiting run completes with the test ports. The log of the complete run also holds a failed attempt |

Nothing else in this plan depends on an untested fact.

## Files

```text
packages/contracts/src/    events.ts sessions.ts tasks.ts views.ts    changed
                           command-line.ts                            new: how a command is written for a shell
packages/engine/src/       state.ts decide.ts snapshot.ts             changed
packages/attention/src/    index.ts                                   changed: kept answers
packages/views/src/        layout.ts                                  new: positions and lines
                           status.ts                                  new: status of features and parts
                           structure.ts                               new: boxes, marks and details
                           request.ts  decision.ts                    new: steps and texts, action required
                           dashboard.ts                               new: puts them together
                           overview.ts                                removed in task 9
packages/runner/src/       effects.ts pages.ts prompts.ts runner.ts   changed
                           logs/milestone-1-*.jsonl                   new: recorded logs
packages/server/src/       server.ts                                  changed
packages/web/public/       index.html app.js style.css                rewritten
                           decision.js                                new: rules of the buttons, no document
packages/web/test/         decision.test.js                           new
packages/cli/src/          main.ts client.ts config.ts serve.ts       changed
                           text.ts                                    new: the dashboard as text
                           run-data.ts  delete.ts                     new: another project, deleting
adapters/workspace-git/src/project.ts                                 new: id, mark, backup, branches
adapters/harness-fake/     index.ts                                   changed: `when`
examples/notes/            script.ts  files-in-a-file/service/...     changed, new
docs/terms.md                                                         new
```

---

# Session 1

### Task 1: Recorded logs of milestone 1

**Files:** Create `packages/runner/src/logs/milestone-1-complete.jsonl`, `milestone-1-waiting.jsonl`, `milestone-1-one-answer.jsonl`, `packages/runner/src/milestone-1.test.ts`. Modify `packages/runner/src/{memory,runner.test}.ts`.

**Interfaces:**
- Produces: `milestone1Log(name: "complete" | "waiting" | "one-answer"): Event[]`, exported from `packages/runner/src/memory.ts`. It reads the file and parses each line with `EventSchema`. `runnerFor` moves from `runner.test.ts` to the same file.

No code changes before the logs are recorded.

- [ ] **Step 1: Record three runs of the example** with the code as it is. For each: a new repository in a temporary folder with one empty commit, `MAKET_HOME` in the same temporary folder, `NOTES_DELAY_MS=0`, `serve --port 0 --fake examples/notes/script.ts`, then `change` with `examples/notes/request.md`. Wait until `status` shows `approval:structure`.
  - `waiting`: stop here.
  - `one-answer`: `answer <project> question:storage "In memory for now"`, then stop.
  - `complete`: the same answer, then `answer <project> approval:structure approve`. Wait until `status` says that the change is complete.

  Stop `serve` by its process id, and copy `log.jsonl` to the file of the log.
- [ ] **Step 2: Remove local paths.** Replace the path of the temporary folder, in both of its forms (`/var/...` and `/private/var/...`), with `/tmp/maket`. Check: `grep -cE "/Users/|/private/|/var/folders|$(id -un)" packages/runner/src/logs/*.jsonl` prints 0 for each file.
- [ ] **Step 3: Write the tests**

```ts
test("the recorded logs of milestone 1 open", async () => {
  for (const [name, phase, answers] of [["complete", "closed", null], ["waiting", "waiting-for-owner", [null, null]], ["one-answer", "waiting-for-owner", ["In memory for now", null]]] as const) {
    const runner = runnerFor(memory({ log: milestone1Log(name) }));
    await runner.start();
    await runner.idle();
    assert.equal(runner.snapshot().change?.phase, phase, name);
    if (answers !== null) assert.deepEqual(runner.snapshot().items.map((i) => i.answer), answers, name);
    await runner.stop();
  }
});
test("a waiting run of milestone 1 continues after its answers", async () => {
  const m = memory({ log: milestone1Log("one-answer") });
  const runner = runnerFor(m);
  await runner.start();
  assert.deepEqual(await runner.send({ kind: "item-answered", item: "approval:structure", answer: "approve", by: "owner" }), { ok: true });
  await runner.idle();
  assert.equal(runner.snapshot().change?.phase, "closed");
});
```

- [ ] **Step 4: Run** `node --test packages/runner/src/milestone-1.test.ts`. Expected: PASS at once, because the code is still that of milestone 1. These tests protect the next tasks.
- [ ] **Step 5: Commit** `test: recorded logs of milestone 1`

---

### Task 2: One decision with all answers

**Files:** Modify `packages/contracts/src/events.ts`, `packages/engine/src/{state,decide,snapshot,run}.ts`, `packages/attention/src/index.ts`, `packages/runner/src/effects.ts`. Test: `decide.test.ts`, `properties.test.ts`, attention `index.test.ts`, `runner.test.ts`, `milestone-1.test.ts`.

**Interfaces:**
- Consumes: `milestone1Log`.
- Produces, in `@maket/contracts`:

```ts
// a third kind of Command
{ kind: "decision-sent"; proposal: number; answers: Record<string, string>; verdict: "approved" | "changes-requested" | null; text: string | null; by: string }
// answers: id of the question, without "question:" -> choice

export type OwnerDecision = {
  proposal: number;
  answers: { question: string; text: string; choice: string; isRecommended: boolean }[];
  open: string[];                      // questions without an answer
  verdict: "approved" | "changes-requested" | null;
  text: string | null;
  hadApproval: boolean;                // an approval waited for this proposal
};
// new optional fields of Item and NewItem: effects?: string[]; kept?: string; again?: string
// new fields of Snapshot: round: number; decisions: OwnerDecision[];
//   proposal: { number: number; changes: StructuralChange[]; items: string[] } | null
```

- Produces, in `@maket/attention`: `itemsBeforeRun(questions: Question[], changes: StructuralChange[], decisions?: OwnerDecision[]): NewItem[]`.
- Produces, as test helpers: `decision(proposal: number, o?: { answers?; verdict?; text? }): Command` in `packages/engine/src/run.ts`, with `{}`, `null` and `null` when left out, and the same function as `decide` in `packages/runner/src/memory.ts`. There also `waiting(m: Memory): Promise<Runner>`, which starts a runner, sends the request and waits until the runner is idle.

**Rules**
- The number of a proposal is `State.round`. A repaired attempt keeps the number.
- `State.proposal` gets the field `number`. The latest valid proposal stays in the state while the next one is written. `State.decisions` holds the decisions of the active request.
- A proposal waits while an item in `proposal.items` has no answer. An accepted decision answers all of them, the approval with `approve`.
- When the phase becomes `shaping`, items of the kinds `question` and `approval` leave the list. Their answers are in `decisions`.
- A decision leads to a new round when it requests changes, or when an answer is not the recommended one. Otherwise the proposal is accepted.
- The notes of the next proposal are, for each decision: `Proposal 1, question: <text>\nAnswer: <choice>` for each answer, and `Proposal 1, requested changes: <text>`. Then the problems of the last attempt. They replace `answersSoFar`.
- `item-answered` keeps its rules, because old logs contain it. When the last open item of a proposal gets its answer this way, `apply` also adds an `OwnerDecision`: `approve` is `approved`, `change it` is `changes-requested` with `text: null`.

- [ ] **Step 1: Write the failing tests of the engine** (`asks` and `question` exist in `decide.test.ts`)

```ts
const decided = (o: Parameters<typeof decision>[1], n = 1): Played => step(play(asks), decision(n, o));

test("a decision that approves with the recommended answer commits the proposal, and is kept", () => {
  const p = decided({ answers: { storage: "In memory" }, verdict: "approved" });
  assert.deepEqual(pending(p.state).map((e) => e.id), ["commit-proposal:1:1"]);
  assert.deepEqual(snapshot(p.state).decisions, [{
    proposal: 1, open: [], verdict: "approved", text: null, hadApproval: true,
    answers: [{ question: "storage", text: "Where should notes be stored?", choice: "In memory", isRecommended: true }],
  }]);
});
test("another answer starts the next proposal and tells the agent", () => {
  const p = decided({ answers: { storage: "In a file" } });
  assert.deepEqual(pending(p.state).map((e) => e.id), ["shape:2:1"]);
  assert.deepEqual(notesOf(p, "shape:2:1"), ["Proposal 1, question: Where should notes be stored?\nAnswer: In a file"]);
  assert.equal(snapshot(p.state).round, 2);
  assert.deepEqual(snapshot(p.state).items, []);
});
test("requested changes start the next proposal, also with an open question", () => {
  const p = decided({ verdict: "changes-requested", text: "Use one part." });
  assert.deepEqual(notesOf(p, "shape:2:1"), ["Proposal 1, requested changes: Use one part."]);
  assert.deepEqual(snapshot(p.state).decisions[0]!.open, ["storage"]);
});
test("a wrong decision is refused with a reason, and changes nothing", () => {
  const memoryAnswer = { storage: "In memory" };
  const cases: [number, Parameters<typeof decision>[1], RegExp][] = [
    [2, { answers: memoryAnswer, verdict: "approved" }, /Proposal 2 does not wait for a decision\. Proposal 1 does\./],
    [1, { answers: { ...memoryAnswer, other: "yes" }, verdict: "approved" }, /asks no question other/],
    [1, { answers: { storage: "On paper" } }, /"On paper".*In memory, In a file/],
    [1, { verdict: "approved" }, /question storage has no answer/],
    [1, { answers: { storage: "In a file" }, verdict: "approved" }, /written for the answer "In memory"/],
    [1, { answers: memoryAnswer, verdict: "changes-requested", text: " \n" }, /what should change/],
    [1, { answers: memoryAnswer }, /approve the proposal, or request changes/],
  ];
  for (const [n, o, reason] of cases) {
    const p = decided(o, n);
    assert.match(refusals(p)[0] ?? "", reason);
    assert.deepEqual([phase(p), snapshot(p.state).decisions, pending(p.state)], ["waiting-for-owner", [], []]);
  }
});
test("no proposal waits: a decision is refused", () => {
  for (const p of [start, step(start, request), play(happy)]) assert.match(refusals(step(p, decision(1, { verdict: "approved" })))[0]!, /No proposal waits for a decision/);
});
```

  Add to `properties.test.ts`: the random owner also sends decisions, valid and not valid. The existing properties hold.
- [ ] **Step 2: Write the failing tests of attention**

```ts
const before = (o: Partial<OwnerDecision>): OwnerDecision => ({ proposal: 1, answers: [], open: [], verdict: null, text: null, hadApproval: false, ...o });
const answered = (choice: string, text = storageQuestion.text): OwnerDecision => before({ answers: [{ question: "storage", text, choice, isRecommended: false }] });

test("a question that has an answer is not asked again", () => {
  const [item] = itemsBeforeRun([storageQuestion], [], [answered("In a file"), before({ proposal: 2 })]);
  assert.deepEqual([item!.kept, item!.blocks, item!.again], ["In a file", false, undefined]);
});
test("a question is asked again when it changed, lost the choice or was left open, and says why", () => {
  for (const [d, why] of [
    [answered("In a file", "Where are notes stored?"), /changed since you answered/], [answered("In a cloud"), /"In a cloud" is no longer one of the choices/], [before({ open: ["storage"] }), /did not answer it for proposal 1/],
  ] as const) {
    const [item] = itemsBeforeRun([storageQuestion], [], [d]);
    assert.equal(item!.blocks, true);
    assert.match(item!.again!, why);
  }
});
test("a proposal that was sent back always needs an approval", () => {
  for (const d of [before({ verdict: "changes-requested", text: "No" }), before({ hadApproval: true })]) {
    const items = itemsBeforeRun([], [], [d, before({ proposal: 2 })]);
    assert.deepEqual(items.map((i) => i.id), ["approval:structure"]);
    assert.match(items[0]!.text, /structure does not change/);
  }
  assert.deepEqual(itemsBeforeRun([], [], [answered("In a file")]), []);
});
```

- [ ] **Step 3: Write the failing tests of the runner**

```ts
test("a proposal that was sent back is not built without an approval, also when the structure stays the same", async () => {
  const [page, title] = ["parts/service/part.md", "Notes service"];
  const text = notesFiles[page]!;
  const onlyWords: ShapeResult = { files: [{ path: "features/notes/add.md", text: notesFiles["features/notes/add.md"]!.replace("saves nothing", "keeps nothing") }], questions: [] };
  const newPart: ShapeResult = { files: [{ path: "parts/docs/part.md", text: text.replaceAll("service", "docs").replace(title, "Docs") }], questions: [] };
  const m = memory({ main: notesFiles, answer: answers({ "shape:1:1": newPart, "shape:2:1": onlyWords }) });
  const runner = await waiting(m);                       // starts, sends the request, waits until idle
  await runner.send(decide(1, { verdict: "changes-requested", text: "No new part." }));
  await runner.idle();
  assert.equal(phase(runner), "waiting-for-owner");
  assert.deepEqual(runner.snapshot().proposal, { number: 2, changes: [], items: ["approval:structure"] });
  assert.ok(!m.calls.includes("commitDescription"));
});
```

  In `milestone-1.test.ts`: the logs `waiting` and `one-answer` complete after `decision-sent` for proposal 1 with `{ storage: "In memory for now" }` and `approved`. For `one-answer`, a decision without `answers` is refused, because a decision is complete in itself.
- [ ] **Step 4: Run** `node --test "packages/{engine,attention,runner}/**/*.test.ts"`. Expected: FAIL, `decision-sent` is not known.
- [ ] **Step 5: Implement.** `effects.ts` passes `s.state().decisions` to `itemsBeforeRun`. `item-queued` sets `answer` to `kept`. `proposal.items` holds only blocking items. Adapt the existing tests that read the notes of `shape:2:1` to the new form of the notes.
- [ ] **Step 6: Run** the three checks. Expected: PASS.
- [ ] **Step 7: Commit** `feat: one decision with all answers`

---

### Task 3: What the agent receives and returns

**Files:** Modify `packages/contracts/src/{sessions,tasks,events}.ts`, `packages/engine/src/{state,decide}.ts`, `packages/attention/src/index.ts`, `packages/runner/src/{effects,pages,prompts}.ts`, `adapters/harness-fake/src/index.ts`. Test: beside them.

**Interfaces:**
- Produces, all as optional fields: `Question.effects?: string[]` (one for each option, in the same order), `StandIn.title?: string`, `StandIn.effect?: string`, `BuildResult.replaced?: string[]` (ids of temporary solutions), the same field on the fact `task-verified`, and `stopped?: Stopped` on `phase-changed`, with `Stopped = { step: "proposal" | "description" | "plan"; problems: string[] }`. `Snapshot.stopped: Stopped | null`. `Snapshot.tasks[]` gets `needs: string[]`.
- Produces: `FakeStep.when?: string`. A step with `when` fits only when the prompt contains this text. The first step that fits is played.
- Produces: `shapePrompt({ request, files, notes, latest }: { request: string; files: Files; notes: string[]; latest: ShapeResult | null }): string`.

**Rules**
- New results are checked. A problem goes back to the agent: a choice without an effect; a temporary solution without a title or an effect; a `replaced` id that is not in use; an id that is both new and replaced.
- When a task is merged, the temporary solutions that it replaced leave `standIns` and the items.
- The owner sees no id of an effect. `nameOf(e: Effect): string` in `state.ts` gives, for example, `Proposal, attempt 2`, `Plan, attempt 1`, `Task cli-notes, attempt 3`, `Review 1 of service-notes`. It is used as `where` for every failure of an effect.
- The texts of items and notifications use the terms: `Maket waits for your decision on proposal 2.`, `The request is complete. The result is in the main branch.`, `The task "X" failed 3 times. Maket does not try it again.`, `The request has stopped, because the agent could not write a valid proposal in 3 attempts.` For a temporary solution, in both places that have the rule: `Temporary solution: <title>. To replace it: <todo>`, and without a title `Temporary solution: used instead of <insteadOf>. To replace it: <todo>`.

**The prompt for a proposal** gets the section `## The latest proposal` with its pages, when there is one, and these lines under "What to return":
- `Write the proposal for the answers of the owner. Where a question is open, write it for the answer that you recommend. A later answer replaces an earlier one.`
- `The latest proposal is not part of the description yet. Return every page that differs from the description now, not only what differs from the latest proposal.`
- `Each option of a question has an effect in \`effects\`, in the same order: one sentence that says what the person gets or loses.`

**The prompt for a task** gets the list of temporary solutions in use (id, title, todo), when there are some, and says that `replaced` holds the ids that the task makes unnecessary, and that a new one has a title and an effect.

- [ ] **Step 1: Write the failing tests**

```ts
test("the next proposal gets the text of the owner unchanged, and the pages of the latest proposal", async () => {
  const wish = "Keep notes for one year.\nUse \"$HOME\" and `backticks`, <b>not</b> tags.";
  const m = memory();
  const runner = await waiting(m);
  await runner.send(decide(1, { verdict: "changes-requested", text: wish }));
  await runner.idle();
  const prompt = m.requests.find((r) => r.id === "shape:2:1")!.prompt;
  for (const part of [wish, "## The latest proposal", "### parts/service/part.md", "There is no description yet"]) assert.ok(prompt.includes(part), part);
  assert.ok(!m.requests.find((r) => r.id === "shape:1:1")!.prompt.includes("## The latest proposal"));
});
```

  More tests, each with these assertions:
  - `a choice without an effect goes back to the agent`: a question with 2 options and `effects: ["Fast"]` gives the problem `The choice "<second option>" has no effect` in the notes of `shape:1:2`.
  - `a temporary solution needs a title and an effect`, and `a task can replace only a temporary solution that is in use`: the fact `task-verified` is not ok, and its problems match `/no title/`, `/no effect/`, `/other is not in use/`.
  - Engine, `a temporary solution leaves the list when a later request replaces it`: after the second request `snapshot.standIns` and the items of the kind `stand-in` are empty. A task that is not merged removes nothing.
  - Engine, `a request that stops says where and why`: for each of the three steps, `snapshot.stopped` equals `{ step, problems }`, and no problem matches `/shape|:\d/`.
  - Fake harness, `a step can depend on the prompt`: with the steps `[{ ..., when: "Answer: In a file", result: 1 }, { ..., result: 2 }]`, the prompt decides which result comes.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The script of the example has no effects yet, so give its question `effects` and its temporary solution `title` and `effect` now, with the texts of the mock-up.
- [ ] **Step 4: Run** the three checks. Expected: PASS, also for the recorded logs.
- [ ] **Step 5: Commit** `feat: effects, replaced temporary solutions and the latest proposal for the agent`

---

### Task 4: The layout of the diagram

**Files:** Create `packages/views/src/layout.ts`, `packages/views/src/layout.test.ts`.

**Interfaces:**
- Produces:

```ts
export type LayoutInput = { boxes: { id: string; rows: string[] }[]; arrows: { user: string; provider: string; row: string | null }[] };
export type Layout = {
  width: number; height: number; crossings: number;
  boxes: { id: string; x: number; y: number; width: number; height: number; rows: { id: string; y: number }[] }[];   // y of a row: its middle, in the picture
  lines: { user: string; provider: string; row: string | null; path: string; head: string; end: [number, number] }[];
};
export const layout: (i: LayoutInput) => Layout;
export const MAX_TRIES = 600;
```

  `row: null` is an arrow to the middle of a box without rows, which is an external system.

**Start from the function `layout` in the mock-up** (from `const W = 184` to `const layouts`), with its sizes. Move it to TypeScript without changing how it places boxes and draws lines. No boxes gives width 0 and height 0. Replace the search, from `let best = score()` to the end of the loop, with this one. `permutations` is that of the mock-up, `swaps` gives every list in which two entries have changed places, and `Node` is a box or a lane.

```ts
  let tries = 0;
  const attempt = (): number => { tries += 1; return score(); };
  const neighbours = (n: Node, side: 0 | 1): Node[] => segments.filter((s) => s[1 - side] === n).map((s) => s[side]);
  /** Sorts a column by the mean place of its neighbours on one side. */
  const sortBy = (i: number, side: 0 | 1): void => {
    const at = new Map(columns.flatMap((c) => c.map((n, k): [Node, number] => [n, k])));
    const wish = new Map(columns[i]!.map((n): [Node, number] => {
      const near = neighbours(n, side).map((m) => at.get(m)!);
      return [n, near.length === 0 ? at.get(n)! : near.reduce((a, b) => a + b, 0) / near.length];
    }));
    columns[i] = [...columns[i]!].sort((a, b) => wish.get(a)! - wish.get(b)!);
  };
  let best = attempt();
  let kept = columns.map((c) => [...c]);
  const keepIfBetter = (): boolean => {
    const s = attempt();
    if (s >= best - 0.5) return false;
    [best, kept] = [s, columns.map((c) => [...c])];
    return true;
  };
  const restore = (): void => kept.forEach((c, i) => { columns[i] = [...c]; });

  for (let sweep = 0; sweep < 6; sweep += 1) {
    for (let i = 1; i < columns.length; i += 1) sortBy(i, 0);
    for (let i = columns.length - 2; i >= 0; i -= 1) sortBy(i, 1);
    keepIfBetter();
  }
  restore();
  for (let better = true; better && tries < MAX_TRIES;) {
    better = false;
    for (let i = 0; i < columns.length; i += 1) {
      for (const order of columns[i]!.length <= 4 ? permutations(columns[i]!) : swaps(columns[i]!)) {
        if (tries >= MAX_TRIES) break;
        columns[i] = order;
        if (keepIfBetter()) better = true;
      }
      restore();
    }
  }
```

- [ ] **Step 1: Write the failing tests.** Fixtures: `notes`, the 2 parts and 1 contract of the example; `rental`, the 8 parts and 10 contracts of `SYSTEMS.large` in the mock-up; `large`, 30 parts in columns of 3, 6, 12, 6 and 3, where part `k` of a column provides one contract that is used by part `7k mod n` of the column before it, and, when `k` is a multiple of 3, also by part `(5k + 1) mod n`; `circle`, where a uses b, b uses c and c uses a.

```ts
test("no two boxes overlap, and every arrow ends at its row", () => {
  for (const [name, i] of Object.entries({ notes, rental, large, circle })) {
    const l = layout(i);
    assert.deepEqual(overlaps(l), [], name);
    for (const line of l.lines) {
      const box = l.boxes.find((b) => b.id === line.provider)!;
      const y = line.row === null ? box.y + box.height / 2 : box.rows.find((r) => r.id === line.row)!.y;
      assert.ok(Math.abs(line.end[0] - box.x) <= 2 && Math.abs(line.end[1] - y) < 0.01, `${name}: ${line.user} to ${line.provider}`);
    }
    assert.equal(l.lines.length, i.arrows.length);
  }
});
test("users stand to the left of what they use", () => { /* for notes and rental: x of the user < x of the provider, for every line */ });
test("8 parts with 10 contracts have at most one crossing", () => assert.ok(layout(rental).crossings <= 1));
test("30 parts, 12 of them in one column, are placed in less than half a second", () => {
  const from = performance.now();
  layout(large);
  assert.ok(performance.now() - from < 500);
});
test("the same input gives the same picture, and an empty system gives an empty one", () => {
  assert.deepEqual(layout(rental), layout(rental));
  assert.deepEqual(layout({ boxes: [], arrows: [] }), { width: 0, height: 0, crossings: 0, boxes: [], lines: [] });
});
```

- [ ] **Step 2: Run** `node --test packages/views/src/layout.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement.** Then run again. Expected: PASS.
- [ ] **Step 4: Commit** `feat: layout of the diagram`

---

### Task 5: The content of the Build Dashboard

**Files:** Create `packages/contracts/src/command-line.ts`, `packages/views/src/{status,structure,request,decision,dashboard}.ts` with tests. Modify `packages/contracts/src/views.ts`, `packages/views/src/{trace,index,fixture}.ts`, `packages/runner/src/{runner,pages}.ts`, `packages/server/src/server.ts` (only the call of `views()`), `maket/description/parts/local-service/contracts/part.md`.

**Interfaces:**
- Consumes: `layout`, `Snapshot`, `OwnerDecision`.
- Produces: `commandLine(...words: string[]): string` in `@maket/contracts`. A word that holds only `A-Z a-z 0-9 _ / . : = @ % + , -` stays as it is. Every other word stands between single quotes, and a single quote inside it becomes `'\''`. The page of `contracts` then says: "It holds no logic, except how a command is written for a shell."
- Produces: `Runner.views(): Promise<{ main: Result<Description>; shown: Result<Description>; required: string[] }>`. It replaces `description()`.

| Moment | `shown` | `required` |
|---|---|---|
| A proposal exists and is not committed, and the request has not stopped | main with the pages of the proposal | behaviours that are new or changed against main |
| Committed, not complete and not stopped | the description of the request | those of the fact `proposal-committed` |
| Otherwise | main | none |

- Produces: `dashboard(i: { main: Description | null; shown: Description; required: string[]; snapshot: Snapshot; isSimulated: boolean; notice: string | null; program: string; project: string }): Dashboard`, and in `@maket/contracts` `DashboardSchema` with

```ts
export type PartStatus = "No features" | "Planned" | "Building" | "No record" | "Temporary solution" | "Complete";
export type Mark = "New" | "Changed" | "Removed" | "No change";
export type Box = {
  id: string; title: string; isExternal: boolean;
  kind: PartStatus | Mark | "External system"; words: string;       // words: what the box shows below its title
  x: number; y: number; width: number; height: number;
  rows: { contract: string; title: string; mark: Mark | null; y: number }[];
  text: string;                                                     // below the diagram, when the box is selected
  features: { title: string; words: string }[];
  uses: { title: string; from: string }[]; provides: { title: string; to: string[] }[];
};
export type Dashboard = {
  title: string; purpose: string; simulated: string | null; notice: string | null;
  request: null | {
    id: string; title: string; text: string;                        // title: the first line
    steps: { name: "Proposal" | "Your decision" | "Plan" | "Build" | "Complete"; state: "done" | "current" | "next" | "not needed" | "stopped" }[];
    now: string; action: string;
    tasks: null | { complete: number; all: number; current: { title: string; attempt: number; attempts: number; reasons: string[] }[] };
    decided: { proposal: number; answers: { question: string; choice: string }[]; verdict: string | null; text: string | null }[];
    problems: string[];                                             // of the last attempt, when the request has stopped
  };
  decision: null | {
    proposal: number; count: number; reason: string | null;
    kept: { question: string; choice: string }[];
    questions: { id: string; text: string; again: string | null; selected: string | null; choices: { name: string; effect: string | null; isRecommended: boolean }[] }[];
    approval: null | { counts: string; decisions: { title: string; text: string }[]; breaks: { contract: string; users: string[] }[] };
  };
  retry: null | { text: string; reasons: string[]; wayOut: string | null };
  failed: { id: string; title: string; reasons: string[]; waiting: string[] }[];
  structure: { title: string; shows: "status" | "changes"; width: number; height: number; boxes: Box[]; lines: { user: string; provider: string; contract: string; mark: Mark | null; path: string; head: string }[] };
  temporary: { id: string; title: string; effect: string | null; parts: string[]; todo: string }[];
  commands: { request: string; deleteRunData: string };             // complete commands
};
```

**Status.** The behaviours of a feature in a part are those of the part and the end-to-end ones, as in `overview.ts`. While a proposal waits, `required` behaviours do not count as proven.

| A feature is | When (the first row that fits) |
|---|---|
| Complete, or Temporary solution when one concerns it | all its behaviours are proven |
| Building | one of its open behaviours is `required`, and one of its behaviours is proven or in an active task |
| Planned | one of its open behaviours is `required` |
| No record | otherwise |

The status of a part follows the table in section 3.3 of the design. `words` for Building is `Building, 1 of 2 features`. Both numbers leave out features with no record.

**Marks,** while an approval waits. The diagram holds the boxes of main and of the proposal together.

| Thing | New, Removed | Changed |
|---|---|---|
| Part | `part-added`, `part-removed` | its page or the page of a part inside it differs, or one of its behaviours is new, changed or removed |
| Contract | `contract-added`, `contract-removed` | `contract-changed` |

`words` of a part: `New, 2 features`, `Changed, 1 feature`, `Changed`, `Removed`, `No change`. The number counts features that are new or changed.

**External systems.** A contract without a producer is a box with its title, to the right of its users. A contract without a user gets a box with the title `External system` to the left of its producer. `words` is `External system`, or `New external system` when the proposal adds the contract. Contracts inside one top-level part are not drawn.

**Texts**

| Situation | `now` | `action` |
|---|---|---|
| `shaping` | `The agent writes proposal 2.` | `No action is required. You decide when the proposal is ready.` For a later proposal, the reason follows |
| A proposal waits | `Maket waits for your decision.` | `Action is required. Nothing is built before you decide.` |
| The proposal is accepted and not saved yet: `proposal.number` equals `round`, and none of its items is open | `Maket saves the proposal in the description.` | `No action is required.` |
| The end was refused | `Maket waits, because it could not finish the request.` | `Action is required.` |
| `planning` | `The agent divides the proposal into tasks.` | `No action is required.` |
| `building` | `Agents build the tasks. Maket runs the tests, and merges a task when all tests pass.` | `No action is required.` |
| `building`, nothing in work, a task failed | `The build stands still, because a task failed.` | `See "Failed tasks".` |
| `closing` | `Maket runs the tests across all parts, and updates the main branch.` | `No action is required.` |
| `closed` | `Complete. All tasks are built and tested, and the result is in the main branch.`, or without tasks `Complete. The proposal added no new behaviour, so nothing was built.` | `No action is required.` |
| `stopped` | `Stopped. The agent could not write a valid proposal in 3 attempts.` (or `a valid plan`, or `Maket could not save the description in 3 attempts.`) | `To try again, send a new request.` |

- **Reason of a later proposal:** `Proposal 2 replaces proposal 1. You answered “In a file”, so the agent wrote a new proposal.` or `Proposal 2 replaces proposal 1. You requested changes: “…”`. Several answers are joined with "and". Only answers that were not recommended are named.
- **Steps:** the current step is "Proposal" for `shaping`, "Your decision" while a proposal waits, "Plan" while Maket saves and for `planning`, "Build" for `building`, "Complete" for `closing`. For `closed`, all are done. "Your decision" is `not needed` when the request has no decision and its proposal was accepted. "Plan" and "Build" are `not needed` when a complete request has no tasks. A stopped request has `stopped` at "Proposal" for the step `proposal`, otherwise at "Plan". While the end is refused, "Complete" is `current`.
- **Counts:** `2 new parts, 1 new contract`, in the order new, changed, removed, for parts and contracts, then `1 changed decision`. Without a change: `The structure does not change. An approval is needed, because you sent an earlier proposal back.`
- **Title of the diagram:** `Structure`. While a later proposal is written: `Structure of proposal 1, which will be replaced`.
- **`retry.text`:** `The tests across all parts failed.` when a reason starts with `end to end: `, with `wayOut` `If they fail each time, the only way out in this version is to delete the run data.` Otherwise `The main branch could not be updated.` The reasons are the lines of the item after the first.
- **`simulated`:** `Simulated agent. A script returns prepared results. It does not react to your comments.`
- **`notice`** is passed on only while there is no request.
- **Without a description,** or with one that can't be read, the server passes an empty one whose title and purpose say so, as it does today.
- **An old temporary solution** without a title has the title `Used instead of <insteadOf>` and `effect: null`.
- **The trace** uses the terms: `The agent builds the task`, `Review 1 starts`, `The agent finished after 500 tokens`, `Wait until the agent is available`, `Merge into the branch of the request`. The texts of queued items come from their kind and not from the log, so that an old log shows the new words: `The task failed 3 times`, `Temporary solution: <title>`.

- [ ] **Step 1: Write the failing tests of the status** in `status.test.ts`, one row for each case. `standIn` concerns `notes.add/1`.

```ts
const all = ["notes.add/1", "notes.add/2", "notes.add/3", "notes.add/4", "notes.list/1", "notes.list/2"];
const rows: [string, Partial<Snapshot>, string[], string, string][] = [   // what, snapshot, required, words of cli, words of service
  ["nothing has started", {}, all, "Planned", "Planned"],
  ["one task is in work", { tasks: [task("a", ["notes.list/1"], "building")] }, all, "Planned", "Building, 0 of 2 features"],
  ["one feature is finished", { proven: ["notes.list/1"] }, all, "Planned", "Building, 1 of 2 features"],
  ["the run data was deleted", {}, [], "No record", "No record"],
  ["it was deleted, and a request changes one feature", {}, ["notes.list/1"], "No record", "Building, 0 of 1 feature"],
  ["a temporary solution is in use", { proven: all, standIns: [standIn] }, [], "Complete", "Temporary solution"],
  ["a proposal changes a proven behaviour", { proven: all, proposal: { number: 1, changes: [], items: [] } }, ["notes.list/2"], "Building, 1 of 2 features", "Complete"],
];
```

  The third and fifth row hold two decisions: a feature that is `Planned` beside a finished one makes the part `Building`, and a part in which the request builds something is `Building`, also when none of its features has started and another one has no record. A part without features has `No features`.
- [ ] **Step 2: Write the failing tests of the rest**
  - `command-line.test.ts`: for the words `a b`, `it's`, `$HOME`, `` `x` ``, `"q"`, `*`, an empty word and a line break, `sh -c "printf '%s\\n' <commandLine>"` prints the words unchanged.
  - `structure.test.ts`: the marks of a proposal that adds the part `docs`, removes the part `cli`, changes `notes-api` and one behaviour of `service`: `New, 0 features` is written `New`; `Removed`; `Changed, 1 feature`; the row `notes-api` is `Changed`. The removed part is in the diagram while the approval waits, and not when it is approved. A contract without a producer and one without users each have an external box and one line.
  - `request.test.ts`: `now`, `action` and the states of the five steps for each row of the table of texts.
  - `decision.test.ts`: reason, kept answers, `again`, effects, `selected` for a single answer of milestone 1, counts, changed decisions, broken contracts with the titles of their users in main, and `decision: null` when no proposal waits.
  - `dashboard.test.ts`: the result passes `DashboardSchema` for the recorded logs of milestone 1 (as snapshots in the test of the runner) and for each phase. A failed task names its reasons and the tasks that wait for it, also indirectly. HTML in a title stays unchanged. `commands.request` for the project `/tmp/my notes` is `node /opt/maket/main.ts request '/tmp/my notes' request.md`.
  - `runner.test.ts`: `views()` for each row of its table. This replaces the test of `description()`.
- [ ] **Step 3: Run.** Expected: FAIL.
- [ ] **Step 4: Implement.** The old `overview` stays until task 9, and the server gives it `(await runner.views()).shown`.
- [ ] **Step 5: Run** the three checks. Expected: PASS.
- [ ] **Step 6: Commit** `feat: the content of the Build Dashboard`

---

### Task 6: The API

**Files:** Modify `packages/server/src/server.ts`, `packages/server/src/server.test.ts`, `packages/cli/src/serve.ts`, `packages/contracts/src/local-api.test.ts`, `maket/description/contracts/local-api/{contract.md,schema.json,examples/*}`.

**Interfaces:**
- Consumes: `dashboard`, `Runner.views`, `decision-sent`.
- Produces: `ServerOptions` gets `isSimulated: boolean; notice: string | null; program: string; project: string`.
- Produces these addresses. The old ones stay until task 9.

| Request | Answer |
|---|---|
| `GET /api/dashboard` | `Dashboard` |
| `POST /api/requests` with `{ text }` | 200, 400, or 409 with the reason |
| `POST /api/decisions` with `{ proposal, answers, verdict, text }`, the fields of `decision-sent` | 200, 400, or 409 with the reason |
| `POST /api/retry` with `{}` | 200, or 409 `There is nothing to try again.` |

- `retry` answers the open item whose id starts with `close:` with `try again`.
- Texts of the server name no command `maket serve`. They say: `Open the address that the command serve printed in the terminal. It holds the token.`

- [ ] **Step 1: Write the failing tests**

```ts
test("a decision is accepted once, and a second one is refused with a reason", async () => {
  const s = await start();
  await requestChange(s);
  const body = { proposal: 1, answers: {}, verdict: "approved", text: null };
  assert.equal((await post(s.port, "/api/decisions", body)).status, 200);
  const second = await post(s.port, "/api/decisions", body);
  assert.equal(second.status, 409);
  assert.match(JSON.parse(second.text).reason, /No proposal waits for a decision/);
});
```

  Also: a body without `proposal`, with an unknown field, or with a number as an answer gives 400 and sends no command. The dashboard passes its schema before a request, while a proposal waits and at the end. `retry` gives 409 when nothing was refused, and continues a run whose end was refused. Each new POST address gives 403 for another `Origin`.
- [ ] **Step 2: Run.** Expected: FAIL with 404.
- [ ] **Step 3: Implement.** `local-api.test.ts` compares `schema.json` with `DashboardSchema`. Write `schema.json` from it, and make the examples `notes-waiting.json` and `notes-complete.json` from a run of the example. Delete `notes-closed.json`.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: addresses for the dashboard, requests and decisions`

---

# Session 2

### Task 7: The command line

**Files:** Create `packages/cli/src/text.ts`. Modify `packages/cli/src/{main,client,config,serve,project}.ts`, `adapters/workspace-git/src/index.ts`. Test: `main.test.ts`, `end-to-end.test.ts`, workspace `index.test.ts`.

**Interfaces:**
- Consumes: the addresses of task 6, `commandLine`.
- Produces: `dashboardText(d: Dashboard, command: (...words: string[]) => string): string` and `traceText` in `text.ts`. `command` puts `node`, the full path of `main.ts` and the name of the command before its words, and the full path of the project after it.
- Produces: `ProjectData.startFile`, a JSON file `{ script: string; port: number }` that `serve` writes. `script` is a full path.

| Command | Behaviour |
|---|---|
| `serve <project> --simulated-agent <script> [--port 4317]` | `--fake` still works. Prints `Open the Build Dashboard: <address>` |
| `request <project> <file>` | `change` still works. Then prints the complete `status` command |
| `status <project>` | `dashboardText` |
| `decide <project> --proposal <n> [--answer <question>=<choice>] [--approve \| --request-changes <text>]` | `--answer` can be repeated. Splits at the first `=`. Both of the last two options together are wrong use, exit code 2 |
| `retry <project>` | `POST /api/retry` |
| `trace`, `check` | As before |

- `answer` goes away. The list of commands starts with `node <full path of main.ts> <command>`.
- `status` prints, in this order, what the Build Dashboard shows. While a proposal waits, it prints a complete command for: approval or answer with all recommended choices; each other choice, with the recommended one for all other questions; `--request-changes 'Write here what should change.'`
- **Maket does not run:** with a start file, `Maket does not run for this project. Start it with:` and the complete command, with `--port` when it was not 4317. Without one: the command `serve` with the project, and the sentence `Add --simulated-agent and the path of a script.`
- **Main has commits that the request lacks** (`workspace-git`): the sentence, then three lines: `git -C <repository> switch maket/<request>`, `git -C <repository> merge main`, `git -C <repository> switch main`, each written with `commandLine`.

- [ ] **Step 1: Write the failing tests.** In `project.ts`, `maket()` fails when its output has an old word, so that every test of the command line checks the terms:

```ts
/** The words that section 2 of the design replaced. Names such as --fake, harness-fake and shape:2:1.md are allowed. */
export const OLD_WORDS = /(?<![\w/-])(shape|shaping|stand-ins?|needs you|last looked|set aside|fake|web page)(?![\w/-]|:\d)/i;
```

  Tests:
  - `every command in a message runs in a shell, also when the path of the project holds a space and a quote`: the project folder is `my "notes"`. Take the `status` command from the output of `request`, the `decide` commands from `status`, and the `serve` command from the message "does not run". Each runs with `sh -c` and gives the expected exit code. `serve` is stopped after it printed its address.
  - `status` before a request, while a proposal waits, and at the end: holds the heading `Action required (2)`, both choices with their effects, `Notes service`, `New, 2 features`, `Notes API`, and at the end `Temporary solutions (1)`.
  - `decide` with a wrong proposal number: exit code 1, and the reason of the engine.
  - `change` and `--fake` still work, and `answer` gives exit code 2.
  - The three git commands of a refused end, run one after the other, solve it, and `retry` completes the request.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** `end-to-end.test.ts` uses `/api/dashboard` and `/api/decisions`. Its helper `answerAll` becomes `decideAll(engine, dashboard)`, which approves with the recommended answers.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: commands with complete paths and the terms of the dashboard`

---

### Task 8: The example with two answers

**Files:** Modify `examples/notes/script.ts`, `examples/notes/files/e2e/notes.test.ts`. Create `examples/notes/files-in-a-file/service/{src/main.ts,src/store.ts,test/store.test.ts}`. Test: `packages/cli/src/end-to-end.test.ts`.

**Interfaces:**
- Consumes: `FakeStep.when`.
- Produces: the choices `In memory` and `In a file`, with the effects of the mock-up.

- The proposal for `In a file` adds the behaviour `notes.list/3` to `service`: `After a restart, the service still lists the notes that it saved before.` Everything else is equal.
- Steps with `when` stand before the others: the proposal with `Answer: In a file`, the plan and the build of `service-notes` with `[notes.list/3]`.
- The service for `In a file` is the one of `files` with these three files in place of its own. It writes the notes as JSON to the file that `NOTES_FILE` names, otherwise to `notes.json` in the current folder, with a new file and a rename. It has no temporary solution.
- The end-to-end test and `useNotes` set `NOTES_FILE` to a file in a temporary folder. The memory version ignores it.

- [ ] **Step 1: Write the failing tests**
  - `the answer "In a file" gives a second proposal, and notes that survive a restart`: send `{ storage: "In a file" }` without a verdict. Then `decision.proposal` is 2, `kept` is `[{ question: "Where should notes be stored?", choice: "In a file" }]`, `questions` is empty, and `reason` names `“In a file”`. Approve. At the end `temporary` is empty, all features are Complete, and after a restart of the service with the same `NOTES_FILE`, `notes list` prints both notes.
  - `after "Request changes" the example proposes the same again, and can still be approved`: `reason` holds the text, and the question says that it was not answered for proposal 1.
- [ ] **Step 2: Run.** Expected: FAIL, the second proposal asks the question again.
- [ ] **Step 3: Implement.** Then run the three checks. Expected: PASS.
- [ ] **Step 4: Commit** `feat: the example keeps notes in a file when the owner asks for it`

---

### Task 9: The Build Dashboard in the browser

**Files:** Rewrite `packages/web/public/{index.html,app.js,style.css}`. Create `packages/web/public/decision.js`, `packages/web/test/decision.test.js`. Modify `package.json` (the script `test` also runs `"packages/**/*.test.js"`), `maket/description/parts/web/part.md`. Remove `packages/views/src/overview.ts` and its test, `OverviewSchema`, `CellStatusSchema`, the addresses `overview`, `changes`, `items` and `looked`, and `viewer-looked` from `Runner.send`. The events `item-answered` and `viewer-looked` stay valid in the log, and `State.structure` and `State.lookedAt` stay for milestone 4.

**Interfaces:**
- Consumes: `Dashboard`, the addresses of task 6.
- Produces, in `decision.js`, which does not use `document` or `window`:

```js
/** The first button for this decision and these selected answers (question id -> choice). */
export const firstButton = (decision, answers) => ({ label, isActive, effect, notice, body });
/** What "Send" in the text field sends, or null when the text is empty. */
export const changesBody = (decision, answers, text) => ({ proposal, answers, verdict: "changes-requested", text });
```

| Situation (the first row that fits) | `label` | `effect` | `verdict` |
|---|---|---|---|
| A question has no answer | `Approve`, or `Send answer` without an approval. Not active | `Answer the question above first.`, or `Answer all questions above first.` | |
| An approval, all answers recommended or none asked | `Approve` | `Sends your answer and your approval. Maket then plans, builds and tests, and merges the result into the main branch.` Without a question: `Sends your approval. ...` | `approved` |
| An approval, one answer is another | `Send answer` | `The agent writes a new proposal. Nothing is built before you approve it.` | `null` |
| Only questions, all recommended | `Send answer` | `Sends your answer. Maket then plans, builds and tests, and merges the result into the main branch.` | `null` |
| Only questions, one is another | `Send answer` | `The agent writes a new proposal. Maket asks you again only if it changes the structure or has a new question.` | `null` |

With several questions the texts say "answers", also in the label. In the third row, `notice` is `This structure was proposed for the answer “In memory”. With “In a file”, the agent writes a new proposal, and you approve that one.` In every other row it is null.

**Behaviour of the page**
- Look, order and texts are those of the mock-up. The name stands in the line above the title, and the browser tab shows `<title> - Build Dashboard`. The order of sections is that of section 3 of the design. A section without content is not shown.
- `app.js` is a module (`<script type="module">`). Every text is written with `textContent`. Styles that depend on data are set through `element.style`, because the content policy refuses a `style` attribute.
- The selection and the text of "Request changes" are kept in `sessionStorage` under the id of the request and the number of the proposal. `selected` of the API fills it the first time. They are deleted when the server has accepted the decision.
- A section is drawn again only when its data differs from the data that it shows. A selection changes only the buttons and the marks. So the text field keeps its text, its cursor and the focus.
- After every POST the page loads the dashboard again. For 409 it shows the reason above the sections until the next successful action.
- The selected box of the diagram stays selected after a refresh, when it still exists. The diagram scrolls sideways when the window is too small. A title that is too long for its box is cut with "…" and shown completely below the diagram.
- The complete command for a request, with a Copy button, stands in the section "Request" when there is no request, when the request is complete and when it has stopped. A stopped request also shows its problems.
- "Failed tasks" shows for each task its reasons on demand and the tasks that wait, and the text: `Maket does not try a failed task again. In this version, the only way out is to delete the run data:` with the command and a Copy button.

- [ ] **Step 1: Write the failing tests** in `decision.test.js`: one test for each row of the table, with one and with two questions, that compares `label`, `isActive`, `effect` and `body`. `changesBody` keeps open questions out of `answers`, keeps the text unchanged, and gives null for a text of spaces.
- [ ] **Step 2: Run** `node --test "packages/web/**/*.test.js"`. Expected: FAIL.
- [ ] **Step 3: Implement** `decision.js`, then the page. The part page of `web` gets the title `Build Dashboard` and says what it shows.
- [ ] **Step 4: Check it in a browser,** with the example, at 1360 and 700 pixels width, in the light and the dark version. A headless Chrome with a small script outside the repository can do it. Compare pictures with the mock-up, and check that the console shows no error:
  1. Before a request; the first proposal; "In a file" and the second proposal; "Request changes"; the build; the end.
  2. Select an answer and write half a text. Send an event from the terminal with `request`, which is refused. The answer, the text, the cursor and the focus stay. Reload: the answer and the text stay.
  3. Open two tabs. Decide in one, then in the other. The second shows the reason and then the new state.
  4. Requested changes with `<img src=x onerror=alert(1)>` appear as text.
  5. The recorded log `one-answer`, copied to the run data of a new project: the answer is selected, and the choices have no effect text.
  6. `GET /api/dashboard` replaced by the 8 parts of the mock-up: the diagram looks like the third mock-up.
- [ ] **Step 5: Run** the three checks. Expected: PASS. `grep -rn "overview" packages --include=*.ts` finds nothing.
- [ ] **Step 6: Commit** `feat: the Build Dashboard`

---

### Task 10: Another project in the same folder

**Files:** Create `adapters/workspace-git/src/project.ts`, `packages/cli/src/run-data.ts`, tests beside them. Modify `adapters/workspace-git/src/index.ts`, `packages/cli/src/{config,serve}.ts`.

**Interfaces:**
- Produces, in `@maket/workspace-git`:

```ts
export type GitProject = {
  id(): Promise<string | null>;                          // git config --local maket.projectid
  setId(id: string): Promise<void>;
  hasAll(commits: string[]): Promise<boolean>;
  firstCommitAt(): Promise<number | null>;               // ms; the oldest root commit of main
  start(): Promise<string | null>;                       // refs/maket/start: the commit before the first request
  setStart(commit: string): Promise<void>;
  /** The commit before the first commit of Maket. A commit that Maket did not make is the answer itself. */
  before(commit: string): Promise<string | null>;
};
export const createGitProject: (repo: string) => GitProject;
```

- Produces, in `run-data.ts`: `openRunData(data: ProjectData, project: GitProject, events: Event[]): Promise<{ notice: string | null }>` and `startFromLog(events: Event[], project: GitProject): Promise<string | null>`. `ProjectData` gets `idFile` and `noticeFile`.

**Rules**
- `serve` takes the lock first. An engine that still runs for the old project keeps the folder.
- The folder holds another project when the run data has an id that differs from the id of the project, or the project has none. Run data with a log and without an id belongs to the project when every commit in the log exists (`proposal-committed`, `task-merged`, `change-closed`), and the first commit is not younger than the first event, compared in seconds.
- For another project, everything in the data folder except the lock moves to `<data folder>-old-<n>`, with the next free number. The notice is stored in `noticeFile`: `This folder holds another project than at the last start. Maket starts without run data. The old run data is in <folder>.` `serve` prints it and gives it to the server, until the log has a request.
- The id is written first to the project and then to the run data. A crash between the two is then read as run data without an id, and not as another project.
- `openChange` sets the mark to main when there is none. `openRunData` sets it from the log for a project of milestone 1, before a new request can set a wrong one. The first `proposal-committed` names the commit. `before` gives its parent when its subject starts with `Describe: `, otherwise the commit itself.

- [ ] **Step 1: Write the failing tests**

| Test | Must be true |
|---|---|
| A folder that was deleted and made again | After a complete run, the folder is deleted and made again with a new first commit. `serve` prints the notice, the dashboard shows it and no request, and the old log is in `...-old-1`. After a request the notice is gone |
| A second time | The next old run data is in `...-old-2` |
| Only `.git` was made again | The same |
| Run data of milestone 1 with its project (a run whose ids and mark are removed) | No notice. The run is there, and the mark names the commit `Start` |
| Run data of milestone 1 with another project, with commits in the log, and with a log that names none | The notice |
| A second request in a project of milestone 1 | The mark still names the commit `Start` |
| The first request changed no file | The mark names the commit that was main |
| Another project while the old engine still runs | `serve` is refused with the process id, and nothing moves |

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Then run the three checks. Expected: PASS.
- [ ] **Step 4: Commit** `feat: Maket notices another project in the same folder`

---

### Task 11: The command that deletes run data

**Files:** Create `packages/cli/src/delete.ts` with a test. Modify `adapters/workspace-git/src/project.ts`, `packages/cli/src/{main,config}.ts`.

**Interfaces:**
- Consumes: `GitProject`, `startFromLog`, `lockProject`.
- Produces, added to `GitProject`:

```ts
  /** Why main can't go back to this commit, or null. */
  refusal(commit: string): Promise<string | null>;
  /** The commits that leave main, how many of them a remote branch has, and the branch that keeps them. */
  leaving(commit: string): Promise<{ commits: number; pushed: number; backup: string }>;
  makeBackup(name: string): Promise<void>;
  moveMain(commit: string): Promise<void>;
  /** Deletes finished branches of requests and Maket's own refs, except the mark. Gives the branches that stay. */
  forgetRequests(): Promise<{ kept: string[] }>;
  forgetStart(): Promise<void>;
```

- Produces: `planDeletion(o: { project: string; env: Env; restoreMain: boolean }): Promise<{ ok: true; text: string; steps: { what: string; run(): Promise<string | null> }[] } | { ok: false; reason: string }>`. A step gives a line to print, or null.
- Produces: `Io` gets `ask: ((question: string) => Promise<string>) | null`, which is null when nobody can type. `projectData` also works for a folder that does not exist: it uses the real path of the folder above it.

**Steps, in this order.** Each can be repeated.

| | Step | Only when |
|---|---|---|
| 1 | Set the mark from the log | there is no mark, and `--restore-main` is not given |
| 2 | Make the backup branch `maket-backup-<n>` at main. A backup branch that is already there is used again | `--restore-main`, and main is not at the commit |
| 3 | Move main: `git reset --keep` when main is checked out, otherwise only the branch | the same |
| 4 | Delete the data folder and its `-old-<n>` folders | |
| 5 | Delete `maket/build` in the project | the project exists |
| 6 | Delete the branches `maket/<request>` whose commits are all in main or in a backup branch, and prune worktrees | the project exists |
| 7 | Remove the mark | `--restore-main` |

- **The text** is that of section 5.2 of the design. For commits that a remote branch has: `3 of them are also in a remote repository. They stay there.` Without run data: `There is no run data for this project.`
- **It refuses, and changes nothing,** when Maket runs for the project; when the name is typed wrong; without `--yes` when nobody can type. With `--restore-main` also when a file has changes that are not committed (it names the files), when an untracked or ignored file would be overwritten (it names the files), and when the project folder does not exist, or the commit is not known or not part of main.

- [ ] **Step 1: Write the failing tests**

| Test | Must be true |
|---|---|
| Run data only | Data folder, `-old-1`, `maket/build` and the branch of the request are gone. Main, the mark and the code stay. The next `serve` shows no request and `No record` for both parts, never `Planned` |
| `--restore-main`, then the example again in the same folder | Main is at `Start`, `maket-backup-1` holds the old main. The second run asks again, shows 2 new parts, and completes with 3 tasks on main |
| `--restore-main` after the run data was deleted before | Works, because of the mark |
| Commits of the owner after the request | They leave main and are in the backup branch |
| An interruption after each step: run the first k steps, then the whole command, for every k | The same end state, and only one backup branch |
| Each refusal | The reason, exit code 1, and `git for-each-ref`, the working copy and the data folder are as before |
| Another branch is checked out | Main moves, and the working copy is not touched |
| An untracked file has the name of a file in the first commit | Refused, and the file keeps its content |
| A branch `maket/x` with a commit that is nowhere else | It stays, and the output names it |
| The project folder is gone | The run data is deleted, exit code 0. With `--restore-main`: refused |
| The command that the dashboard shows, `commands.deleteRunData` | It runs in a shell |
| A path with a space; a wrong name typed; `--yes` | As described |

- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Then run the three checks. Expected: PASS.
- [ ] **Step 4: Commit** `feat: a command that deletes run data`

---

### Task 12: The texts

**Files:** Create `docs/terms.md`, `packages/cli/src/words.test.ts`. Modify `README.md`, `maket/description/**`, `docs/open-points.md`, `RUNBOOK.md`, and the line "Terms" in the main design, which then links to `docs/terms.md`.

- `docs/terms.md` holds the table and the words for status of section 2 of the design. The design keeps its copy.
- `maket/description/system.md` gets the text of section 7 of the design, word for word. The pages of the parts use the terms, also in their titles: `Simulated agent`, `Build Dashboard`. The ids of the parts and their folders stay.
- `README.md`: milestone 1b, the example with the new commands, one table of the steps with "Who acts", "What goes in" and "What comes out" for the example, how to start again with `delete-run-data --restore-main`, the table of commands, and where Maket keeps the id and the mark.
- `RUNBOOK.md`: part 3 with the new commands; the line of 6b.4 names `--restore-main`; parts 7 to 13 say "Build Dashboard", "temporary solution" and "request" where they say "page", "stand-in" and "change"; the table "Requirements that no milestone names yet" gets the field `repo` (3) and the limit of about 400 changed lines (4).
- `docs/open-points.md`: remove what this milestone solved, and add its limits. At least: "No record" stays until a request changes the feature; Maket believes an agent that says it replaced a temporary solution; a failed task has no other way out until milestone 4; drawing in the browser has no automatic test.

- [ ] **Step 1: Write the failing test** `the texts for people use the terms`: `OLD_WORDS` finds nothing in `README.md`, in every `.md` file of `maket/description` without its YAML header, and in the files of `packages/web/public`. Text between backticks is left out.
- [ ] **Step 2: Run** `node --test packages/cli/src/words.test.ts`. Expected: FAIL with the file and the word.
- [ ] **Step 3: Write the texts.** Run again. Expected: PASS. Then read for the other replaced words ("change" for a request, "session" for an agent), which are ordinary English in other places.
- [ ] **Step 4: Ask two new readers.** Each is a new agent that gets only what is named here. It may not open other files.
  - Reader 1 gets `system.md` and the eight questions of section 10 of the design.
  - Reader 2 gets a picture of the Build Dashboard with the first proposal, and answers: What am I asked? What happens when I press each button? Which parts are connected?

  Compare the answers with the design. For each wrong answer, change the text or the page and ask a new reader. Write the final answers into the summary for the owner.
- [ ] **Step 5: Do part 3 and the table of part 6b.4 of the runbook yourself,** with the commands exactly as they stand there, in a new folder under the temporary folder of the system. Remove it afterwards with the new command.
- [ ] **Step 6: Run** the three checks. Expected: PASS.
- [ ] **Step 7: Commit** `docs: terms, README, description and runbook for milestone 1b`

---

## When the milestone is complete

- The final review of the whole branch is done, and its findings are fixed.
- The owner tries the table in part 6b.4 of `RUNBOOK.md` and writes `docs/feedback/milestone-1b.md`.
- No project has to be converted. A project of milestone 1 opens, waiting runs continue, and `--fake` and `change` still work. A log that this version has written can't be opened with milestone 1.
