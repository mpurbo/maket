# Maket: design

- **Status:** approved by the owner on 2026-12-24. Changed on 2026-12-26 with the approved [design of milestone 1b](2026-12-26-milestone-1b-design.md), on 2026-12-27 with what milestone 2 decided and found out, on 2026-12-31 with what milestone 3b decided and found out, and on 2027-01-02 with what the owner agreed for milestone 4. What only 4b or 4c builds is marked with its name
- **Date:** 2026-12-24
- **Name:** Maket, Indonesian for an architect's scale model. **[owner]**

Marks used below: **[owner]** is a decision the owner made. **[call]** is the author's proposal, open to correction.

**Terms:** [docs/terms.md](../../terms.md) explains them. A *session* is one start of an agent in a harness. This word is used only where the harness itself is described. Names in the code and in the log keep their older words, such as `shape` and `stand-in`.

## 1. Intent

Maket turns a product request into working software with coding agents, and keeps the owner informed about the structure while it happens. It replaces HSDD's way of working and keeps its best principles.

Two facts drive the design:

- **The owner's attention is limited.** HSDD asked a person to run about 21 steps and read every document for one node of four phases. The meeting-rooms project holds about 355,000 words of documents for 52,000 words of code.
- **The owner must understand what is being built.** **[owner]** "I'd be upset if I'm lost, not understanding what's being built (not at the code level), mostly the structure, architecture, contracts."

So Maket has two jobs of equal importance: build without supervision, and keep a short, correct description of the structure.

## 2. Goals, non-goals and failures

**Goals**

1. A run goes from an approved structure to merged, tested code with no further human step, unless something needs the owner (section 7). **[owner]**
2. The owner can see at any time which parts exist, what passes between them, what is built, and what a proposal changes. **[owner]** They also see what changed since they last viewed it.
3. The system description is layered, from one overview page down to details. **[owner]**
4. The description is easy to read for an engineer whose first language is not English, and it uses diagrams (section 4.2). **[owner]**
5. New systems, existing code (adopt) and changes (intake) are all supported. **[owner]** They use one loop. **[call]**
6. The work of each agent is small, whatever the size of the system. **[owner]**
7. Any module can be replaced, and a failure stays inside the module or task where it happened. **[owner]**
8. Code does all processing that has one correct result. An agent is used only for judgement and writing, to save tokens (section 8.2). **[owner]**
9. A person who operates the finished product has a guide that works (section 4.3). **[owner]**

**Not in the first project**

- Team ownership, sync meetings, milestones and progress reports.
- A desktop app, Telegram, other harnesses than Claude Code, and maintain mode. Section 13 says how the first project prepares for them.
- Deploying or publishing anything.
- Projects spread over several repositories. A part's page can have the field `repo`, but the first version accepts one repository only. **[call]**

**Maket has failed, even if it runs, when**

- the owner has to read many documents to know what is going on;
- something that contains a mock is reported as done;
- the description and the code disagree and nobody is told;
- fixing one module of Maket needs changes in several others.

## 3. Approaches considered

| | How it works | Trade-off |
|---|---|---|
| 1. Skills only | One Claude session follows a skill and starts helpers | Least to build. The controlling session fills up, forgets, and ends when the session ends |
| **2. A program that runs a harness** | Ordinary code decides the next step and starts a fresh agent session for each task | It survives restarts and usage limits, and sessions stay small. More code to maintain |
| 3. A program with its own agent loop | As 2, but we also build the loop inside each session | Full control. We would build sandboxing, permissions and compaction again, and a Claude subscription can't be relied on |

**[owner]** picked 2. Other harnesses, a GUI, Telegram and a maintain mode are future directions.

Rejected: hosted agents, because the test project's iOS builds need a Mac, and Claude Code's built-in workflows, because a run can be resumed only within one session.

## 4. The system description

The description says what the system is and does **now**, plus the request in progress on a branch. It lives in the project's repository, in Markdown with a small YAML header. Scripts read facts from the header, never from the text. **[call]**

### 4.1 Files

Everything Maket keeps in a project is under `/maket`. **[owner]**

```text
maket/
  description/                  for people and agents; committed
    system.md                   the overview: purpose, parts, global rules
    words.yaml                  the project's own words, and preferred words
    features/
      play/feature.md           a feature
      play/player.md            a detail page under it
    parts/
      backend/part.md           a part: stack, code paths, commands, conventions
    contracts/
      api/contract.md           an interface between parts
      api/schema.json           the machine-checked shape
      api/examples/*.json       real examples that both sides test against
    decisions/
      0003-local-first-sync.md  a structural decision and its reason
    guide/guide.md              how to operate the product; written by Maket only
  sources/<request>/            the source documents and design files of a request, and the coverage list; committed
  build/                        for agents and debugging; ignored by git
    tasks/                      the current tasks
    context/                    exactly what each agent was given
    results/                    what each agent and check returned
```

- **`description` is the only source of truth.** Agents use it too: the context of a task is assembled from these pages.
- **`build` holds only derived files.** Scripts write it, nobody edits it, and deleting it loses nothing. Git ignores it, because HSDD committed such files and they became more than half of its text. **[call]**
- **Run data is stored outside the repository,** so cleaning the repository can't destroy a run. Run data is the log, the owner's decisions and the working folders.

**Run data belongs to a project, not to a path.** Each project has a random id in its git folder. When a folder holds another project than before, Maket says so, moves the old run data aside and starts without it. **[call]**

**A command deletes the run data of a project.** Only with an extra option it also returns `main` to the commit before the first request, and it keeps the old commits in a backup branch. **[owner]**

**Written by feature, viewed by part. [owner]** Feature pages are the source for behaviour. The view by part is generated, and it is what the Build Dashboard shows first, because it answers "what is being built". A part's page holds only what belongs to the part: its stack, code paths, commands and conventions.

**Features are layered.** Each page can be read alone and contains less detail than the pages below it. A script warns when a page has more than 400 words, because it probably needs another level.

