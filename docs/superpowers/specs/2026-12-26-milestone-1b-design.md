# Milestone 1b: a clear Build Dashboard

- **Status:** approved by the owner on 2026-12-26, with the name "Build Dashboard" added
- **Date:** 2026-12-26
- **Belongs to:** [the design of Maket](2026-12-24-maket-design.md), called "the main design" below. Section 11 lists what changes there.
- **Mock-up:** [2026-12-26-milestone-1b-mockup.html](2026-12-26-milestone-1b-mockup.html). Open it in a browser. It shows the look and the texts that the owner saw.

**[owner]** marks a decision of the owner. **[call]** marks a proposal of the author, open to correction.

## 1. Purpose

The owner tried milestone 1 and could not tell what Maket asked in the browser, what a button did, and how the parts are connected (`docs/feedback/milestone-1.md`). In milestone 2 the owner judges the work of a real agent through the Build Dashboard, so it is repaired first.

**Goals**

1. The owner can say, without an explanation: what am I asked, what happens when I press each button, which parts are connected. **[owner]**
2. Each thing has one name, in formal and plain English, on the Build Dashboard, in the terminal and in the documents. **[owner]**
3. The structure is a picture, not sentences. **[owner]**
4. The owner can repeat a run from a clean start. **[owner]**

**Not in this milestone [owner]:** views of single features and contracts, the conversation about a request, the guide, the real agent.

**It has failed, even if it works, when**

- a button has an effect that the text next to it does not say;
- the Build Dashboard shows something that is not true, such as "Planned" for code that exists;
- a log of milestone 1 can't be opened.

**Limits:** no new package at run time. No automatic test starts a real agent. The repository is public, so no private names.

## 2. Terms

This table moves to `docs/terms.md`. The Build Dashboard, the command line, the messages and the documents use only these terms. **[owner]** asked for one table, and named the Build Dashboard; the other words are **[call]**. "Page" now means only a page of the description.

| Term | Meaning | Replaces |
|---|---|---|
| Build Dashboard | What Maket shows in your browser: the request, the action required, and the structure with its status. It covers all five steps of a request, not only the step "Build" | web page, first page |
| Request | What you ask Maket to build or change | change |
| Proposal | New and changed pages of the description, and questions for you. An agent writes it for a request. Proposals of one request have numbers | shape, shaping |
| Description | The pages in `maket/description` that say what the system is and does | |
| Structure | The parts, the contracts between them, and the decisions about them | |
| Part | A piece of the system that runs or ships separately, such as an app or a service | |
| Contract | What one part offers to other parts, for example an API | link |
| Feature | Something that a user can do | |
| Behaviour | One sentence about a feature that a test can prove | |
| Action required | The questions and approvals that Maket waits for | what needs you, item |
| Your decision | Your answers, together with your approval or the changes that you request | |
| Task | One piece of the build. One agent works on it | |
| Temporary solution | Something simple that works now and must be replaced later, such as notes that are kept only in memory | stand-in |
| Failed task | A task that failed three times. Maket does not try it again | set aside |
| Agent | The program that writes proposals, plans, code and reviews | session |
| Simulated agent | A script that returns prepared results in place of an agent | fake, scripted fake |
| Run data | What Maket stores about a project outside the project: the log, your decisions and the working folders | |

**Words for status:** Planned, Building, Temporary solution, Complete, No record. Section 3.3 explains them.

**Names inside the code and the log do not change. [call]** The log of milestone 1 contains words such as `shape` and `stand-in`. Renaming them would need a conversion of every log and would change nothing that the owner sees. Only file names in `maket/build` keep the old words, such as `shape:2:1.md`.

## 3. The Build Dashboard

Its name stands in three places: in the line above the title, as "Maket Build Dashboard"; in the title of the browser tab, as "Notes - Build Dashboard"; and in the terminal, next to the address that `serve` prints. **[call]**

From top to bottom:

1. **Title and purpose** of the system. With a simulated agent, one line says so: "Simulated agent. A script returns prepared results. It does not react to your comments."
2. **Request**
3. **Action required,** only when there is something to decide
4. **Failed tasks,** only when there are some
5. **Structure,** the diagram. While Maket waits for an approval, the diagram is inside the approval instead
6. **Temporary solutions,** only when there are some

