# Milestone 3a: Pages That People Can Read - Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task, one session of the table below at a time. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every feature, contract and part has a page on the Build Dashboard that a new reader understands, with a diagram where the steps are not simple, and a proposal shows every page that it changes before the owner approves it.

**Architecture:** The steps of a feature or contract are data in the header of its page. Pure code checks them, compares them with the version in main and calculates the picture, and the browser only draws it. A new role, the reader, sees only the changed pages and says what it does not understand. The engine asks for at most one rewrite, and never stops a request because of the reader.

**Tech Stack:** As before: TypeScript run directly by Node 22, pnpm workspaces, `node:test`, zod 4, yaml 2, ajv 8, and plain JavaScript in the browser. No new package and no new part.

**Spec:** `docs/superpowers/specs/2026-12-24-maket-design.md`, called "the design" below, sections 4.1, 4.2, 5, 6, 10 and 11. The approved mock-ups are `docs/superpowers/specs/2026-12-29-milestone-3-mockup.html`, called "the mock-ups". Open them in a browser before tasks 7 to 10.

## The three sessions

| Session | Tasks | At the end |
|---|---|---|
| 1 | 1 to 5 | Proposals are checked by code and by a reader. Nothing looks different yet |
| 2 | 6 to 9 | The new pages and diagrams are on the Build Dashboard, also in a proposal |
| 3 | 10 to 12 | Run health, the example, Maket's own pages, texts. Then the final review of the branch |

## For the owner

| Question of the runbook (part 6, step 2) | Answer |
|---|---|
| What can I do at the end? | Open a page for each feature, contract and part. See every changed page with its diagram before you approve. See the run health. Do test S5 with the other engineer |
| Which requirement moved to a later milestone? | None. The conversation, the source document and the guide are 3b, as you decided |
| How much may a real run spend? | 3 dollars in task 1, and nothing in the other tasks. In your own runs, each proposal costs a little more, because of the reader. Task 1 measures how much |
| Does a part or a contract change? | No new part. The contract `local-api` gets an address for pages, and more content. The port `Harness` gets the role `read` |

**Your decisions of 2026-12-29** are in `docs/superpowers/plans/2026-12-29-milestone-3.md` and in the design.

**Decisions of this plan,** open to correction:

1. **Every step has a short id,** so that code can say which step is new, changed or removed. When a sequence goes back to an earlier step, code writes the number of that step. It can't become wrong when a step is added.
2. **The proposal shows every change of a page,** also a small one, such as another test command of a part.
3. **`status` prints addresses with the token,** as `serve` does. Without it, the address would lead to a sign-in message after a restart of the browser.
4. **The default rules** are in the template of the overview. The example does not get them, because its code was written without them.
5. **Each behaviour in Maket's own description names a test that exists.** A test checks this.
6. **Differences from the mock-ups:** arrows in a flow say only "Yes" or "No". The old text of a changed box stands below the diagram, because a box has space for two lines. The notice of the reader says "read only the changed pages", because one reader reads them all. Code chooses the order of the columns in a sequence.
7. **The overview gets a page too,** although the mock-ups do not show it. Test S5 needs it, and `status` needs an address when a proposal changes the overview. It shows the text of `system.md`, the rules and the decisions.
8. **Order:** diagrams are now task 7 and the content of the pages is task 8, because the pages need the diagrams.

**List 1** (requirements that are not built yet) and **list 2** (feedback, answers and open points) are in `docs/superpowers/plans/2026-12-29-milestone-3.md`. They have not changed. Its task numbers 7 and 8 have changed places here.

## Global Constraints

- TypeScript on Node 22.18 or later, only syntax that Node can strip. Relative imports end in `.ts`.
- Pure modules (`description`, `planning`, `attention`, `engine`, `views`) import no `node:*` module except `node:path/posix`, and read no clock, file, environment variable or random number.
- Modules depend on `@maket/contracts` and never on each other. Only `runner`, `server` and `cli` connect modules. When a package gets a new import, its `package.json` and its page in `maket/description` change in the same task.
- No new package, neither at run time nor for tests.
- **No automatic test starts a real agent.** Only task 1 starts one, by hand, for at most 3 dollars.
- **Only `adapters/harness-claude-code`, `packages/cli/src/serve.ts` and `packages/cli/src/project.ts` may name Claude Code or Anthropic,** in code, texts and tests. `README.md`, `RUNBOOK.md` and `docs` may name it.
- Never use `--dangerously-skip-permissions`, `--permission-mode bypassPermissions` or `--bare`.
- The browser writes text only with `textContent`, never HTML. No `style` attribute: use `element.style`. Files in `packages/web/public` have flat names with letters, digits, `_` and `-`.
- Every new field in a page header and in an event is optional (`exactOptional` in the schema). Descriptions and logs of milestones 1, 1b and 2 stay valid. Names in the code and in the log do not change.
- Text for people uses the terms of `docs/terms.md`, plain words and full sentences, no idioms and no em dashes. "Page" means only a page of the description, so the text says "run health", and not "health page".
- **This repository is public.** No name of a person, a private product, an organisation or an account, no email address and no path of a home folder, in a file or a commit message. This counts for recorded output too.
- Work in this directory on the branch `milestone-3a`, without a worktree. Commit after every task with the git identity that is already set. Do not push or merge. Maket never pushes.
- After every task these three are green: `pnpm test`, `pnpm types`, `node packages/cli/src/main.ts check .`
- When `DashboardSchema` or another schema of the local API changes, write `maket/description/contracts/local-api/schema.json` and the examples again in the same task.

## Review Focus

1. **A proposal changes something that is neither a behaviour nor a step,** such as the test command of a part, or only the order of the steps. The owner sees it before approving. (Tasks 7, 8)
2. **The rewrite after the reader check fails until no attempt is left.** The request goes on with the earlier proposal, which was valid, and does not stop. (Task 5)
3. **A project from milestone 2 has long pages, unknown files and broken links.** A request that does not touch them is not stopped, and `check` still ends with exit code 0. (Task 3)
4. **A page contains HTML, or a link that begins with `javascript:`.** The browser shows it as text, and there is no link. (Task 6)
5. **The browser shows a page that a new proposal or a merge removes, or the address has a wrong id.** It says so and links back to the Build Dashboard. (Tasks 8, 9)

## Facts

| Fact | Known from |
|---|---|
| `--tools ""` makes no built-in tool available | `claude --help`. **Not known:** whether `--json-schema` still gives a result then. Task 1 |
| The owner marked four places in the overview of milestone 1, `git show 5d73ed2:maket/description/system.md`: "a scripted fake in place of a real agent", the unexplained word "Shape", "A session proposes a change of the description, and asks its questions.", and "A session proposes tasks. Code checks them." | `docs/feedback/milestone-1.md` |
| The rules of the flow layout in task 7 give a readable picture for 9 to 11 steps with three loops | Tried with two flows of Maket |
| `layout()` draws the 16 modules of Maket with 36 lines and 9 crossings. Without `contracts`, which all others use, it is 21 lines and 1 crossing. The 11 lines that leave `cli` then start above and below its box, because the box is too low | Tried. Task 7 solves both |
| `system.md` of Maket has 714 words below the header. All other pages have fewer than 400 | Counted |

**When a result of task 1 contradicts this plan, stop and tell the owner before task 2.**

## Files