**Parts are layered too.** The top level is what runs or ships separately, such as an app or a backend. Below it are its modules, each with its own code paths. The Build Dashboard shows the top level, and each part can be opened. The approval of a structure (section 5) concerns the top-level parts and the contracts between them. Changes further down are shown, not asked. **[call]**

**Behaviours.** A feature page without child pages lists its behaviours. Each is one sentence that can be tested, with a stable id such as `play.player/3`. Tests carry the ids of the behaviours they prove.

**A behaviour can belong to several parts,** such as an app for iOS and one for Android. **[owner]** It stands on the page once, and each part has its own test, its own task and its own status. The feature is complete when the behaviour is complete in each of its parts. Two parts that share a behaviour have different test commands, because otherwise nobody could tell their tests apart. **[call]**

**Rules.** A rule is written at the highest level where it is true: the system, a feature, or a part. Every task below that level receives it automatically.

**Contracts.** An interface between two parts, or with an outside system, has one page, one machine-checked schema and examples.

- One part produces it. The producer's tests replay the examples against real output, and consumers test against the same examples.
- In one repository, a breaking change updates both sides in the same change, so most contracts need no version history.
- A contract marked `deployed`, such as an API used by apps that are already on people's phones, can't be broken. The old version stays until nobody uses it.
- A contract with an outside system is marked `external` and can't be changed.

**The source documents.** A request can come with one file or with a whole folder: text documents, and design files such as pictures and PDF. **[owner]** When its proposal is approved, the description replaces the documents it came from. They are kept unchanged in `maket/sources/<request>/`, together with the coverage list. **[owner]** Tasks never read the text documents. To make sure nothing is lost, the proposal also contains a coverage list: code numbers each paragraph, list item, table row and block of code of each document, also a heading without a text below it, and each number is mapped to a behaviour or a rule, deferred, dropped, or marked as not a requirement, such as background. The last three need a reason. **[owner]** A script checks that no number is missing from the list, and the owner sees these three groups before the approval. So a proposal for source documents always waits for an approval. Large content, such as session scripts, stays in its own files, and a page links to it. **[call]**

- **There is no fixed number of entries or characters. [owner]** One session reads everything, because an experiment with up to 10,000 entries found that reading in sections is not better and costs twice as much. See [docs/experiments/documents.md](../../experiments/documents.md). Maket says how much it found, and says so when this is more than what was tried.
- **The list uses ranges.** An included entry has a line of its own. The others can stand in one line when they are next to each other in one file, with the same status and the same reason. Code expands the lines, and refuses a gap in any file. **[call]**
- **A second agent reads what is dropped or not a requirement,** and names the entries that look wrong. Code can't judge this. The owner sees these doubts first. They never stop a request. **[call]**
- **A design file is one entry.** The page of a screen names its design files in its header, and the agent that builds the screen opens them. **[owner]** Requirements in PDF or Word are changed to Markdown first, because Maket can't number what they say.
- **A later request can continue with the entries that are "Later",** under the same numbers. The documents are not sent again. **[owner]**

**Status is never written in the description.** It is computed from tests and the log.

### 4.2 Written for people

**[owner]** The rules come from HSDD v0.14 and v0.19, where the owner worked on this problem. The reader is an engineer who may read English as a second language, and who has seen neither the source document nor Maket's instructions.

- **State each fact once,** on one page. Another page that needs it links to it.
- **Leave out the obvious,** and never explain Maket itself on a page.
- **Write a fact as a short labelled item. Write behaviour as a full sentence** that names who acts and on what condition.
- **Use common words.** Choose the word that most software engineers use: "depends on", not "contingent on"; "when the server can't be reached", not "in a degraded state". Use no idioms. Explain a word that gets its meaning from the project where it first appears.
- **Write header fields as a list,** one per line, so that they don't run together when rendered.

**Templates.** Each kind of page has a template with fixed text, values that scripts fill in, and short parts that an agent writes. This saves tokens and keeps pages consistent. The agent's instructions are stored apart from the template, because HSDD's agents copied sentences from their instructions into the documents.

**Diagrams** come first on a page where structure or order matters.

| Page | Diagram | Made by |
|---|---|---|
| Overview | Parts and the contracts between them | script, from the headers |
| Part | Its modules and what they use | script, from the headers |
| Feature or contract whose steps are not simple | The flow or the sequence | script, from the steps that an agent wrote in the header |

**When steps need a diagram. [owner]** This is a guideline for the agent, and not a hard rule. No check counts steps or parts.

| The steps | On the page |
|---|---|
| About 5 or fewer, each short, with 2 or 3 parts | A numbered list in the text, and no diagram |
| More steps, longer ones, or more parts | Text and a diagram |
| Many parts, and the order in time matters | Text and a sequence diagram |

**Nobody has to read the steps in the header. [owner]** Wherever a person reviews a page that has steps, the diagram is drawn: on the page in the Build Dashboard, and in a proposal before the approval. The terminal can't show it, so `status` prints the address of each changed page. GitHub shows only the text of a page.

A script checks that every diagram can be drawn and that each name in it exists. If not, the agent corrects the steps before the owner is asked. A text never contains a diagram in another notation, because the Build Dashboard would show only its source. All diagrams use one colour scheme.

**Checks**

1. **The form check.** A script checks links, repeated sentences, diagrams, and the words in `words.yaml`. That list stays short. It grows only when the owner corrects a word. A problem on a page that the proposal changes goes back to the agent. A problem on another page is only a note, so that old pages never stop a request. **[call]**
2. **The reader check.** An agent that sees only the changed pages answers a few fixed questions, such as "What happens when something goes wrong?", and names the sentences that it does not understand. If something is not clear, the pages are rewritten once and read again. What is still not clear then is shown to the owner beside the page. This check never stops a request, and it is left out when its agent fails. **[call]** An experiment compared the reader with the places that the owner had marked. It chose the prompt and the recommended model. The reader finds something on almost every page, so most proposals are written twice. See [docs/experiments/reader.md](../../experiments/reader.md).

### 4.3 The guide for operating the product