### 3.1 Request

- The first line of the request, and the full text on demand.
- Five steps, with the current one marked: Proposal, Your decision, Plan, Build, Complete. When nothing had to be decided, "Your decision" shows "Not needed". **[call]**
- One sentence that says who acts now, such as "The agent writes proposal 2." or "Maket waits for your decision.", and one that says whether you must act.
- During the build: how many tasks are complete, the tasks in progress, and their attempt, such as "attempt 2 of 3". The reason why the last attempt failed is shown on demand.
- What you decided.
- When the request is complete: the full command for the next request, with a Copy button.

| Situation | What the card says **[call]** |
|---|---|
| No request yet | "No request yet. Write your request in a file. Then run:" and the command |
| The proposal added no new behaviour | "Complete. The proposal added no new behaviour, so nothing was built." |
| The agent could not write a valid proposal or plan in three attempts, or Maket could not save the description in three attempts, for example because a git hook refused | "Stopped", the step where it stopped, who or what failed, the problems of the last attempt, and the command to send a new request |

### 3.2 Action required

The heading shows how many decisions wait, and the line below names the request.

**A question** is a card with one choice per line. Each choice shows its effect, such as "Notes are lost when the service stops. This is a temporary solution." The recommended choice has a mark. Nothing is selected in advance. **[call]**

**An approval** is a card with the diagram, the counts ("2 new parts, 1 new contract") and two buttons. No button is marked as recommended. **[owner]** Below the diagram stand, when they exist:

- each changed decision, with its title and its text on demand;
- each contract that changes in a way that breaks its current users, with their names.

**The buttons.** The Build Dashboard keeps your selection in the browser tab, also after a reload, until you press a button. Then it sends everything at once. **[owner]** Each button has its effect written below it.

The first row that fits counts.

| What waits | First button | Second button |
|---|---|---|
| A question has no answer yet | **Approve,** or **Send answer** when there is no approval. Not active: "Answer the question above first.", and what the button will do with the recommended answer and with another one | **Request changes** |
| An approval, and every question has the recommended answer | **Approve.** Sends your answers and your approval. Maket then plans, builds and tests, and merges the result into main | **Request changes** |
| An approval, and an answer is not the recommended one | **Send answer.** The agent writes a new proposal, because this one was written for the recommended answer. Nothing is built before you approve the new one | **Request changes** |
| Only questions, all with the recommended answer | **Send answer.** Maket then plans, builds and tests, and merges the result into main | **Request changes** |
| Only questions, one with another answer | **Send answer.** The agent writes a new proposal. Maket asks you again only if it changes the structure or has a new question | **Request changes** |
| Main could not be updated at the end | **Try again,** below the reason and the commands that solve it | |
| The tests across all parts failed at the end | **Try again,** below the failed tests. If they fail each time, the only way out in this version is the one for a failed task (section 3.4) | |

**Request changes** opens a text field with "Send" and "Cancel". Your text and the answers that you selected so far reach the agent. **[owner]**

**Nothing is built without your approval once you sent a proposal back.** After "Request changes", and after "Send answer" to an approval, the next proposal always waits for your approval, also when it no longer changes the structure. **[call]**

```mermaid
%%{init:{'theme':'base','themeVariables':{'primaryTextColor':'#1e293b','lineColor':'#475569','edgeLabelBackground':'#ffffff','tertiaryTextColor':'#1e293b'}}}%%
flowchart TD
    P["The agent writes a proposal"] --> Q{"Is there a question,<br/>a changed structure,<br/>or an earlier proposal<br/>that you sent back?"}
    Q -- "no" --> B["Maket plans, builds,<br/>tests and merges"]
    Q -- "yes" --> D{"Your decision"}
    D -- "Approve" --> B
    D -- "Send answer,<br/>all recommended" --> B
    D -- "Send answer,<br/>not recommended" --> N["The agent writes the next proposal,<br/>with your answers and your text"]
    D -- "Request changes" --> N
    N --> Q
    B --> C["Complete"]

    style P fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style Q fill:#fef3c7,stroke:#d97706,color:#1e293b
    style D fill:#fef3c7,stroke:#d97706,color:#1e293b
    style N fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style B fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style C fill:#d1fae5,stroke:#059669,color:#1e293b
```