```text
packages/contracts/src/            description.ts sessions.ts events.ts views.ts      changed
packages/description/src/          parse.ts check.ts                                  changed
                                   steps.ts     new: why steps can't be drawn
                                   form.ts      new: the form check
packages/engine/src/               state.ts decide.ts snapshot.ts                     changed
packages/planning/src/context.ts   changed
packages/runner/src/               pages.ts prompts.ts effects.ts runner.ts           changed
                                   templates.ts new: page templates and instructions
                                   reader.ts    new: what the reader sees, and its questions
packages/views/src/                dashboard.ts decision.ts request.ts status.ts structure.ts layout.ts health.ts time.ts   changed
                                   text.ts      new: Markdown -> plain data
                                   steps.ts     new: which steps are new, changed, moved or removed
                                   sequence.ts  new    flow.ts  new    modules.ts  new
                                   page.ts      new: the content of one page
                                   changes.ts   new: what a proposal changes on each page
packages/server/src/server.ts      changed
packages/web/public/               app.js words.js style.css index.html               changed
                                   nodes.js diagrams.js pages.js route.js             new
packages/cli/src/                  main.ts text.ts check.ts serve.ts settings.ts      changed
adapters/harness-claude-code/      src/arguments.ts src/real.ts changed, experiments/reader.ts new
adapters/harness-fake/src/index.ts, examples/notes/script.ts                          changed
docs/experiments/reader.md         new: the results of task 1
```

---

# Session 1

### Task 1: Experiment: does a reader find what a person marked?

**Files:** Create `adapters/harness-claude-code/experiments/reader.ts`, `docs/experiments/reader.md`. Modify `docs/experiments/claude-code.md`.

**Interfaces:**
- Produces: `docs/experiments/reader.md` with the final prompt, the fixed questions for each kind of page, one line for each run, the cost of one reading, and the model that is recommended. Task 5 takes the prompt and the questions from there.

**The reader** gets no tools (`--tools ""`), the arguments of `argumentsFor`, and the result schema `ReadResult` of task 5. The prompt holds the pages as a person sees them, and these questions for each page:

| Page | Questions |
|---|---|
| Overview | What does the system do, and for whom? What happens from the start to the end, and who does each step? |
| Feature | Who uses this feature, and what do they get? What happens, step by step, and who does each step? What happens when something goes wrong? |
| Contract | What does the user of the contract send, and what comes back? What comes back when something wrong is sent? |
| Part | What does this part do? Which other parts does it work with? |

First version of the prompt: "You are an engineer. English is your second language. You have never seen this project. Read the pages below and answer the questions about each one, only from what the pages say. If the pages do not say it, the answer is null. Then list each sentence that you had to read twice or that uses a word nobody explained, copied exactly, and say what you did not understand. Do not list a sentence only because you would write it differently."

- [ ] **Step 1: Write `reader.ts`.** `node reader.ts <text> <model>` runs one reading and prints the result and the cost. Take the counting of the money from `run.ts`: at most 0.25 dollars for each start, no start above 2.5 dollars together. Keep the sum in the same temporary folder under another name.
- [ ] **Step 2: Check that `--tools ""` with `--json-schema` returns a result.** If not, use `--tools Read` in an empty folder, and write this down for task 5.
- [ ] **Step 3: Run each text three times with `haiku` and three times with `sonnet`:** `old`: the overview of milestone 1, from the command in "Facts", without the header but with title and purpose. `now`: `maket/description/system.md` of today. `good`: the features "Add a note" and "List all notes" with the text, steps and behaviours of the mock-ups.
- [ ] **Step 4: Judge.** The reader is good enough when one of the models does both:
  - `old`: it finds at least 3 of the 4 marked places in at least 2 of 3 runs. A place counts when its sentence is listed, or when a question about it has the answer null.
  - `good`: it reports at most 1 thing for each run.

  You may change the prompt at most three times. Write down each version. If no version is good enough, stop and tell the owner.
- [ ] **Step 5: Run the two sessions that milestone 2 left out:** in `real.ts`, the test "a model that does not exist waits for a person", and the scenario "fails" of the conformance suite. Use `node --test --test-name-pattern`. Write the result in `docs/experiments/claude-code.md`.
- [ ] **Step 6: Write the results.** Check that `grep -rniE "/Users/|/private/|/var/folders|$(id -un)" docs/experiments` prints nothing.
- [ ] **Step 7: Commit** `docs: a reader that sees only a page finds what a person marked`, or what is true instead.

---

### Task 2: Steps, `repo`, `about` and the project's own words

**Files:** Modify `packages/contracts/src/description.ts`, `packages/description/src/{parse,check,index}.ts`, `packages/planning/src/context.ts`, `packages/server/src/server.ts` (`noPages`), test fixtures that write a `Description` as data. Create `packages/description/src/steps.ts`, `packages/runner/src/logs/milestone-2-{waiting,building,complete}.jsonl`. Test: `packages/description/src/{steps,parse,check}.test.ts`, `packages/planning/src/context.test.ts`, `packages/runner/src/milestone-1.test.ts`.

**Interfaces:**
- Produces, in `@maket/contracts`:

```ts
/** `from` acts, and `to` receives. When both are the same, it acts alone. `back` leads to an earlier step instead. */
export type SequenceStep = { id: string; text: string; from?: string; to?: string; back?: string };
/** A step with `no` is a question. `yes` and `next` may be left out: they then lead to the following step of the list. */
export type FlowStep = { id: string; text: string; next?: string; yes?: string; no?: string; end?: "complete" | "failed" };
/** `outside` names who acts but is not a part of the project, such as "You". */
export type Steps = { diagram: "sequence"; outside: string[]; list: SequenceStep[] } | { diagram: "flow"; list: FlowStep[] };
export type Words = { own: { word: string; means: string }[]; preferred: { write: string; insteadOf: string[] }[] };
// FeaturePage and ContractPage get: steps?: Steps
// PartPage gets: repo?: string        DecisionPage gets: about?: string[]
// Description gets: words: Words      both lists are empty when words.yaml is missing
```
  Each has a zod schema with the same name and `Schema`. In the YAML, `insteadOf` is `instead_of`.
- Produces, in `@maket/description`:

```ts
/** Why these steps can't be drawn, one sentence for each reason. An empty list means that they can. */
export const checkSteps: (steps: Steps, parts: string[]) => string[];
```
- Produces: `milestone2Log(name: "waiting" | "building" | "complete"): Event[]` in `packages/runner/src/memory.ts`.

- [ ] **Step 1: Record three logs of the example with the code as it is,** as in task 2 of the plan of milestone 2: before the decision, killed while two tasks are built, complete. Replace local paths, and check with `grep` for home folders and account names.
- [ ] **Step 2: Write the failing tests.** The reasons of `checkSteps`, as a table in `steps.test.ts`:

```ts
const sequence = (...list: SequenceStep[]): Steps => ({ diagram: "sequence", outside: ["You"], list });
const flow = (...list: FlowStep[]): Steps => ({ diagram: "flow", list });
const send = { id: "send", from: "You", to: "cli", text: "You run the command." };
const done = { id: "done", end: "complete", text: "The note is saved." } as const;

const rows: [string, Steps, string[]][] = [
  ["a sequence that can be drawn", sequence(send, { id: "again", back: "send", text: "It starts again." }), []],
  ["a step that acts alone", sequence({ ...send, to: "You" }), []],
  ["a name that does not exist", sequence({ ...send, to: "clii" }), ["The step send names clii, which is neither a part nor a name under outside."]],
  ["an arrow without an end", sequence({ id: "send", from: "You", text: "You run it." }), ["The step send needs from and to, or only back."]],
  ["back to a later step", sequence({ id: "again", back: "send", text: "Again." }, send), ["The step again goes back to send, which is not an earlier step with an arrow."]],
  ["an id that is used twice", sequence(send, send), ["Two steps have the id send."]],
  ["a flow that can be drawn", flow({ id: "ask", text: "Is the text empty?", yes: "bad", no: "done" }, done, { id: "bad", end: "failed", text: "Nothing is saved." }), []],
  ["a way that leads nowhere", flow({ id: "a", text: "Start", next: "b" }, done), ["The step a leads to b, which does not exist.", "No step leads to done."]],
  ["yes without no", flow({ id: "a", text: "Ready?", yes: "done" }, done), ["The step a has yes but not no."]],
  ["next beside no", flow({ id: "a", text: "Ready?", no: "done", next: "done" }, done), ["The step a is a question, so it has yes and no, and not next."]],
  ["an end that goes on", flow({ id: "a", text: "Start" }, { ...done, next: "a" }), ["The step done is an end, so nothing follows it."]],
  ["no end", flow({ id: "a", text: "Start" }), ["Nothing follows the step a. Give it an end, or say what is next."]],
  ["a text that does not fit", flow({ id: "a", text: "x".repeat(91) }, done), ["The text of the step a has 91 characters. A box has space for 90."]],
  ["an empty list", flow(), ["There are no steps."]],
];
for (const [name, steps, reasons] of rows) test(name, () => assert.deepEqual(checkSteps(steps, ["cli"]), reasons));
```
  In `parse.test.ts`: `the new fields are read, and a description without them is the same as before` (a feature with `steps`, a part with `repo`, a decision with `about`, a `words.yaml` with one word in each list. Without `words.yaml`, `words` is `{ own: [], preferred: [] }`, and no page has the keys `steps`, `repo` or `about`). `a words.yaml that is not valid names the file and the field` (`where: "words.yaml"`).
  In `check.test.ts`, three more rows: two parts with a different `repo` give `Maket works with one repository, but the parts name two: one, two` at the second part. `about: [nothing]` gives `The decision memory is about nothing, which is no part, contract or feature`. Steps that can't be drawn give `The steps can't be drawn: <reason>` at the page.
  In `context.test.ts`: `a decision reaches a task whose part, contract or feature it is about, without its id in a text`, and `a decision about something else does not`. The rule of today, a text that names the id, stays.
  In `milestone-1.test.ts`, the three logs of milestone 2 open, and the unfinished ones can be completed, in the same way as those of milestone 1b.
- [ ] **Step 3: Run** `node --test "packages/{contracts,description,planning,runner}/**/*.test.ts"`. Expected: FAIL, except the recorded logs, which pass at once and protect the next tasks.
- [ ] **Step 4: Implement.** `about` may name a part, a contract or a feature by its id. A decision about a part also reaches tasks of the parts inside it. `checkDescription` calls `checkSteps` with the ids of all parts, also those inside another part.
- [ ] **Step 5: Run** the three checks. Expected: PASS.
- [ ] **Step 6: Commit** `feat: steps, words and what a decision is about, in the pages of the description`

---

### Task 3: The form check

**Files:** Create `packages/description/src/form.ts`. Modify `packages/description/src/index.ts`, `packages/runner/src/{pages,effects}.ts`, `packages/cli/src/{check,main}.ts`. Test: `packages/description/src/form.test.ts`, `packages/runner/src/runner.test.ts`, `packages/cli/src/main.test.ts`.

**Interfaces:**
- Consumes: `checkSteps`, `Description.words` (task 2).
- Produces:

```ts
// @maket/description
export const MAX_WORDS = 400;
export type Form = { problems: Problem[]; warnings: Problem[] };
/** Problems in how pages are written. `foreign` is a text whose sentences may not stand on a page. */
export const checkForm: (files: Files, d: Description, foreign?: string) => Form;

// packages/runner/src/pages.ts
/** Reads and checks what a proposal leads to. A form problem counts on a page that the proposal changes, or when it was not there before. */
export const checkProposal: (files: Files, proposal: ShapeResult) => Result<Description>;   // as before

// packages/cli/src/check.ts: Checked gets notes: Problem[]
```

**What is checked,** and the exact `what`:

| Check | `what` |
|---|---|
| A relative link to a file that is not in the description | `The link to ../x.md leads nowhere` |
| The same sentence of 8 words or more on two pages, reported on both | `This sentence is also on features/notes/add.md: "…"` |
| The same sentence twice on one page | `This sentence is twice on the page: "…"` |
| A word of `instead_of`, as a whole word, in any case, outside of code | `Write "temporary solution" and not "stand-in"` |
| A file that is not a page, `words.yaml`, or the schema or an example of a contract | `Maket does not know this file, so nobody would see it` |
| Behaviours on a feature page that has detail pages | `A page with detail pages has no behaviours of its own. Move them to a detail page` |
| A code block with the language `mermaid`, `plantuml`, `dot` or `d2` | `The Build Dashboard does not draw this diagram. Write the steps in the header` |
| Text between `{{` and `}}` | `The page still has the placeholder {{title}}` |
| A sentence of 8 words or more that is also in `foreign` | `This sentence comes from the instructions for the agent: "…"` |
| Warning: more than 400 words below the header | `The page has 512 words. With more than 400, it probably needs a detail page` |

Sentences and words are searched in the text below the header, and in the title, the purpose, the behaviours, the rules and the steps. Code between backticks and code blocks are left out.

- [ ] **Step 1: Write the failing tests.** `form.test.ts` has one row for each line of the table, with `described()` and `edit()` as in `check.test.ts`, and these:

```ts
test("the example has no problem and no warning", () => assert.deepEqual(checkForm(notesFiles, described()), { problems: [], warnings: [] }));
test("a link to an address on the internet, and one to a heading of the same page, are not checked", …);
test("a word inside another word, or between backticks, is not reported", …);   // "fake" in "fakery" and in `fake`
```
  In `runner.test.ts`, with a main that has an unknown file `notes.txt`, a broken link on `features/notes/list.md` and `words.yaml`:

```ts
test("form problems of pages that a proposal does not touch do not stop it", async () => {
  // The proposal changes only features/notes/add.md. The request is complete after one proposal.
  assert.deepEqual(started(runner, "shape"), ["shape:1:1"]);
});
test("a form problem that a proposal makes goes back to the agent", async () => {
  // shape:1:1 removes features/notes/list.md, to which an old page has a link. shape:1:2 keeps it.
  assert.ok(notesOf("shape:1:2").includes("features/notes/feature.md: The link to list.md leads nowhere"));
});
```
  In `main.test.ts`: `check prints form problems as notes, and ends with exit code 0` (`Note: features/notes/add.md: The link to nowhere.md leads nowhere`), and `check still ends with 1 when a page can't be read`.
- [ ] **Step 2: Run** these tests. Expected: FAIL.
- [ ] **Step 3: Implement.** A problem counts for a proposal when `where` is a file whose text differs from main, or when main did not have the same problem. When main can't be read, only the first rule applies. Steps that can't be drawn are already in `checkDescription`, and stay a real problem in `check`.
- [ ] **Step 4: Run** the three checks. Expected: PASS. `check .` on Maket itself prints one note about the length of `system.md`. Task 11 solves it. Correct any other note now.
- [ ] **Step 5: Commit** `feat: a script checks how the pages of a proposal are written`

---

### Task 4: Templates, instructions and default rules

**Files:** Create `packages/runner/src/templates.ts`. Modify `packages/runner/src/{prompts,pages}.ts`. Test: `packages/runner/src/templates.test.ts`, `packages/runner/src/runner.test.ts`.

**Interfaces:**
- Consumes: `checkForm(files, d, foreign)` (task 3).
- Produces:

```ts
export type PageKind = "overview" | "feature" | "detail" | "part" | "contract" | "decision" | "words";
/** The page as the agent returns it. The agent replaces each {{placeholder}}. */
export const TEMPLATES: Record<PageKind, { path: string; text: string }>;
/** What the agent must know to write pages. It stands apart from the templates, because agents copy sentences into pages. */
export const INSTRUCTIONS: string;
/** The part of the prompt about pages. A project without a description gets the default rules in its overview. */
export const pagesSection: (isNew: boolean) => string;
```

**The default rules,** in the template of the overview when `isNew`:

| Id | Text |
|---|---|
| `modular-parts` | Each part can be built, tested and replaced on its own. |
| `pure-core` | Decisions and calculations are in code that reads no clock, file, network or random number. |
| `contracts-only` | A part uses another part only through a contract. |
| `test-first` | Each behaviour has a test that failed before its code was written. |
| `observability` | Each failure is logged with its place and its cause, and without personal data. |