`guide/guide.md` tells a person how to operate what was built: start it from a clean copy, check that it works, update it, back up its data, stop it, configure it, and solve known problems. **[owner]** When the product has no data, the guide says so. The chapters "Restore", "Deploy" and "Keys" are there only when the product needs them. An agent returns the steps as data, and code writes the file, so an agent can't make a mistake in its form. Each request that builds something replaces the file. A proposal can't change it. **[call]**

**The guide is tested.** When all tasks of a request are merged, the engine runs the guide's commands on a clean copy of the project. A command that fails, or that prints something else than the guide says, is a failed check, and an agent writes the guide again. A step can say that its command keeps running, such as a service. It is ready as soon as it prints the text of the guide, and it ends after the last step, also when Maket is killed. **[call]** After three attempts the owner chooses: try again, or complete the request without a checked guide. The guide then says at its top that it was not checked, and which step failed. **[owner]** Steps that need a person, such as entering a store password, are marked and queued, and Maket does not run them. Until milestone 4c they are only marked. A script adds the list of temporary solutions that are still in use. **[call]**

- **Update** is checked from the version of the previous request: Maket starts that version, replaces the files, follows the chapter, and starts the product again.
- **Restore** is checked with the backup that the guide has just made.
- **Deploy** is never run by Maket, which marks each of its steps for a person. Deploying stays outside Maket. The guide only describes it. **[owner]**
- **Keys** says which keys exist, where a person gets them and where they go. Code refuses a text that looks like a real key.
- **The commands get a home folder of their own,** so that a check can't change the data of a person. **[call]**

**Where a person follows it. [owner]** The guide of the example is safe in the owner's own account. The guide of a real product starts with a fixed warning that its programs were written by agents, and the owner chooses the account.

## 5. One loop

```mermaid
%%{init:{'theme':'base','themeVariables':{'primaryTextColor':'#1e293b','lineColor':'#475569','edgeLabelBackground':'#ffffff','tertiaryTextColor':'#1e293b'}}}%%
flowchart LR
    R["Request"] --> S["Proposal<br/>change the description,<br/>ask questions"]
    S --> D{"Is there a question,<br/>a changed structure,<br/>or an earlier proposal<br/>that was sent back?"}
    D -- "yes" --> A{"The owner's decision"}
    D -- "no" --> P["Plan<br/>tasks, checked by code"]
    A -- "approved" --> P
    A -- "changes requested, or<br/>another answer than<br/>the recommended one" --> S
    P --> B["Build and verify<br/>one agent per task"]
    B --> M["Merge"]
    M -- "more tasks" --> B
    M -- "all merged" --> C["Complete<br/>feature check,<br/>guide check,<br/>tasks deleted"]

    style R fill:#e0e7ff,stroke:#4f46e5,color:#1e293b
    style S fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style D fill:#fef3c7,stroke:#d97706,color:#1e293b
    style A fill:#fef3c7,stroke:#d97706,color:#1e293b
    style P fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style B fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style M fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style C fill:#d1fae5,stroke:#059669,color:#1e293b
```

| Way in | Starts with | What differs |
|---|---|---|
| New system | An empty description and a source document | The first request describes the whole system |
| Adopt | Existing code | Maket writes the description. There are no tasks |
| Intake | A request on a described system | The proposal edits existing pages |
| Bug | Behaviour that is promised but wrong | The description does not change. The task adds a failing test and its fix |

**Proposal.** An agent turns the request into a proposed change of the description. It asks its costly-to-undo questions in one batch. Each choice states its effect, and one is recommended. The conversation runs through the engine, like the work of any other agent, so that it works on the Build Dashboard or in a desktop app as well as in a terminal. **[call]**

**The owner's decision.** Before a run starts, it waits for the owner when the proposal asks a question, adds or removes a top-level part, changes what a contract between them says, or changes a structural decision. The owner sees the structure and every page that the proposal changes: its diagram, if it has one, and what is new, changed or removed. **[owner]** The rest of a page is one click away. A proposal with none of these starts at once. Section 7 covers structural changes during a run.

- The owner sends one decision: all answers, together with the approval or with a text that requests changes. **[owner]**
- While a proposal waits, the owner can ask questions about it, one after the other. An agent answers, and the proposal stays the same. **[owner]** The owner can decide without waiting for the answer. The next proposal is written with the questions and answers in view.
- Requested changes, or another answer than the recommended one, lead to a new proposal. The agent receives the answers, the texts and the latest proposal.
- After the owner sent a proposal back, or gave another answer while an approval waited, the next proposal always waits for approval. **[call]**

**Plan.** An agent proposes tasks, and code checks them before any is accepted:

- every new or changed behaviour is covered by a task, in each of its parts;
- a task changes one part only, and lists the paths it may change;
- the schema and examples of a contract exist before a task uses them;
- tasks do not depend on each other in a circle;
- no task is larger than the size limit. The starting limit is HSDD's: 8 steps and about 400 changed lines.

**Build.** Each task gets its own git worktree and a new agent. A script assembles its context: the behaviours, the rules above them, the part's page, the contracts it uses and the decisions they name. A decision says in its header which parts, contracts or features it is about, so code can choose it. It also names the behaviours of the other tasks, which the agent must not build.

**Test first. [owner]** asked whether TDD applies throughout. It does, for the products and for Maket's own code **[call]**: every task that adds or changes behaviour starts with a failing test. Code proves it, because an agent's word is not evidence. Three kinds of task can't start with a failing test, so each has another proof:

| Kind of task | Proof |
|---|---|
| Setup, such as a new package or build script | The command fails before the task and succeeds after it |
| Changing the structure of code without changing behaviour | The same tests pass before and after, and none was edited |
| Visual design | Behaviour is tested as usual. The look is queued as a human check, with screenshots |

**Verify.** The engine runs the checks itself:

1. The new tests fail on the commit before the task and pass after it. When they pass before it, because an earlier task of the request has built the behaviour already, they must fail on the commit before the first task of the request.
2. All tests, type checks and lint checks of the part pass.
3. The contract examples replay.
4. Only allowed paths changed.
5. No existing test was removed or weakened, unless its behaviour changed in the description.