**A new proposal says why it exists. [owner]** Above the questions stands, for example: "Proposal 2 replaces proposal 1. You answered “In a file”, so the agent wrote a new proposal." or "You requested changes: “…”".

- A question that you answered is not asked again. The Build Dashboard shows the answer that is kept. It is asked again only when its text changed, or when your answer is no longer one of the choices, and the card then says so. **[call]**
- A question that you left open is asked again, and the card says so.
- While the agent writes the next proposal, the diagram has the title "Structure of proposal 1, which will be replaced".

### 3.3 Structure

The diagram shows the top-level parts and every contract between them or with an external system.

- Each part is a box. The contracts that it provides are rows inside the box. An arrow means "uses", and it ends at the row of the contract. Users stand to the left of what they use.
- An external system is a box with a dashed line.
- Select a part, and its connections are highlighted. Below the diagram appear its text, its features with their status, what it uses and what it provides.
- A long name ends in "…" in the box. The details show it completely. **[call]**
- When the window is too small, the diagram scrolls sideways.

**While you decide,** the boxes and rows show what the proposal does: New, Changed, Removed, or No change. A removed part or contract stays visible until you approve. **[call]** A part also says how many of its features are new or changed.

**At all other times,** a box shows its status:

The first row that fits counts. **[call]**

| Status of a part | When |
|---|---|
| No features | Its description names no feature |
| Planned | None of its features is started or finished, and all belong to the open request |
| Building, n of m features | The open request builds features of this part, and not all of them are finished. n and m leave out features with no record |
| No record | Maket has no test result for at least one feature. The code may exist. This happens after the run data was deleted |
| Temporary solution | Everything works, and at least one feature uses a temporary solution |
| Complete | The tests prove every feature |

"No record" is new. In the test, after the run data was deleted, finished parts were shown as "Planned", which is not true. In this version a feature gets its record back only when a request changes it. That is a known limit for `docs/open-points.md`.

### 3.4 Temporary solutions and failed tasks

**Temporary solutions** have their own list. **[owner]** Each entry has a title, the effect, the part, and what to do to replace it. The list says "No action is required." There is no button. **[owner]**

Today an entry never leaves the list, also when a later request replaces it. From now on, an agent that builds a task receives the list, and its result names the entries that it replaced. They leave the list when the task is merged. **[call]** Maket can't prove what the agent says here. A check can follow in milestone 4.

**Failed tasks** have their own list too, because in this version the owner can't answer them. **[call]** Each entry shows the task, the reason of the last attempt, and the tasks that wait for it. It also says that the only way out in this version is to delete the run data, with the command. Closing a request without its failed tasks stays in milestone 4. **[owner]**

### 3.5 What is no longer shown

"Changed since you last looked" and its button. In this version the structure changes only when the owner approves a proposal, so the list repeats what the owner has just approved. The marks New, Changed and Removed replace it. The list returns in milestone 4, when the structure can change during a run. **[call]**, shown to the owner on 2026-12-26.

## 4. Command line and messages

| Command | What it does |
|---|---|
| `serve <project> --simulated-agent <script>` | As before. The old name `--fake` still works |
| `request <project> <file>` | Sends a request. The old name `change` still works |
| `status <project>` | The same content as the Build Dashboard, as text. It prints the complete command for each possible decision |
| `decide <project> --proposal <n> [--answer <question>=<choice>] [--approve \| --request-changes <text>]` | Sends your decision, with the same rules as the Build Dashboard. Replaces `answer` |
| `retry <project>` | The same as the button "Try again" |
| `delete-run-data <project> [--restore-main] [--yes]` | Section 5 |
| `trace`, `check` | As before, with the terms of section 2 |

**Commands in messages work when they are copied. [owner]** One function writes every command that Maket shows, in the browser and in the terminal. It gives the full path of the program and of the project, and protects spaces: `node /path/to/maket/packages/cli/src/main.ts status /path/to/project`.

- "Maket does not run for this project" shows the `serve` command with the script of the last start. If there was none, the message says in words what to add. **[call]**
- The git commands that solve a refused merge stand on separate lines and name the project folder.