**`INSTRUCTIONS` says all of this,** in this order:

1. Write for an engineer who reads English as a second language, and who has seen neither the request nor these instructions. Use common words and no idioms. Explain a word of the project where it first appears, or list it in `words.yaml`. Never explain Maket.
2. State each fact once, on one page. Another page that needs it links to it. A link is relative, such as `../../contracts/<id>/contract.md`.
3. Write a behaviour as one full sentence that names who acts and on what condition.
4. A page has at most 400 words. When it needs more, move details to a detail page. A feature with detail pages has no behaviours of its own.
5. The owner's guideline for steps: about 5 or fewer, each short, with 2 or 3 parts: a numbered list in the text, and no `steps`. More steps, longer ones, or more parts: `steps` with `diagram: flow`. Many parts, and the order in time matters: `steps` with `diagram: sequence`. This is a guideline. Decide what helps the reader most.
6. With `steps`, the text says in one or two sentences what happens. It does not repeat the steps, and it does not say that they are in the header. Maket draws them. A text never contains a diagram.
7. The form of `steps`, with one example of a sequence and one of a flow. The examples use the names `{{part}}` and `{{text}}`, so that they can't be copied without a problem in the form check.
8. Keep the default rules of a new project, except where the request says something else.

- [ ] **Step 1: Write the failing tests**

```ts
test("each template can be read when its placeholders are replaced", () => {
  // Fills every {{…}} with a value that fits, builds a description of all templates, and expects parseDescription and checkDescription to accept it.
});
test("a template that is returned as it is has a problem for each placeholder", …);
test("a new project gets the five default rules, and an existing one does not", () => {
  const ids = ["modular-parts", "pure-core", "contracts-only", "test-first", "observability"];
  for (const id of ids) assert.deepEqual([pagesSection(true).includes(id), pagesSection(false).includes(id)], [true, false], id);
});
test("a sentence of the instructions on a page goes back to the agent", …);   // in runner.test.ts, with sentence 2 of INSTRUCTIONS in the text of a part
```
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** `pagesSection` replaces the section "## Pages" of `shapePrompt`. Keep its sentences about the test command and `$MAKET_REPORT`. `checkProposal` gives `INSTRUCTIONS` as `foreign`.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: templates for pages, with the instructions of the agent apart`

---

### Task 5: The reader check

**Files:** Modify `packages/contracts/src/{sessions,events,ports}.ts`, `packages/engine/src/{state,decide,snapshot,run}.ts`, `packages/runner/src/{session,effects,prompts,memory}.ts`, `packages/views/src/{request,health}.ts`, `packages/cli/src/{serve,settings}.ts`, `adapters/harness-fake/src/index.ts`, `adapters/harness-claude-code/src/arguments.ts`. Create `packages/runner/src/reader.ts`. Test: `packages/engine/src/decide.test.ts`, `packages/runner/src/{reader,runner}.test.ts`, `packages/views/src/request.test.ts`, `adapters/harness-claude-code/src/arguments.test.ts`, `packages/cli/src/settings.test.ts`.

**Interfaces:**
- Consumes: the prompt and the questions of `docs/experiments/reader.md` (task 1).
- Produces:

```ts
// sessions.ts. RoleSchema: ["shape", "read", "plan", "build", "review"]
/** `answer` is null when the pages do not say it. `unclear` holds sentences that the reader did not understand. */
export type ReadResult = {
  answers: { page: string; question: string; answer: string | null }[];
  unclear: { page: string; sentence: string; why: string }[];
};
/** Something that a reader could not understand. `page` is a path below maket/description. */
export type Unclear = { page: string; text: string };

// ports.ts. SessionRequest gets: canRead?: boolean     false: the session gets no tools at all
// events.ts. Snapshot.proposal gets: unclear: Unclear[]; step: "reading" | "rewriting" | "ready"
// state.ts. State.proposal gets: queue: NewItem[]; unclear: Unclear[]; isRewrite: boolean

// packages/runner/src/reader.ts
/** A changed page as a person sees it, without its header. Null for a file that is not a page. */
export const plainPage: (d: Description, path: string) => { kind: "Overview" | "Feature" | "Contract" | "Part" | "Decision"; text: string } | null;
export const readPrompt: (pages: { path: string; kind: string; text: string }[]) => string;
```

**What the engine does.** Each line is one decision in `decide.ts`:

| Event | What follows |
|---|---|
| `proposal-checked` without problems | The effect `run-session` with the role `read` and the id `read:<round>:<attempt>` |
| The reader finished, something is unclear, this round had no rewrite yet, and an attempt is left | `shape:<round>:<attempt + 1>`, with one note for each unclear thing: `<page>: <text>` |
| The reader finished in any other way: all is clear, the proposal is a rewrite already, no attempt is left, it failed, or its result has the wrong form | What followed `proposal-checked` until now: the items are queued, and the request waits or goes on |
| The reader was interrupted, for example by a lost network | As for every other session: it is held and continues |
| The agent, or the check of its pages, fails in a rewrite, and no attempt is left | The request goes on with the earlier proposal of the round, and with what was unclear in it. It does not stop |

The text of an unclear thing is `An agent read only the changed pages, and could not answer: <question>` or `An agent read only the changed pages, and did not understand this sentence: "<sentence>" <why>`.

A proposal is a rewrite when the state has a valid proposal of the same round already. `State.proposal.queue` keeps the items of `proposal-checked` until they are queued.

- [ ] **Step 1: Write the failing tests** in `decide.test.ts`. `results` in `run.ts` gets `read: { answers: [], unclear: [] }`, and the first test of the file gets `"read:1:1"` after `"check-proposal:1:1"`.

```ts
const hard = { answers: [{ page: "features/notes/add.md", question: "What happens when something goes wrong?", answer: null }], unclear: [] };
const reads = (result: unknown) => (e: string) => ended(e, "finished", result);
const text = "An agent read only the changed pages, and could not answer: What happens when something goes wrong?";
const shaping = (p: Played) => requested(p.events).filter((id) => /^(shape|check-proposal|read|commit-proposal):/.test(id));