**Review.** An agent that did not write the code reviews every task that touches a risk area (section 7), and a random sample of the others. Risk areas get two independent reviews, because in the vanilla trials one review found a password defect in one run and missed the same defect in the next. The model is set per role (proposal, reader check, coverage check, plan, build, review, answer, guide). The harness will be set in the same way, so that a reviewer from another company can be added later.

**Merge.** One request is active at a time, and it has its own branch. **[call]** Tasks merge into it one at a time. All checks run after each merge. A merge that breaks them is reverted, and its task is opened again.

**Merge groups.** A breaking contract change is correct only when the contract, the producer and every consumer change together. Each task still changes one part, but the group is checked and merged as one unit. Contract files are changed only by a contract task, which always belongs to such a group. **[call]**

**Feature check.** When all tasks of a feature are merged, its behaviours run end to end across the real parts. These tests have their own folder and their own kind of task, because they belong to no single part.

**Complete.** The branch merges into the local main branch without asking. Maket never pushes to a remote repository: that is publishing, and it needs the owner. A request may complete with temporary solutions and queued human checks. If some tasks failed, the owner chooses to wait or to complete the request without them. In that case the behaviours that were not built move to a follow-up request, so that main describes only what exists. **[call]**

## 6. Keeping the description correct

After every merge, code compares the description with the repository:

- each part imports only from its own paths, or goes through a contract;
- the routes, events and tables found in the code appear in a contract or a part's page;
- every behaviour has, in each of its parts, a test, a temporary solution, a queued human check, or the status "observed" (see After adopt).

A difference is a structural alert.

- **Routes, events, tables and schemas** are found by HSDD's scanner. It searches for patterns and can miss some.
- **Imports are new work.** HSDD's scanner does not read them, and each language needs its own reader. There is one for TypeScript, Swift, Python, Go, Rust, Kotlin with Java, and Dart. **[owner]** Maket refuses a forbidden import itself in each of them, because the Swift compiler accepts an import that is not declared when the other module was built before.
- **Maket says what it did not check.** A part in a language without a reader shows "imports not checked" on the Build Dashboard.
- **Replaying contract examples** is the stronger check and works in every language.

**After adopt.** Existing tests carry no behaviour ids, and adopt changes no code. So an adopted behaviour has the status "observed", with the code or test it was read from, or "guessed". Neither causes an alert. The first change that touches such a behaviour adds its proof. Contracts found by adopt get examples from existing tests where there are any, and are marked "not replayed" otherwise.

**The Build Dashboard** shows, from top to bottom:

1. the request, its step, and who acts now;
2. the action required, only when the owner must decide something;
3. failed tasks, only when there are some;
4. the structure: a diagram of the parts and their contracts, with the status of each part. While an approval waits, the diagram shows what the proposal adds, changes and removes;
5. the features and the contracts, each with a link to its page. A feature shows its parts and its status;
6. temporary solutions, only when there are some.

**Each feature, contract and part has a page of its own** in the Build Dashboard. It shows the text of the page in the description, its diagram, its status and links to what belongs to it. The last line names the file in the project.

The status of a part is Planned, Building, Temporary solution, Complete or No record. "No record" means that Maket has no test result, for example because the run data was deleted. The code may exist, so "Planned" would be wrong. **[call]**

**"Changes since last viewed" [owner]** stands below the request. It lists only what is different now: failed and merged tasks, features with another status, new temporary solutions, and decisions of agents. From milestone 4b it also lists changes of the structure during a run. The list stays until the owner says that they have seen it.

**A list of all tasks [owner]** shows each task with its part, its behaviours, its attempts and its status. Each task opens a page with everything that happened to it.

## 7. What reaches the owner

Whether the structure changed is **computed from the difference between two versions**, not judged by an agent. An agent may report more, never less.

| What comes up | What the run does |
|---|---|
| A costly-to-undo choice, before the run | Asks in the batch, with a recommendation |
| The same, found during the run | Pauses the work that depends on it and continues the rest |
| Any other structural change, from milestone 4b | Continues, and shows it under "Changes since last viewed" |
| An agent is missing something that it can't get itself, such as a program | The task waits for the owner, who solves it and presses "Try again". The agent then continues, and no attempt is counted. Other tasks continue **[owner]** |
| Something only a person can do (approve a sound or an image, test on a phone, create an account) | Builds with a temporary solution, and queues the step |
| Harm that can't be undone (spending more than a limit, publishing, deleting real data, breaking a global rule) | Never does it without the owner |
| Everything else | Decides, records the reason, and continues |

The whole run stops only when no work can continue. **[owner]**

**"Costly to undo" is a fixed list. [call]** During a run it means one of these:

- a top-level part is added or removed;
- a contract marked `deployed` or `external` would break;
- a data migration can't be reversed;
- the change contradicts something the owner chose or approved, such as an answer or a global rule.

Code detects the first three. For the last one, an agent that did not make the change compares it with the list of the owner's answers and rules. This is the weakest check of the four, so if the agent is not sure, the run asks. An addition to a contract, or a breaking change to one that nobody outside uses yet, continues and is shown.

**Changing the structure during a run.** Only the engine changes the description, through a contract task or a description task. Running tasks that were given the old text are stopped and started again with the new one.

**Risk areas** at the start are sign-in and permissions, money, personal data, data migrations, deletion, contracts, and secrets. A project can edit the list.

**Harm is prevented by missing access, not by instructions to the model.** Agents run without deployment credentials or payment keys. What an agent reports as missing is known only because it says so. A task that spends money gets a key only after the owner approves an amount. Section 14 describes the separate account that Maket should run in, and what is lost without it.

**Temporary solutions.** A temporary solution is registered with an id, a title, its effect, the behaviours it affects and what must be done to replace it. It is used through the same interface as the real thing. A feature that uses one has the status "Temporary solution", never "Complete", and the release check fails while one is in use. Temporary solutions have their own list, because they require no action. **[owner]** An entry leaves the list when a merged task names it as replaced. **[call]**