## 5. Run data

### 5.1 Another project in the same folder

Today the run data belongs to a path. A new project in the same folder gets the old run.

- At the first start, Maket gives the project a random id and keeps it in the git folder of the project and in the run data. It is never committed.
- At each start, Maket compares the two. When they differ, or the project has none, the folder holds another project.
- Run data of milestone 1 has no id. It belongs to the project when both are true: every commit that its log names exists in the repository, and the first commit of the repository is older than the first event of the log. The second test also works for a log that names no commit yet. **[call]**

**For another project,** Maket moves the old run data aside and starts without it. The terminal and the Build Dashboard say: "This folder holds another project than at the last start. Maket starts without run data. The old run data is in `<folder>`." The Build Dashboard shows this until the first request. **[owner]** asked for the message; moving instead of deleting is **[call]**.

### 5.2 The command that deletes run data

**[owner]** The command deletes run data. It returns `main` to the state before the first request only with an extra option.

```text
$ node … delete-run-data ~/tmp/maket-notes --restore-main
This deletes the run data of maket-notes: 1 request and its log.
It also returns main to the commit "start", before the first request.
6 commits leave main. They are kept in the branch maket-backup-1.
Type the project name to continue:
```

**It always deletes**

- the log, the decisions, the working folders and the sign-in token;
- run data of other projects that was moved aside for this folder;
- `maket/build` in the project, which holds only files for debugging;
- the branches `maket/<request>` whose commits are all in main or in a backup branch. A branch with other commits stays, and the command names it.

**With `--restore-main`,** it first makes a backup branch at the current main, with the next free number. Then it moves main. Then it deletes the run data. So an interruption loses nothing, and the command can be repeated.

- The first request leaves a mark in the git data of the project that names the commit before it. This mark stays when only the run data is deleted, so `--restore-main` also works later. `--restore-main` removes it. A project of milestone 1 has no mark. There Maket uses the log: it names the first commit that Maket made, and the commit before that one is the right one. If the first request changed no file, the log names the right commit itself.
- Commits that the owner made after the first request also leave main. They are in the backup branch.

**It refuses, and changes nothing, when**

- Maket runs for the project;
- `--restore-main` is given, and the project has changes that are not committed, or the commit before the first request is not known or not part of main;
- nobody can type the name, for example in a script, and `--yes` is missing.

Maket never changes a remote repository. When commits of main were already pushed, the command says that they stay there.

## 6. The example

Today the answer "In a file" gives the same proposal again, because the script has only one. That would be a surprise in itself.

- The script gets a second prepared proposal, plan and service for "In a file": the notes are still there after a restart, and there is no temporary solution.
- For this, a step of the simulated agent can name a text that the instructions to the agent must contain. The first step that fits is played. **[call]**
- After "Request changes" the script returns the same proposal as before. The line about the simulated agent at the top of the Build Dashboard says why.
- Every choice of the question has its effect, and the temporary solution has a title and an effect.

## 7. The text of `maket/description` and `README.md`

Each step of a run says who acts, what goes in and what comes out. **[owner]** This is the new text of `system.md` below its header: **[call]**

> This version has no real agent. A simulated agent returns prepared results from a script.
>
> You send a request, and Maket turns it into tested code in the main branch of your project. You follow the request and make your decisions on the Build Dashboard, in your browser.
>
> | Step | Who acts | What goes in | What comes out |
> |---|---|---|---|
> | 1. Proposal | An agent | Your request, and the description of the system | New and changed pages of the description, and questions for you |
> | 2. Your decision | You | The questions, and a diagram of the new structure | Your answers, and your approval or the changes that you request |
> | 3. Plan | An agent | The approved description | A list of tasks |
> | 4. Build | One agent for each task | The task, and the pages of the description that it needs | Tests and code |
> | 5. Complete | Maket | The tested code of all tasks | An updated main branch on your computer |
>
> - **After step 1,** Maket checks that the pages can be read and agree with each other. After step 3, it checks that each new behaviour belongs to exactly one task. If a check finds a problem, a new agent tries again with the problems. After three failed attempts, the request stops.
> - **Step 2 is left out** when there is no question, the structure stays the same, and you did not ask for changes before.
> - **During step 4,** Maket runs the tests of each task without the new code and with it. Without it, the new tests must fail. With it, all tests must pass. A task that touches a risk area is also reviewed by two other agents. Then Maket adds the task to the branch of the request, and runs the tests of every part again.
> - **Some tests check several parts together.** They are a task of their own, which comes last. They can pass at once, because the parts exist already. Maket runs them again before step 5.
> - **When a task fails,** a new agent tries again with the reason. After three failed attempts, the task stops and is shown as failed.
> - **Maket never pushes** to a remote repository.