test("what is unclear is rewritten once, and read again", () => {
  const p = play(but({ "read:1:1": reads(hard) }));
  assert.deepEqual(shaping(p), ["shape:1:1", "check-proposal:1:1", "read:1:1", "shape:1:2", "check-proposal:1:2", "read:1:2", "commit-proposal:1:1"]);
  assert.deepEqual(notesOf(p, "shape:1:2"), [`features/notes/add.md: ${text}`]);
});
test("what is still unclear after the rewrite is shown, and does not stop the request", () => {
  const p = play(but({ "check-proposal:1:2": (e) => checked(e, { items: [question] }), "read:1:1": reads(hard), "read:1:2": reads(hard) }));
  assert.equal(phase(p), "waiting-for-owner");
  assert.deepEqual(snapshot(p.state).proposal?.unclear, [{ page: "features/notes/add.md", text }]);
});
test("a reader that fails, or returns something else, is left out", () => {
  for (const fact of [(e: string) => ended(e, "failed", null, "It crashed."), reads({ wrong: true }), (e: string) => failed(e, "No folder.")]) {
    const p = play(but({ "read:1:1": fact }));
    assert.deepEqual([phase(p), shaping(p).at(-1)], ["closed", "commit-proposal:1:1"]);
  }
});
test("when the rewrite fails until no attempt is left, the request goes on with the earlier proposal", () => {
  const bad = (e: string) => checked(e, { problems: [{ where: "system.md", what: "The page is missing" }] });
  const p = play(but({ "check-proposal:1:1": (e) => checked(e, { items: [question] }), "read:1:1": reads(hard), "check-proposal:1:2": bad, "check-proposal:1:3": bad }));
  assert.equal(phase(p), "waiting-for-owner");
  assert.equal(snapshot(p.state).proposal?.unclear.length, 1);
  assert.equal(snapshot(p.state).items.filter((i) => i.id === "question:storage").length, 1);
});
test("a reader that is interrupted continues, and no attempt is counted", …);   // interruptOnce("read:1:1"), ends closed
test("nothing can be decided while a reader reads", …);   // "read:1:1": null, then decision(1): refused with "No proposal waits for a decision."
```
  `reader.test.ts`: `plainPage` of `features/notes/add.md` holds the title, the behaviours as sentences with the titles of their parts, and no `---`, `behaviours:` or `id:`. Steps are numbered sentences. A schema or an example gives null.
  `runner.test.ts`: `the reader gets the changed pages and nothing else` (the request has the role `read`, `canRead: false`, `canWrite: false`, and a prompt with the page `features/notes/add.md` and without `list.md`), and `a proposal that changes no page starts no reader` (the proposal of `shape:1:1` returns only questions).
  `request.test.ts`: while `step` is `"reading"`, `now` is `Another agent checks if proposal 1 is clear.`. While it is `"rewriting"`, `now` is `The agent rewrites what was not clear in proposal 1.`. Both are in the step "Proposal".
  `arguments.test.ts`: with `canRead: false`, the argument after `--tools` is what task 1 found to work.
  `settings.test.ts`: `models.reader` is accepted. `serve.ts` gives it to the role `read`.
- [ ] **Step 2: Run** `node --test "packages/{engine,runner,views,cli}/**/*.test.ts" "adapters/harness-*/**/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.** When no page changed, `session` in `effects.ts` returns a finished `session-ended` with empty lists and no tokens, without starting an agent. The simulated agent calls the role "reading". A script without a step for it fails there, so old scripts still work. `share` gives a reader all that is free, as for a proposal. `nameOf` says `Reading of the proposal, attempt <n>`.
- [ ] **Step 4: Run** the three checks. Expected: PASS, also `properties.test.ts` and the recorded logs of milestones 1, 1b and 2.
- [ ] **Step 5: Commit** `feat: another agent reads the changed pages before the owner does`

---

# Session 2

### Task 6: The text of a page as plain data

**Files:** Create `packages/views/src/text.ts`. Modify `packages/contracts/src/views.ts`. Test: `packages/views/src/text.test.ts`.

**Interfaces:**
- Produces:

```ts
// views.ts, each with a zod schema
/** `to` makes it a link: "#/…" is a page in the Build Dashboard, "https://…" is an address on the internet. */
export type Inline = { text: string; look: "plain" | "code" | "strong"; to: string | null };
export type TextBlock =
  | { kind: "paragraph" | "heading"; text: Inline[] }
  | { kind: "list"; isNumbered: boolean; items: Inline[][] }
  | { kind: "code"; text: string }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] };

// text.ts
/** The address of a page in the Build Dashboard, or null for a file without one. */
export const addressOf: (path: string) => string | null;
/** One line of Markdown. `page` is the path of the page, for its relative links. */
export const inline: (markdown: string, page: string) => Inline[];
export const readText: (markdown: string, page: string) => TextBlock[];
```
  Addresses: `features/notes/feature.md` → `#/feature/notes`, `features/notes/add.md` → `#/feature/notes.add`, `contracts/notes-api/contract.md` → `#/contract/notes-api`, `parts/a/b/part.md` → `#/part/b`, `system.md` and `decisions/<id>.md` → `#/overview`. Every other file: null.

- [ ] **Step 1: Write the failing tests**

```ts
const plain = (text: string): Inline => ({ text, look: "plain", to: null });

test("paragraphs, headings, lists, tables and code become blocks", …);   // one page with each, compared as a whole with deepEqual
test("a list item that goes on in the next line is one item, and a list inside a list is flat", …);
test("a link to a page leads to its address, and a link to another file is only text", () => {
  assert.deepEqual(inline("See the [Notes API](../../contracts/notes-api/contract.md).", "features/notes/add.md"),
    [plain("See the "), { text: "Notes API", look: "plain", to: "#/contract/notes-api" }, plain(".")]);
  assert.deepEqual(inline("[schema](schema.json)", "contracts/notes-api/contract.md"), [plain("schema")]);
});
test("HTML and dangerous links stay text", () => {
  assert.deepEqual(inline("<img src=x onerror=alert(1)>", "system.md"), [plain("<img src=x onerror=alert(1)>")]);
  for (const to of ["javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,x", "//example.com", "http://example.com"]) {
    assert.deepEqual(inline(`[press](${to})`, "system.md").map((i) => i.to), [null], to);
  }
});
test("no character is lost", () => {
  // For each page of notesFiles and of maket/description: every word of the text below the header is in the blocks. The test may read files.
});
```
- [ ] **Step 2: Run** `node --test packages/views/src/text.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement,** without a package. What the function does not know stays as text. Emphasis with one `*` or `_` becomes plain text without the marks.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: the text of a page as plain data`

---

### Task 7: Diagrams from steps, and the modules in a part

**Files:** Create `packages/views/src/{steps,sequence,flow,modules}.ts`. Modify `packages/contracts/src/views.ts`, `packages/views/src/{layout,structure}.ts`. Test: one test file for each new file, `layout.test.ts`, `structure.test.ts`.

**Interfaces:**
- Consumes: `Steps` (task 2), `inline` (task 6), `layout`.
- Produces, in `views.ts`, each with a zod schema:

```ts
export type SequenceView = {
  kind: "sequence";
  lanes: { title: string; isOutside: boolean }[];
  /** `from` and `to` are positions in `lanes`. `back` is the number of an earlier row, for a row without a number. */
  rows: { number: number | null; text: Inline[]; from: number | null; to: number | null; back: number | null; mark: Mark | null; before: Inline[] | null }[];
  removed: Inline[][];
};
export type FlowView = {
  kind: "flow"; width: number; height: number;
  boxes: { id: string; text: string; look: "step" | "question" | "complete" | "failed"; x: number; y: number; width: number; height: number; mark: Mark | null }[];
  lines: { from: string; to: string; label: "Yes" | "No" | null; path: string; head: string; x: number; y: number }[];
  /** The old text of changed steps, and the removed steps. They stand below the picture. */
  earlier: { mark: Mark; text: string; before: string }[];
};
export type DiagramView = SequenceView | FlowView;
export type ModulesView = {
  width: number; height: number;
  boxes: { title: string; to: string; x: number; y: number; width: number; height: number }[];
  lines: { path: string; head: string }[];
  note: string | null;
};
```
- Produces, in `packages/views/src`:

```ts
// steps.ts
export type StepMark = { mark: Mark | null; before: string | null };
/** What is new, changed, moved or removed. Without earlier steps of the same kind of diagram, nothing has a mark. */
export const compareSteps: (now: Steps, before: Steps | null, titleOf: (part: string) => string) => { marks: Map<string, StepMark>; removed: string[] };
// sequence.ts, flow.ts, modules.ts
export const sequence: (now: Steps & { diagram: "sequence" }, before: Steps | null, titleOf: (part: string) => string, page: string) => SequenceView;
export const flow: (now: Steps & { diagram: "flow" }, before: Steps | null) => FlowView;
/** Null for a part without modules. */
export const modules: (d: Description, part: string) => ModulesView | null;
// structure.ts: StructureInput gets only?: string      the id of one contract: only its provider and its users are drawn
```

**Marks.** An id that is only in one version is New or Removed. The same id with another text, or with another `from`, `to`, `back`, `next`, `yes`, `no` or `end`, is Changed. A step whose text stayed and whose place among the common steps changed is Changed too, and `before` is `This was step 5.` To find the moved steps, keep the longest list of common ids that has the same order in both versions. Every other common id has moved. When only an arrow changed, `before` is `The arrow led from <title> to <title>.`, or `It led to: <text of the earlier target>` in a flow.