**Failed tasks.** A task that failed three times is not tried again. It has a list of its own, with the reason and the tasks that wait for it. Until milestone 4b the only way out is to delete the run data. **[call]**

**Improving these rules.** There are two extra answers: "you didn't need to tell me" and "you should have told me". The first stands below each action required. The second stands below each decision that an agent made itself, so each decision says where it comes from: the request, an answer of the owner, or the agent. An answer is recorded and can be taken back. It changes nothing in the open request. **[owner]** The run health lists the answers, and the owner changes the rules from that evidence. Maket never relaxes them by itself.

## 8. Architecture of Maket

### 8.1 Modules

**Pure core, imperative shell. [owner]** The core is one function over plain data:

```ts
decide : (State, Event) => { events: Event[]; effects: Effect[] }
```

State is computed by applying all events in order. The core reads no clock, file or random number. The shell carries out effects and reports what happened as new events. This one mechanism gives restart, replay and tracing.

```mermaid
%%{init:{'theme':'base','themeVariables':{'primaryTextColor':'#1e293b','lineColor':'#475569','edgeLabelBackground':'#ffffff','tertiaryTextColor':'#1e293b'}}}%%
flowchart LR
    subgraph clients ["Clients"]
        WEB["Build Dashboard"]
        CLI["cli"]
        LATER["later: desktop app,<br/>Telegram"]
    end
    API["server<br/>local API"]
    RUN["runner<br/>carries out effects"]
    subgraph core ["Pure core"]
        ENG["engine<br/>decide"]
        DES["description"]
        PLA["planning"]
        ATT["attention"]
        VIE["views"]
    end
    subgraph adapters ["Adapters, one per port"]
        HAR["Harness"]
        WRK["Workspace"]
        CHK["Checks"]
        STO["Store"]
        SCA["Scanner"]
        NOT["Notifier"]
    end

    clients --> API
    API --> RUN
    RUN --> core
    RUN --> adapters

    style clients fill:none,stroke:#2563eb,stroke-dasharray: 5 5,stroke-width:2px,color:#2563eb
    style core fill:none,stroke:#7c3aed,stroke-dasharray: 5 5,stroke-width:2px,color:#7c3aed
    style adapters fill:none,stroke:#059669,stroke-dasharray: 5 5,stroke-width:2px,color:#059669
    style WEB fill:#e0e7ff,stroke:#4f46e5,color:#1e293b
    style CLI fill:#e0e7ff,stroke:#4f46e5,color:#1e293b
    style LATER fill:#e0e7ff,stroke:#4f46e5,color:#1e293b
    style API fill:#dbeafe,stroke:#2563eb,color:#1e293b
    style RUN fill:#dbeafe,stroke:#2563eb,color:#1e293b
    style ENG fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style DES fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style PLA fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style ATT fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style VIE fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style HAR fill:#fef3c7,stroke:#d97706,color:#1e293b
    style WRK fill:#fef3c7,stroke:#d97706,color:#1e293b
    style CHK fill:#fef3c7,stroke:#d97706,color:#1e293b
    style STO fill:#fef3c7,stroke:#d97706,color:#1e293b
    style SCA fill:#fef3c7,stroke:#d97706,color:#1e293b
    style NOT fill:#fef3c7,stroke:#d97706,color:#1e293b
```

| Module | Responsibility |
|---|---|
| `contracts` | The types and schemas of events, effects, ports and API messages. No logic. Every other module may use it |
| `description` | Parse and check pages, compare two versions, detect structural changes |
| `planning` | Check tasks, order them, assemble a task's context |
| `engine` | `decide`: scheduling, retries, limits |
| `attention` | The rules of section 7 |
| `views` | The data that the Build Dashboard shows, and the layout of its diagram |
| `runner` | Carry out effects through the ports |
| `server`, `cli`, `web` | The local API, and the clients that use only that API |

| Port | First adapter |
|---|---|
| `Harness` | Claude Code, and a simulated agent for tests |
| `Workspace` | git worktrees |
| `Checks` | local commands named on the part's page |
| `Store` | an append-only local log, and the source documents beside it |
| `Scanner` | One import reader per language. HSDD's scanner for routes, events and tables comes with adopt |
| `Notifier` | browser notifications from the Build Dashboard |

**Rules that keep modules independent**

- Modules depend on `contracts` and never on each other's internals. The runner and the entry points connect them. A check in CI enforces it.
- Everything that crosses a port is plain, serialisable data with a schema, so that an adapter can later run in its own process.
- Each port has a conformance suite. A new adapter is accepted when it passes, with no change outside its folder.
- Maket's own repository has a `/maket/description` and follows the same rules as the projects it builds.

### 8.2 What code does and what an agent does

**[owner]** Scripts do deterministic work whenever possible.

| Code | Agent |
|---|---|
| Parse, compare and check pages | Understand a request and ask questions |
| Generate the view by part and the structure diagrams | Write behaviours, rules and reasons |
| Check, order and size tasks | Propose tasks |
| Assemble the context of an agent | Write tests and code |
| Run tests, merge, revert | Review code |
| Compute status, changes and alerts | Read a changed page as a new reader |
| Run the guide's commands, and write the guide from its steps | Write the steps that a script draws, and those of the guide |
| Number the entries of the source documents, and find a gap in the coverage | Say what happens to each entry, and doubt what another agent left out |
| Put the conversation together from the log | Answer a question of the owner |

A new use of an agent needs a reason why code can't do it. The view of run health shows tokens per merged task and per kind of call, so that waste is visible.

### 8.3 When something fails