**Changed during the build:** a new reader could not say what a temporary solution is, or what happens after "Request changes". So `system.md` now also explains the description, a part, the structure and a temporary solution, and says what follows after step 2. The page itself is the current text.

`README.md` describes the example in the same words. The pages of the parts use the terms of section 2, also in their titles: "Fake harness" becomes "Simulated agent", and "Web page" becomes "Build Dashboard".

## 8. How it is built

This section is for the session that writes the plan.

| Module | Change |
|---|---|
| `contracts` | A command `decision-sent`: the number of the proposal, all answers, and "approved", "changes requested" with a text, or neither. Optional new fields: the effect of each choice, title and effect of a temporary solution, the temporary solutions that a task replaced, the reason when a run stops. The overview gets a new form with the terms of section 2 |
| `engine` | `decide` handles `decision-sent` as one step. The state keeps every decision of the request, with the number of its proposal |
| `attention` | A question that was answered for an earlier proposal is not asked again |
| `views` | The layout of the diagram, the status of each part, what a proposal changes, and the terms in the trace. All pure |
| `runner` | Gives the views three things: the description in main, the description to show, and the behaviours that the open request must build. Gives the agent its instructions |
| `server` | Addresses for requests, decisions and "try again". The addresses for single items and for "looked" go away |
| `web` | The Build Dashboard, as in the mock-up |
| `cli` | Sections 4 and 5 |
| `workspace-git` | Id of the project, the mark of the first request, backup branch, deleting branches |

**Rules for a decision.** "Question" means one that the proposal still asks, not one with a kept answer. The engine refuses a decision, with a reason in words, when

- no proposal waits, or another proposal than the named one waits. The decision names the request and the number of the proposal, because the numbers begin again with each request. So an old browser tab or command can't approve something that it does not show;
- an answer names an unknown question or choice;
- a question has no answer, unless the decision requests changes;
- it approves although an answer is not the recommended one;
- it requests changes without a text;
- it neither approves nor requests changes, although an approval waits and all answers are the recommended ones.

A decision is complete in itself. Answers that milestone 1 stored one by one are shown as selected, and the decision replaces them.

**What the agent receives for the next proposal:** all answers, every text of "Request changes" for this request, and the pages of the latest proposal. Today a new proposal starts from main and does not contain the earlier one, so the agent could not know what "change this" means. The instructions also say that a proposal is written for the recommended answers, or for the given ones. The result still holds every page that differs from main, not only what differs from the latest proposal. **[call]**

**New results are checked more strictly.** A choice without an effect, or a temporary solution without a title and an effect, goes back to the agent as a problem. In old logs these fields are missing, and the Build Dashboard leaves them out.

**Logs of milestone 1.** All old kinds of events stay readable, and they lead to the same decisions as before. Nothing is converted. A log that milestone 1b has written can't be opened with milestone 1. `item-answered` stays for old logs and for "Try again"; the server and the command line do not use it for questions and approvals.

**The layout of the diagram** is one pure function: parts and contracts in, positions and lines out. The browser only draws them, so a library can replace the function later. The mock-up contains a working version of 114 lines. It must change in one point: it tries every order of the boxes in a column, and with 8 boxes in one column this took 1 second. The number of tries needs a limit.

**Tests of the Build Dashboard.** What does not need the browser is computed in `views`. The rules of the buttons depend on what is selected, so they are in a script of their own that does not use the document of the browser, and Node can test it. A refresh never removes the text that the owner is typing, or moves the cursor.

## 9. Approaches

**The diagram [owner picked 1 on 2026-12-26]**