**The order of the columns in a sequence:** the order in which the arrows together cross the fewest columns. When several are equal, the one that is nearest to the order of the first appearance. With more than 7 columns, the order of the first appearance.

**The layout of a flow.** Box 330 × 58, 34 between two rows, 60 or more between the columns:

1. The main column begins with the first step and follows `next`, `yes` or the following step, until an end or a step that has a place already. The rest are side chains, built in the same way in the order of the list.
2. All side chains are in one second column. A chain begins in the row of the step that leads to it. With several such steps it is the middle one, and with an even number the upper one of the two in the middle. When rows are taken, it moves down to the first free place.
3. A line to the next row of the same column goes straight down. Another line inside the main column runs at the left of it, and inside the side column at the right of it. A line from one column to the other runs between them.
4. Beside a column, all lines to the same target share one lane, 18 from the next lane. The target that is nearest has the inner lane.
5. A line leaves and enters in the middle of a side. When one side has both, it leaves 12 below and enters 12 above the middle.
6. "Yes" and "No" stand beside the start of their line. The space between the columns is at least 100 when a line with a label starts there.

**Modules.** A module that at least three of four other modules use is not drawn, when there are 5 modules or more. The note says `Nearly every module also uses: Contracts.` In `layout`, a box with more than 4 leaving lines gets `(n - 1) * 12 + 22` as its height. Boxes with fewer keep their place and size, so the pictures of today do not change.

- [ ] **Step 1: Write the failing tests**

```ts
// steps.test.ts: rows of [name, before, now, marks, removed]: a new step in the middle, a new text, another target, two steps that changed places
// (exactly one of them is Changed, with "This was step 2."), a removed step, sequence -> flow (no marks), no earlier steps (no marks).

// sequence.test.ts, with the 10 steps "Get a proposal" of the mock-ups, as they are before the change:
test("the columns have the order with the shortest arrows", () =>
  assert.deepEqual(view.lanes.map((l) => l.title), ["You", "Build Dashboard", "Server", "Runner", "Agent", "Description"]));
test("a row that goes back has no number, and names the number of its target", () =>
  assert.deepEqual(view.rows.filter((r) => r.back !== null).map((r) => [r.number, r.back]), [[null, 3]]));
test("the numbers count only the rows with an arrow", …);        // 1 to 9 for the 10 rows
test("30 steps between 9 names are placed in less than 100 milliseconds", …);

// flow.test.ts, with the steps "Build a task" of the mock-ups:
test("the main way is one column, and what happens otherwise is beside it", () => {
  const at = Object.fromEntries(view.boxes.map((b) => [b.id, [b.x > 200 ? 1 : 0, b.y / 92]]));
  assert.deepEqual(at, { write: [0, 0], run: [0, 1], proven: [0, 2], risk: [0, 3], review: [0, 4], both: [0, 5], merge: [0, 6], green: [0, 7], done: [0, 8], third: [1, 5], failed: [1, 6] });
});
test("no line runs through a box, no label stands on a box, and everything is inside the picture", …);   // for "Build a task", for 200 random flows from a fixed list of seeds, and for one with two side chains
test("a flow of two steps has one column", …);

// modules.test.ts: a part with 6 modules, one of which the 5 others use: 5 boxes, and the note. A part with 3 modules: all are drawn, no note.
// layout.test.ts: "a box is high enough for the lines that leave it", with 11 lines, and "a box with 4 lines keeps its height of 58".
// structure.test.ts: "only one contract": two boxes and one line.
```
- [ ] **Step 2: Run** `node --test "packages/views/src/*.test.ts"`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: flows, sequences and modules are drawn from the headers`

---

### Task 8: What each page shows, and what a proposal changes

**Files:** Create `packages/views/src/{page,changes}.ts`. Modify `packages/contracts/src/{views,events}.ts`, `packages/views/src/{dashboard,decision,status,index}.ts`, `packages/engine/src/{state,snapshot}.ts`, `packages/runner/src/{effects,runner}.ts`, `packages/server/src/server.ts`, `packages/cli/src/{text,main}.ts`, `maket/description/contracts/local-api/*`. Test: `packages/views/src/{page,changes,dashboard}.test.ts`, `packages/server/src/server.test.ts`, `packages/cli/src/text.test.ts`, `packages/contracts/src/local-api.test.ts`.

**Interfaces:**
- Consumes: `readText`, `inline`, `addressOf` (task 6), all diagrams (task 7), `Snapshot.proposal.unclear` (task 5), `checkForm` (task 3).
- Produces, in `views.ts`, each with a zod schema:

```ts
/** `to` is an address such as "#/feature/notes.add". */
export type Ref = { title: string; to: string };
/** The type `FeatureStatus` moves from views to contracts. `status` is null for a feature without behaviours. */
export type FeatureRow = Ref & { parts: Ref[]; status: FeatureStatus | null };
export type ContractRow = Ref & { provider: Ref | null; users: Ref[] };
export type BehaviourRow = { text: Inline[]; part: Ref | null; feature: Ref; status: FeatureStatus; mark: Mark | null; before: Inline[] | null };

type Common = { title: string; project: string; mark: Mark | null; text: TextBlock[]; file: string };
export type PageView =
  | Common & { kind: "Overview"; rules: Inline[][]; features: FeatureRow[]; parts: Ref[]; contracts: ContractRow[]; decisions: { title: string; text: TextBlock[] }[] }
  | Common & { kind: "Feature"; status: FeatureStatus | null; parent: Ref | null; details: FeatureRow[]; diagram: DiagramView | null; rules: Inline[][]; behaviours: BehaviourRow[]; temporary: Dashboard["temporary"]; contracts: ContractRow[] }
  | Common & { kind: "Contract"; provider: Ref | null; users: Ref[]; structure: Dashboard["structure"]; diagram: DiagramView | null; examples: { title: string; sends: string | null; answers: string }[]; schema: string; features: FeatureRow[] }
  | Common & { kind: "Part"; status: PartStatus; words: string; parent: Ref | null; rules: Inline[][]; behaviours: BehaviourRow[]; contracts: ContractRow[]; modules: ModulesView | null; stack: string; paths: string[]; imports: string };