| What fails | What happens |
|---|---|
| An agent or its checks | Two more attempts, each with a new agent and with the failure as input. Then the task is split once, or it becomes a failed task. Only the tasks that depend on it wait |
| The network, or the Mac sleeps | Not counted as a failed attempt. Work continues by itself afterwards (section 14). When the service fails again and again, Maket waits longer each time, up to 5 minutes |
| A usage limit | No agent starts until the limit is reset. One minute later the same sessions continue. When the time is not known, Maket tries again every 15 minutes |
| The spending limit of the request is reached | No agent starts until the owner sets a higher limit |
| The harness can't be started, or nobody is signed in | Maket waits, and notifies the owner once. **[owner]** It continues by itself when the harness is ready. A crash that solves itself causes no notification |
| The harness itself, three times in a row, also when the settings name a model that does not exist | It is paused. The owner is told, and presses "Try again" |
| A review, for example because its agent crashed | The review is repeated. The task keeps its attempts. **[owner]** After three failed reviews the owner is asked |
| The guide, three times | The owner chooses: try again, or complete the request without a checked guide **[owner]** |
| The agent that answers a question of the owner, three times | The Build Dashboard says that there is no answer. The proposal still waits, and the owner can ask again |
| The engine | After a restart it rebuilds its state from the log and checks which agents are still running |
| A client | Nothing. The engine is a separate process |

**One gate for all agents.** A session that was interrupted has a cause: `limit`, `network`, `harness`, `battery`, `restart`, `budget`, or `lost` when the harness no longer knows the session. None of them is a failed attempt. While one agent waits for one of the first four, no other agent starts, because all roles use the same harness. With a harness for each role (section 13), each harness needs a gate of its own. Tests and merges continue during the wait. **[call]**

## 9. The harness port

```ts
interface Harness {
  describe(): Capabilities
  check(): Promise<Readiness>                       // installed, signed in, version
  run(request: SessionRequest): AsyncIterable<SessionEvent>
  resume(request: SessionRequest, session: SessionId, message: string): AsyncIterable<SessionEvent>
  stop(session: SessionId): Promise<void>
}

type SessionEvent =
  | { kind: "started"; session: SessionId; command?: string }   // opens the session for a person
  | { kind: "activity"; summary: string }
  | { kind: "usage"; tokens: Tokens; costUsd?: number }
  | { kind: "limited"; until?: Instant }
  | { kind: "denied"; action: string }
  | { kind: "ended"; outcome: Outcome; result?: unknown; reason?: string; cause?: Cause; until?: Instant }

type Outcome = "finished" | "failed" | "stopped" | "interrupted"   // interrupted: network or sleep
```

`resume` gets the whole request again, because after a restart of Maket the adapter remembers nothing. **[call]** Tokens and cost count only this start of the session. The tokens are those that were new: input, written to the cache, and output. Tokens that were read from the cache are left out, because they are many and cheap. The cost contains them. **[call]**

What four harnesses offer, from their documentation on 2026-12-24:

| | Claude Code | Codex | OpenCode | pi |
|---|---|---|---|---|
| Structured events | yes | yes | over its server, marked experimental | yes |
| Answer forced to a schema | yes | yes | not found | no |
| Own sandbox | shell commands only | yes | none | none |
| Spending or turn limit | yes | none | none found | none |
| Reports cost | yes, an estimate | tokens only | optional | yes |
| Resume by id | yes | yes | yes | yes |

So the engine relies on none of the optional ones:

- it validates every result against the schema itself, and asks once for a repair;
- it enforces time and spending limits itself by stopping the session;
- it accepts a harness without its own sandbox, and never counts on a sandbox to protect the owner's files. The separate account of section 14 does that;
- it treats cost as optional and tokens as the common measure.

**Sign-in.** The adapter uses the sign-in that already exists in the harness. Maket never sees or stores it. A subscription or an API key is a setting. A key is used only when the settings say so, and then the limit is 20 dollars for each request. With a subscription there is no spending limit until the owner sets one. **[owner]** Today `claude -p` counts against plan limits. Anthropic planned to change that in June 2026 and paused the change, so nothing outside the adapter may assume it.

**Spending.** With a spending limit, a building or reviewing agent may use at most half of what is not yet used or reserved, so all agents together stay near the limit. An agent can pass its share by one call of the model, because Claude Code compares the cost only between two calls. The cost is an estimate from list prices. A session that was stopped does not report its cost. With a limit, its cost is estimated from its tokens, and it is never more than its share. When the owner changes to an API key during a request, the request gets the spending limit of the settings before the next agent starts. **[call]**

**What the experiments showed** on 2026-12-27, with all details in [docs/experiments/claude-code.md](../../experiments/claude-code.md):

- A subscription sign-in works with user and project settings switched off.
- A finished session ends with exit code 0, a failed one or a lost network with 1, and a stopped one with 143. The output, and not the exit code, says what happened.
- A session can be continued by its id, also after it was stopped and by another process.
- What a usage limit looks like is known only from the documentation, because it can't be caused on purpose.

## 10. Clients

The engine is a local service with an API on `localhost`, protected by a token. The CLI and the Build Dashboard use only that API, and so will every later client. Each command records who sent it.

**The Build Dashboard** runs in an ordinary browser. It opens with the content of section 6. From there, links lead to the overview, to each feature, contract and part, and to run health. Links also lead to the conversation, the coverage of a source document and the guide. A later milestone adds the queue.

**What each agent does now** stands on the Build Dashboard: its task, its attempt, why the last attempt failed, and its last 10 reports. These reports are kept in memory only. They are not in the log, and the list is empty after a restart. **[call]**

**Every command that Maket shows works when it is copied. [owner]** It contains the full path of the program and of the project.

## 11. Observability

From the first commit: **[owner]**

- **The log is complete.** Every decision, effect and result is an event with its cause. Only what an agent reports during its work is left out, because it changes nothing and would make the log much longer.
- **Traces.** Run, task, session and check are nested OpenTelemetry spans. Claude Code accepts a parent trace, so its own spans join them. Export is off by default. The setting `traceUrl` turns it on.
- **Every failure says where it happened:** module, effect, task, and the command that repeats it.
- **Measures:** tokens and time per merged task, tasks that pass the first time, what reviews find, defects found later and the task they came from, and hours spent waiting for the owner.

New projects start with the same principles as default rules: modular parts, pure core, contracts between parts, test first, and observability. The first proposal contains them in the overview. The request or the owner can change or remove them. **[call]**