| | Trade-off |
|---|---|
| **1. Own layout code** | The picture of the mock-up, no new package, can be tested. Not tried with more than eight parts |
| 2. ELK | Made for large diagrams, and supports rows. Adds 1.6 MB to the download and the first package for drawing |
| 3. Dagre | 51 KB. No rows, so the name of a contract stands on each line and repeats |

**Sending a decision [owner picked A on 2026-12-26]**

| | Trade-off |
|---|---|
| **A. "Approve" sends everything** | One press. The button changes to "Send answer" when an answer needs a new proposal |
| B. A separate button "Send decisions" | One press more, and "Approve" looks final but starts nothing |

**Where an unsent selection is kept [call]:** in the browser tab. The other way is to log every click. The log would then hold answers that were changed again, and every client would have to know which answer counts.

**Deleting run data [owner picked 2 on 2026-12-26]**

| | Trade-off |
|---|---|
| 1. Run data only | Can't damage a product. The example can't be repeated in the same folder, because its code stays in main |
| **2. Run data, and main only with an option** | Safe by default, and one command for a clean start |
| 3. Always both | One rule, but old run data can't be deleted without losing the product from main |

## 10. How we know it works

**Automatic,** without a real agent:

- Logs of milestone 1 are recorded with the old code before anything changes: a complete run, a run that waits, and one with a single answer. They open, and the waiting ones can be decided.
- Each row of the table of buttons in section 3.2, also with several questions, and each rule for a decision.
- A proposal that was sent back is never built without an approval.
- Each row of the table of statuses in section 3.3, and a temporary solution that a later request replaces.
- The text of "Request changes" is in the instructions for the next proposal, together with the pages of the earlier one.
- The diagram: no two boxes overlap, every arrow ends at its row, the same input gives the same picture, a circle of parts works. A system with 8 parts and 10 contracts has at most one crossing. One with 30 parts, 12 of them in one column, is placed in less than half a second.
- The example completes with both answers.
- Deleting run data, with and without the option, each refusal, and an interruption after each step.
- A folder that was deleted and made again, and run data of milestone 1 with and without its project, also when its log names no commit.
- Every command in a message runs in a shell, also when a path contains a space.
- These words do not occur on the Build Dashboard, in the output of the command line, in `README.md` or in `maket/description`, except in names of files and options: shape, shaping, stand-in, needs you, last looked, set aside, fake, web page. The other replaced words, such as "change" and "session", are ordinary English too, so a person or an agent reads for them.

**By new readers:** a session that sees only `system.md` answers eight questions. Who writes the proposal, and from what? What does the owner decide, and when is step 2 left out? What does Maket check, and when? What happens when a test fails? And after three failures? What is a temporary solution? Where is the result, and is it published? Is there a real agent? A second session sees only a picture of the Build Dashboard while it waits, and answers the three questions of goal 1. A wrong answer means that the text or the Build Dashboard changes.

**By the owner:** the table in part 6b.4 of `RUNBOOK.md`. "Run the example again in the same folder" needs `--restore-main`, so that line of the runbook names the option.

## 11. Changes to the main design

Made on 2026-12-26, after the approval.

| Section | Change |
|---|---|
| All | The terms of section 2, with the name Build Dashboard |
| 2, goal 2, and 12, S4 | The Build Dashboard shows what a proposal changes. "What changed since they last looked" follows in milestone 4 |
| 5 | The step "Shape" is called "Proposal". The owner sends one decision with all answers. "Request changes" with a text is new |
| 6, "The first page" | The content of section 3, with the status "No record" |
| 7 | Temporary solutions and failed tasks have their own lists. The row "Any other structural change" applies from milestone 4 |
| 8.1 | `views` also computes the layout of the diagram |
| 10 | The list of what the Build Dashboard contains, and the rules for commands in messages |
| 4.1 | Run data: the id of a project, another project in the same folder, and the command that deletes run data |

## 12. Left to the builder

- Names of types, files and fields, and the exact form of the API.
- The method that limits the search for a good layout, and the width of the boxes.
- Colours and spacing, close to the mock-up, in a light and a dark version.
- The exact words of messages, with the terms of section 2.