/** What a proposal changes on one page. */
export type ChangedPage = {
  kind: "Overview" | "Feature" | "Contract" | "Part" | "Words";
  title: string; to: string | null; mark: Mark; counts: string;
  /** What is still not clear, and a page that is too long. */
  notes: string[];
  diagram: DiagramView | null;
  groups: { title: string; items: { mark: Mark; text: Inline[]; before: Inline[] | null }[] }[];
};
// Dashboard gets: features: FeatureRow[]; contracts: ContractRow[]; problems: string[]; notChecked: string[]
// Dashboard.decision gets: pages: ChangedPage[]; unclear: string[]      what is unclear on a page that is not in the list
export const LocalApiSchema = z.union([DashboardSchema, PageViewSchema, HealthSchema]);
```
- Produces, in `@maket/views`: `pageView(i: DashboardInput, id: string): PageView | null` with an id such as `feature:notes.add`, or `overview`. In `packages/views/src/changes.ts`: `changedPages(i: DashboardInput): ChangedPage[]`. `DashboardInput` gets `warnings: Problem[]`, `problems: string[]`.
- Produces: `GET /api/page/<id>`, with the id encoded. 200 with a `PageView`, or 404 with `This page does not exist, or it was removed.`
- Produces: the fact `task-merged` gets `notChecked?: string[]`. `Snapshot.notChecked: string[] | null` holds the ids of the last merge, also after the request is complete. It is null when no merge has said it. `Views` of the runner gets `warnings: Problem[]`.

**Rules:**

- While a proposal waits for the owner, a page shows the version of the proposal, with marks. A page that the proposal removes is shown as it is in main, with the mark "Removed".
- A feature page without behaviours that has detail pages has the status of all behaviours below it. The list `features` holds every feature page without detail pages, and those with `steps`.
- An example whose value has exactly the keys `request` and `response` is a pair. `method` and `path` form the first line of `sends`, and `status` the first line of `answers`. Then comes the body, if it is not null, as JSON. Every other example has `sends: null`. The title is the name of the file with spaces for hyphens, and a capital letter.
- `imports` is `Its imports are checked.`, `Its imports are not checked, because it has no code that Maket can read.` or `Maket checks its imports when a task is merged.` when `Snapshot.notChecked` is null.
- The groups of a changed page, in this order: "Behaviours", "Rules", "Text", "Examples", "Rules for the data", "Other fields". "Text" compares paragraphs: one that is only in one version is New or Removed. "Other fields" holds every other field of the header that differs, with its name in words, such as `Test command: <new>` and `Test command: <old>` as `before`. Changed steps are in the diagram. When a page has steps for the first time, `counts` says `new diagram`.
- `counts` names only what is not 0, for example `3 new steps, 1 changed step, 2 new behaviours`. A page that is new as a whole has no marks inside. Its `counts` begins with `New page`.
- Decisions stay where they are, under `approval.decisions`.

- [ ] **Step 1: Write the failing tests**

```ts
// changes.test.ts
test("every field of every page that a proposal changes is shown", () => {
  // For each kind of page and each key of its schema except `id`, `parent` and `body`: changes only this field in a copy of a full description,
  // and expects one changed page whose groups or diagram hold at least one thing with a mark. A key that is added later fails here.
});
test("only the order of the steps changes", …);                       // the diagram has one row with the mark "Changed"
test("a page that did not change is not in the list, also when the agent returned it", …);
test("a removed page is in the list, and its address is null", …);
test("what the reader did not understand stands at its page, and at the decision when the page is not in the list", …);

// page.test.ts, with the description notesFiles, all behaviours proven, and one temporary solution for notes.add/1
test("a feature shows its behaviours, their parts and their status", …);       // four rows, "Temporary solution" for the first, null as the part of the last
test("a contract shows what is sent and what is answered", () => {
  assert.deepEqual(view.examples[0], { title: "Add", sends: 'POST /notes\n\n{\n  "text": "Buy milk"\n}', answers: '201\n\n{\n  "id": "1"\n}' });
});
test("a part shows the behaviours of all features that it builds, each with its feature", …);
test("while a proposal waits, the page shows the proposal and what changes", …);
test("the overview shows its text, its rules and the decisions", …);
test("a wrong id has no page", () => { for (const id of ["feature:nothing", "x", "part:", "feature:__proto__", ""]) assert.equal(pageView(input, id), null, id); });

// dashboard.test.ts: "a description that can't be read gives problems, and not a purpose with problems in it"; "parts whose imports are not checked are named"
// server.test.ts: "a page has an address, and a wrong one gives 404": /api/page/feature%3Anotes.add is a PageView. /api/page/feature%3Ax, /api/page/%2e%2e and /api/page/a/b give 404.
// text.test.ts: "status prints the changed pages, each with its address"
//   Changed pages (2):
//   - Add a note (feature): 2 new behaviours
//       http://127.0.0.1:4747/?token=t#/feature/notes.add
//       Not clear: An agent read only the changed pages, and could not answer: …
// local-api.test.ts: the schema is that of LocalApiSchema, and each example passes it. New examples: page-feature.json, page-contract.json, health.json.
```
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** `dashboardText(d, command, address)` gets a third parameter `address: (to: string) => string`, which `main.ts` makes from the address and the token of the running engine. The approval in the terminal asks `Do you approve this proposal?`. `contract.md` of `local-api` gets the new address in its table.
- [ ] **Step 4: Run** the three checks. Expected: PASS.
- [ ] **Step 5: Commit** `feat: the content of each page, and of each page that a proposal changes`

---

### Task 9: The browser

**Files:** Create `packages/web/public/{nodes,diagrams,pages,route}.js`, `packages/web/test/route.test.js`. Modify `packages/web/public/{app,words}.js`, `style.css`, `index.html`, `maket/description/parts/web/part.md`.

**Interfaces:**
- Consumes: `Dashboard`, `PageView`, `ChangedPage` (task 8).
- Produces: `nodes.js`: `h`, `svg`, `button`, `command`, `onDemand`, `heading`, `rich(inlines)`, `blocks(textBlocks)`, moved out of `app.js`. `diagrams.js`: `structure(s)`, `diagram(view)`, `modules(view)`. `pages.js`: `pageNodes(view)`, `changedPageNode(page)`, `healthNodes(health)` (filled in by task 10). `route.js`, without `document`:

```js
/** The view that an address asks for: { view: "dashboard" }, { view: "page", id: "feature:notes.add" }, { view: "health" } or { view: "nothing" }. */
export const routeOf = (hash) => …;
/** What a half-typed text belongs to. The answers belong to one proposal, and the text to the request. */
export const draftKeys = (request, proposal) => ({ answers: `maket:${request}:${proposal}`, text: `maket:${request}:text` });
```

**What the browser shows** is in the mock-ups, with the differences in decision 6 of this plan. Take the CSS from the block of the mock-ups that is marked as new. Also:

- The Build Dashboard gets the sections "Features" and "Contracts" of the mock-ups, a link "Run health", a link "Overview" below the purpose, and at the top a card with the problems when the description can't be read. Parts without an import check are named below the diagram: `Imports not checked: <parts>.`
- The card of the approval asks "Do you approve this proposal?". When a proposal has only questions, the changed pages stand in a card of their own above the buttons.
- After the text of a row that goes back, the browser writes `Back to step 3.`, with the number from `back`.
- A group of a changed page with more than 12 items shows the first 12, and a button for the rest.
- The sentence that explains a contract is in `words.js`. The mock-ups have its text.
- An open page follows the stream, as the dashboard does. When its address gives 404, it shows `This page does not exist, or it was removed.` and a link to the Build Dashboard. After a change of the address, the focus is on the heading, and the title of the tab is the title of the page.
- **Half-typed text:** the text under "Request changes" stays when a new proposal comes, with the line `You wrote this for proposal 1.` It is deleted only when it was sent or when the person empties the field.
- A part in the main diagram is still selected with a click. Below the diagram, the detail has a link to the page of the part.

- [ ] **Step 1: Write the failing tests** in `route.test.js`: `""`, `"#"`, `"#/"` → dashboard. `"#/feature/notes.add"` → `feature:notes.add`. `"#/overview"` → the page `overview`. `"#/health"` → health. `"#/feature/"`, `"#/x/y"`, `"#/feature/a/b"`, `"#/feature/%zz"` → nothing. `draftKeys` gives the same key for the text of two proposals of one request, and another one for another request.
- [ ] **Step 2: Run** `node --test packages/web/test/route.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `route.js` and move the helpers. Run `pnpm test`. Expected: PASS, and the Build Dashboard looks as before.
- [ ] **Step 4: Implement** the pages, the diagrams and the changed pages.
- [ ] **Step 5: Look at it by hand.** Start the example with `--simulated-agent`, in a new temporary folder. Use headless Chrome if it is there, as for the mock-ups. Check at 1280 and 420 wide, light and dark: the Build Dashboard before and after the decision, the overview, both features, the contract, both parts, a proposal with a flow and one with a sequence (a temporary script with the steps of the mock-ups), a wrong address, the back button, the keyboard. No script error, no violation of the content policy, no sideways scrolling of the whole window, no cut text in a box. Compare each view with the mock-ups.
- [ ] **Step 6: Check the half-typed text by hand:** type, decide in the terminal, and see the text again at the next proposal.
- [ ] **Step 7: Run** the three checks. Expected: PASS.
- [ ] **Step 8: Commit** `feat: pages for features, contracts and parts on the Build Dashboard`