## 12. How we know it works

| # | Test | Passes when |
|---|---|---|
| S1 | The first user journey of a private product with a mobile app, a backend and a content pipeline, all in one repository | It runs unattended after the structure is approved. It continues by itself after a forced restart, a lost network, a closed lid and a usage limit. It ends with the app working in the iOS simulator and a list of the temporary solutions in use. The Android app follows later as its own part |
| S2 | A small feature of the same product, left out of S1 and brought in later as a request | Only the affected pages and parts change |
| S3 | Adopt the meeting-rooms code with all HSDD documents removed | It finds the same top-level parts and the same contracts between them. Differences are listed and explained, and the owner judges the list |
| S4 | The owner opens the Build Dashboard after a day away | In five minutes and without reading code, they can say which parts exist, what passes between them, and what changed. The owner judges this |
| S5 | Another engineer, not a native English speaker, reads the overview and one feature | They can explain both, and they mark every word or sentence they had to read twice |
| S6 | The owner follows the guide in their own account | The product runs, with no help beyond the guide |
| S7 | Replace Claude Code by the simulated agent | Nothing outside the adapter changes |
| S8 | Volume | The stored description has fewer words than the code |

**Order of building [call]:** first a minimal version that passes through every module, with the simulated agent and a very small project. Then Claude Code, then the description and the Build Dashboard, the full build loop, intake, and adopt.

## 13. Future directions

Each is its own project, designed separately. The order is a proposal. **[call]**

| | Direction | How the first project prepares for it |
|---|---|---|
| 1 | **A reviewer from another company [owner]**, for example Claude builds and Codex reviews | The harness is set per role. This is the smallest use of a second harness: it only reads code. It also improves quality where no person checks |
| 2 | **Telegram [owner]**, to report progress and ask for confirmation | Telegram is one more client of the API, plus a notifier. The engine connects out to Telegram, so nothing on the laptop is open to the internet. Only paired accounts may answer. Messages stay short and contain no code, because Telegram's bots are not end-to-end encrypted. Its design decides which confirmations are allowed there |
| 3 | **Desktop app for product people [owner]** | Clients use only the API. Electron is recommended: the engine and pages are already TypeScript, it runs on macOS, Windows and Linux, and its signing and update tools are mature. Tauri gives a smaller app but adds Rust and a separately signed engine |
| 4 | **Building with other harnesses [owner]:** Codex, OpenCode, pi | The port, its conformance suite, and capabilities stated as data |
| 5 | **Maintain and debug mode [owner]** | Any run can be replayed from its log, failures say where they happened, and a task changes one part. The mode takes a failure, reproduces it as a test, finds the one part responsible, and fixes it inside that part. It works for projects Maket built and for Maket itself |

## 14. Running on the owner's Mac

**A separate macOS account is the recommended place for Maket. Whoever installs Maket decides. [owner]** Agents write tests and build scripts, and Maket runs them. Claude Code's sandbox covers only its own shell commands. In a separate account, the owner's passwords, keys and files are out of reach, as long as the owner's home folder is closed to other accounts.

Maket also works in the owner's own account. It does not refuse that, and it does not check it. **The documentation warns instead [owner]:** the README shows both choices and what the second one risks, before the first command that starts an agent.

| | Separate account | The owner's own account |
|---|---|---|
| Files, passwords and keys | Out of reach | Within reach of every program that an agent writes |
| Sign-ins to git and other services | Not there, so nothing can be published | Can be used by those programs |
| Copy of the main branch in a shared folder | Yes | Not needed. The owner reads the project itself |
| Switching accounts | For setup, for sign-in and to look at the simulator | Never |

So the shared folder is a setting, and without it there is no copy. Nothing else in Maket depends on the choice. **[call]**

**The settings** are in one file outside every project, so an agent can't change them by changing the project. **[owner]** `README.md` lists them.

**What an agent may do is fixed. [owner]** Agents that write proposals, plans and reviews can read and search. Building agents can also edit and write files and run shell commands. Everything else is refused without a question, because nobody is there to answer. Maket never uses the mode that skips all permission checks. A reviewer gets the changes in its instructions and has no shell. **[call]**

**The sandbox of Claude Code is on in both accounts. [owner]** A setting turns it off. It limits which folders the shell commands of an agent can change and which internet addresses they can reach. Some exceptions count only for an agent whose part needs them. With Swift or the iOS simulator, it may also write to the temporary folder of the account, and `xcodebuild` and `xcrun simctl` run outside the sandbox, because they can't work inside it. Such a command runs code of the agent without limits, as the tests that Maket starts do. So Maket keeps its test reports outside that temporary folder. See [docs/experiments/swift.md](../../experiments/swift.md). With Flutter, the agent can reach the service of macOS that checks certificates, and data could leave through it. It works with a clone of Flutter, so that it can't change the one of the account. See [docs/experiments/languages.md](../../experiments/languages.md). It does not limit what they can read, except for the usual folders of keys, and it does not limit the tests and builds that Maket starts. An agent can also move the branches of the project's repository. To install packages, agents share one folder for packages, and the package files of the account stay out of reach. **[owner]**

**A sandbox does not replace the separate account.** This was tried on 2026-12-25 with the sandbox of macOS. Shell commands could not read the home folder, and Swift tests on the Mac worked. Tests in the simulator did not finish. A program in the simulator could read and write the home folder, although the command that started it could not, because the simulator does not run inside the sandbox of that command. A virtual machine would protect the files without a second account. This was not tried.

The rest of this section describes the separate account.

```mermaid
%%{init:{'theme':'base','themeVariables':{'primaryTextColor':'#1e293b','lineColor':'#475569','edgeLabelBackground':'#ffffff','tertiaryTextColor':'#1e293b'}}}%%
flowchart LR
    subgraph own ["Owner's account"]
        BR["Build Dashboard<br/>in the browser"]
        CP["Copy of the project<br/>to read and run"]
    end
    subgraph mk ["Maket account, signed in, in the background"]
        EN["Engine"]
        SE["Agents,<br/>tests, builds"]
        WK["Working repository"]
    end
    SH["Shared folder<br/>main branch, updated<br/>when a request is complete"]

    BR <-- "localhost" --> EN
    EN --> SE
    SE --> WK
    WK -- "files and history,<br/>one way" --> SH
    SH --> CP

    style own fill:none,stroke:#2563eb,stroke-dasharray: 5 5,stroke-width:2px,color:#2563eb
    style mk fill:none,stroke:#7c3aed,stroke-dasharray: 5 5,stroke-width:2px,color:#7c3aed
    style BR fill:#e0e7ff,stroke:#4f46e5,color:#1e293b
    style CP fill:#d1fae5,stroke:#059669,color:#1e293b
    style EN fill:#dbeafe,stroke:#2563eb,color:#1e293b
    style SE fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style WK fill:#f3e8ff,stroke:#7c3aed,color:#1e293b
    style SH fill:#d1fae5,stroke:#059669,color:#1e293b
```

**While the owner uses their own account**

- The engine keeps running. Apple's documentation says that processes in a switched-out account "continue running as before". The Maket account must stay signed in: signing it out stops the run.
- Restarting the Mac also stops the run. After a restart, signing in to the Maket account once starts the engine again, and the run continues.
- The owner reads the status, answers the queue and approves structures in a browser in their own account. No switching is needed.
- Notifications come from the Build Dashboard, because notifications of a background account may not appear on the owner's screen. The Build Dashboard must be open in a tab.
- When a request is complete, the engine copies the files of the main branch to the shared folder that the owner has set. They are plain files without the git history. **[owner]** Beside them it writes the history file `<project>.bundle`, which holds all commits of the main branch. **[owner]** Git can clone and pull from it, so the owner gets the commits into their own account, and can push them from there. Both are written from the same commit. When one can't be written, the earlier two stay. Maket never pushes, and its account holds no keys for it. Reading the files is safe. When the owner starts the product from there in their own account, code that agents wrote can reach the owner's files, and the README warns about this. A folder there that Maket did not make is never changed. The owner reads and runs the product from there. Nothing goes from that folder back to Maket while a request is active.
- **From milestone 4b, Maket can take in commits that the owner made without it. [owner]** Only the owner starts this, only between two requests, and only with commits that continue Maket's own main branch. Maket runs all checks and tests, and takes nothing when one fails. An agent then compares the commits with the description and proposes changes to the pages, which the owner approves.
- Switching is needed only for the first setup, for signing in to Claude Code again, and for looking at the simulator that Maket itself uses.

**Without a network, or with the lid closed**

| Event | What Maket does |
|---|---|
| The network is lost | Running agents end as `interrupted`, not as failed. No new agent starts. Local work, such as tests and merges, continues. The engine tests the connection at increasing intervals |
| The network returns | It resumes each session by its id. If that is not possible, it starts the task again from its last commit |
| The lid closes, or the Mac sleeps | Everything stops. macOS puts a laptop to sleep when its lid closes, unless it has power and an external display |
| The Mac wakes up | The engine sees the gap in time, checks its agents, and continues as after a lost network. Time limits count only the time the Mac was awake |
| The battery is low | No new agent starts below a level that the owner sets. The default is 20 percent. **[call]** |

While the lid is open, Maket keeps the Mac from sleeping only when it has power. **[call]**

**Rules for what runs in the account**

- New packages come only from the normal registries, their install scripts are off, and each new package is logged. This covers npm and pnpm. Packages are logged only for `package.json`. **[call]**
- The account holds no remote repository credentials, so it can't publish.

**Confirmed by the owner's tests of the separate account:** programs there continue while another account is in use, also the simulator. A page on `localhost` opens from the owner's account. The owner's files are closed to the Maket account.

**The sign-in of Claude Code ends at a fixed time,** and using it does not extend it. Its documentation does not say how long it lasts, but Claude Code reports the end. The Build Dashboard shows a warning from 7 days before.

## 15. What comes from HSDD

| Kept | Changed | Dropped |
|---|---|---|
| Contracts with schemas and examples | Test-first is checked by code, not promised | Phase context files and their copies in git |
| Small, sized units of work | Tasks are temporary | The permanent list of phases |
| Evidence before "done" | The engine collects the evidence | Verification documents and sign-offs |
| Structural decisions with reasons | Small decisions stay in the log | Reconcile, version updates across documents |
| Writing rules of v0.14, templates of v0.19 | One set for all pages, checked by a script and a new reader | Management documents, checkpoints, milestones, seal, sweep |
| Adopt by scanning, unknowns stated | One loop for new systems, adopt and intake | Registries kept as files |

## 16. Constraints

- TypeScript on Node 22 or later. Functional style: immutable data, tagged unions, errors as values in the core.
- macOS first. Nothing in the core may depend on it.
- Few dependencies, each behind a port or easy to replace.
- Maket sends project content only to the model provider that the user chose.

## 17. Risks

| Risk | Response |
|---|---|
| A wrong structure makes everything after it wrong | It is the one approval that always waits |
| Defects that no check or review finds | Risk areas get two reviews, features are checked end to end, and later defects are traced to their task to show which check is weak |
| Tests that prove little | New tests must fail first, and reviewers are asked whether the test proves the behaviour |
| The scanner misses a connection, or can't read a language | The Build Dashboard says what is not checked. Contract examples are replayed, and each miss becomes a test case for the scanner |
| Mobile builds are slow or difficult to run unattended | The engine runs builds outside the agent. Phones are a queued human check |
| The laptop is often closed, so runs take longer than expected | The Build Dashboard shows how long the run worked and how long it was stopped, and why |
| A program that an agent wrote damages the owner's files or publishes them | A separate account is recommended, and the README says what the owner's own account risks |
| Too much design before anything runs | The first milestone runs end to end on a very small project |

## 18. Left to the builder

Libraries, the storage format, the web framework, the layout of the Build Dashboard, exact limits and retry times, prompt wording, file names inside modules, and how the scanner is packaged.