---

# Session 3

### Task 10: Run health

**Files:** Modify `packages/contracts/src/views.ts`, `packages/views/src/{health,time}.ts`, `packages/server/src/server.ts`, `packages/web/public/{pages,words}.js`, `maket/description/contracts/local-api/{schema.json,examples/health.json}`. Test: `packages/views/src/{health,time}.test.ts`, `packages/web/test/words.test.js`.

**Interfaces:**
- Consumes: `healthNodes` (task 9).
- Produces:

```ts
// time.ts
export type Times = { workedMs: number; stoodStillMs: number; waitedForOwnerMs: number };
/** One entry for each request that was accepted, the oldest first. */
export const timesOf: (events: Event[], now: string) => Times[];
// timeOf stays, and is the last entry without waitedForOwnerMs.

// health.ts: health(events, now): Health
export type Health = {
  requests: number; mergedTasks: number; firstTime: number;
  tokensPerMergedTask: number | null; workedMsPerMergedTask: number | null;
  tokensByRole: Record<Role, number>;
  workedMs: number; stoodStillMs: number; waitingForOwnerMs: number;
  reviews: { all: number; refused: number; findings: string[] };    // the 10 latest findings, the newest first
};
```

**The time that Maket waited for the owner** is the part of the time that stood still in which only the owner could help: a proposal or a refused end waited, or nothing worked and something waited for "Try again" or for a higher spending limit. A wait that is not over counts until `now`.

- [ ] **Step 1: Write the failing tests**

```ts
test("a wait for the owner that is not over counts until now", …);        // replaces "counts until the last event"
test("a wait for Try again and for a higher limit counts, and a wait for the plan limit does not", …);
test("the times of all requests are added up, and those of the last one are the line Time", () => {
  const all = timesOf(events, now);
  assert.deepEqual(timeOf(events, now), { workedMs: all.at(-1)!.workedMs, stoodStillMs: all.at(-1)!.stoodStillMs });
  assert.equal(health(events, now).stoodStillMs, all.reduce((n, t) => n + t.stoodStillMs, 0));
});
test("the reader has its own number of tokens", …);
test("the findings of reviews are listed, the newest first, at most 10", …);
test("an empty log has no numbers per task", …);
```
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement.** The view "Run health" shows one table with a sentence for each number: tasks that were merged, how many of them at the first attempt, tokens and time for each merged task (`Not known yet` when null), the time that Maket worked, stood still and waited for you, tokens for each kind of agent (Proposal, Reader check, Plan, Build, Review), and the findings of reviews. It says that the numbers count since the run data began.
- [ ] **Step 4: Look at it by hand** after a complete run of the example, light and dark, 1280 and 420 wide.
- [ ] **Step 5: Run** the three checks. Expected: PASS.
- [ ] **Step 6: Commit** `feat: run health on the Build Dashboard`

---

### Task 11: The example, and Maket's own pages

**Files:** Modify `packages/description/src/fixture.ts`, `examples/notes/script.ts`, `maket/description/system.md`. Create `maket/description/words.yaml`, `maket/description/features/request/{feature,propose,decide,build,wait}.md`, `packages/cli/src/behaviours.test.ts`. Test: `packages/cli/src/end-to-end.test.ts`, names of existing tests.

**Interfaces:**
- Consumes: everything above.

**The example:** `add.md` and `list.md` get the text and the four numbered steps of the mock-ups. They have no `steps`, because the guideline gives a list. `script.ts` gets steps for the role `read`:

| Proposal | What the reader says |
|---|---|
| 1 | Everything is clear |
| 2, after the answer "In a file" | At `features/notes/list.md`, "What happens when something goes wrong?" has no answer, before and after the rewrite. So the owner sees the notice once |

`KEPT` in `script.ts` must go in before the end of the header. The text now follows after it.

**Maket's own pages:**

| Page | Content |
|---|---|
| `system.md` | At most 400 words: what Maket does, the table with the five steps of today, links to the features. The bullets of today move to the feature pages. Every sentence that the owner marked stays gone |
| `features/request/feature.md` | A request from the start to the end, in a few sentences, with links to its detail pages |
| `propose.md` | "Get a proposal", `diagram: sequence`, with the steps of the mock-ups after the change. The texts name no step numbers, because code adds them |
| `decide.md` | "Decide about a proposal", a numbered list |
| `build.md` | "Build a task", `diagram: flow`, with the steps of the mock-ups |
| `wait.md` | "Continue after an interruption", text and behaviours |
| `words.yaml` | The preferred words of the column "Replaces" in `docs/terms.md`. The own words: request, proposal, part, contract, temporary solution |

- [ ] **Step 1: Write the failing test** `behaviours.test.ts`:

```ts
test("each behaviour of Maket names a test that exists", () => {
  // Reads all behaviour ids of maket/description, and the names of all tests in packages and adapters.
  // A name of a test holds the id in brackets, such as "[request.build/2] …".
  assert.ok(ids.length >= 15);
  assert.deepEqual(ids.filter((id) => !names.some((name) => name.includes(`[${id}]`))), []);
});
```
- [ ] **Step 2: Write the pages.** For each behaviour, first find the test that proves it, then write the sentence, then add the id to the name of the test. A behaviour without a test is left out, or gets one.
- [ ] **Step 3: Change the example,** and in `end-to-end.test.ts` the expected calls. New: `the notice of the reader is in proposal 2, and the request is still completed`, and `each address that status prints leads to a page` (reads the addresses from the text of `status`, and asks `/api/page/…` for each).
- [ ] **Step 4: Run** the three checks. Expected: PASS, and `check .` prints no note.
- [ ] **Step 5: Look at Maket's own pages by hand,** with a request to Maket's own repository in a copy of it in a temporary folder, and a simulated agent whose proposal adds one step to `propose.md`. The proposal shows the sequence with one new row. The part "Local service" shows its modules.
- [ ] **Step 6: Commit** `docs: Maket's own features, with a flow and a sequence`

---

### Task 12: Texts and final review

**Files:** Modify `README.md`, `RUNBOOK.md`, `docs/open-points.md`, `docs/terms.md`, the design, pages below `maket/description/parts`.

- [ ] **Step 1: `docs/terms.md`:** add "Steps" (what happens in a feature or with a contract, in order), "Reader check" (another agent reads the changed pages before you do, and says what is not clear) and "Run health".
- [ ] **Step 2: `README.md`:** the new pages, what the reader check costs (from task 1), the setting `models.reader` with the recommended model, how to follow the log of a running agent, and that Ctrl+C pauses a request and the next start continues it.
- [ ] **Step 3: `RUNBOOK.md`:** part 8 becomes 8a and 8b. 8a has rows 1 and 2 of "Try it", and a third one: "Choose 'In a file' in the example. Proposal 2 shows what the reader did not understand". 8b has the rest, and how the owner uses the guide (own account for the example, a choice for a real product).
- [ ] **Step 4: `docs/open-points.md`:** remove what 3a solved (see list 2), and add what is new. Known already: GitHub shows no diagram. A flow has one side column. The reader sees all changed pages together.
- [ ] **Step 5: The design:** correct whatever was built in another way, and name `docs/experiments/reader.md` in section 4.2.
- [ ] **Step 6: Run** the three checks, and `node --test packages/cli/src/words.test.ts packages/cli/src/harness-names.test.ts`. Expected: PASS.
- [ ] **Step 7: Commit** `docs: README, runbook, terms and open points for milestone 3a`
- [ ] **Step 8: Final review of the whole branch** with superpowers:requesting-code-review, and the Review Focus of this plan. Fix what it finds, run the three checks again, and commit. Copy every open question, known limit and note to `docs/open-points.md`.
- [ ] **Step 9: Tell the owner** what to try (part 8a), what the plan did not contain, and that nothing was pushed.
