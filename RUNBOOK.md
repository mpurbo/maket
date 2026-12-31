# Runbook: from the first plan to the last milestone

Follow the parts in order. Each part says what to do, what you should see, and when to stop.

| Part | What happens | Who works |
|---|---|---|
| 1 | Prepare | you, about 10 minutes |
| 2 | Build milestone 1 | Claude, in three sessions |
| 3 | Try it and write down what you think | you, about 30 minutes |
| 4 | Finish milestone 1 | you, about 10 minutes |
| 5 | Create and test the separate macOS account (recommended) | you, about 1 hour |
| 6 | The steps that every later milestone follows | read once, then use for parts 6b to 12 |
| 6b | Milestone 1b: a clear Build Dashboard | Claude, with your review of mock-ups first |
| 7 | Milestone 2: the real Claude Code | Claude, with your review |
| 8a | Milestone 3a: pages that people can read | Claude, with your review, and one other engineer |
| 8b | Milestone 3b: the conversation, source documents and the guide | Claude, with your review |
| 9 | Milestone 4: the full build loop | Claude, with your review |
| 10 | The first real product | Maket |
| 11 | Milestone 5: intake | Claude, then Maket |
| 12 | Milestone 6: adopt | Claude, then Maket |
| 13 | After milestone 6 | |

Parts 9 to 13 are less exact than parts 1 to 5, because each plan depends on what you learn from the milestone before it. The last task of every milestone corrects this runbook.

**The new macOS account is needed from part 5 on, not earlier.** Milestones 1 and 1b use a simulated agent, which returns prepared results from a script, so they run in your own account.

**This runbook uses two accounts.** Maket also works in one. Read the warning in `README.md`, under "Choose where Maket runs", before you decide. If you use one account, skip part 5 and read "the Maket account" as "your own account" in the later parts.

- Design: `docs/superpowers/specs/2026-12-24-maket-design.md`
- Plan: `docs/superpowers/plans/2026-12-24-milestone-1.md`
- Terms: `docs/terms.md`

---

## Part 1: Prepare

**1.1 Ask now whether you may add a macOS account.** If an organisation manages this Mac, ask its IT team if you may add a standard (not administrator) account that runs a coding agent for days. The answer can take time, and part 5 needs it. If the answer is no, continue with parts 2 to 4. Then choose: another Mac, a virtual machine, or your own account with the warning in `README.md`. Tell the session that plans milestone 2 what you chose.

**1.2 Check the repository.**

```bash
cd ~/git/maket
git status -sb           # expect: ## milestone-1, and nothing below it
git config user.email    # expect: your personal address
node --version           # expect: v22.18 or later
pnpm --version           # expect: a version number
```

If the address is not your personal one, for example after a new clone, set it: `git config user.email <your personal address>`. The name `github.com-personal` in the clone address chooses the SSH key. It does not choose the email.

**1.3 Make a backup.** This publishes the design and the plan, because the repository is public. Read them once before you do it.

```bash
git push -u origin milestone-1
```

**1.4 Prepare the Mac.** Connect the power, and keep the lid open while a session works. `caffeinate` stops the Mac from sleeping when nobody uses it. It does not help when the lid is closed.

---

## Part 2: Build milestone 1

The plan has 14 tasks. Use three sessions, because a long session forgets details and costs more. Progress is saved in a file and in git, so each new session knows where to continue.

**Start every session with this command.** An alias does not work after `caffeinate`, so the setting is written out:

```bash
cd ~/git/maket
CLAUDE_CONFIG_DIR=~/.claude-personal caffeinate -is claude --model opus --effort high --permission-mode auto
```

Effort `high` is enough, because the plan already contains the difficult decisions.

### Session 1: the contracts and the pure core (tasks 1 to 6)

Paste this:

```text
Use superpowers:executing-plans to carry out docs/superpowers/plans/2026-12-24-milestone-1.md.
In this session do tasks 1 to 6, then stop. Do not run the final review yet.
Work in this directory on the branch milestone-1. Do not create a worktree and do not push.
Read the design first: docs/superpowers/specs/2026-12-24-maket-design.md.
This repository is public: follow the plan's Global Constraints about private names.
When you decide something that the plan does not say, record it, and list these decisions at the end in plain words.
```

When it stops, check:

```bash
pnpm test && pnpm types     # expect: all tests pass, no type errors
git log --oneline           # expect: one or more commits for each of the 6 tasks
git push                    # backup
```

Read the list of decisions. If you disagree with one, say so in the same session before you close it.

### Session 2: the parts that touch files, git and commands (tasks 7 to 11)

Close the first session with `/exit`, start a new one with the same command, and paste:

```text
Use superpowers:executing-plans to continue docs/superpowers/plans/2026-12-24-milestone-1.md.
Read the progress file and git log to see what is done. In this session do tasks 7 to 11, then stop.
Do not run the final review yet. Work in this directory on the branch milestone-1. Do not create a worktree and do not push.
This repository is public: follow the plan's Global Constraints about private names.
List the decisions you made at the end in plain words.
```

Run the same three checks.

### Session 3: the page, the example and the full run (tasks 12 to 14)

Start a new session and paste:

```text
Use superpowers:executing-plans to finish docs/superpowers/plans/2026-12-24-milestone-1.md.
Read the progress file and git log to see what is done. Do tasks 12 to 14, then the final review of the whole branch, and fix what it finds.
Work in this directory on the branch milestone-1. Do not create a worktree. Do not push or merge.
This repository is public: follow the plan's Global Constraints about private names.
Before you delete the plan's workspace, copy every open question, known limit and note for a later milestone from the progress file to docs/open-points.md, in plain words, and commit it.
At the end, tell me the exact commands to run the example project myself, and list the decisions you made in plain words.
```

Run the same three checks, and this one:

```bash
node packages/cli/src/main.ts check .     # expect: no problems
```

### If a session stops early

| What you see | What to do |
|---|---|
| A usage limit | Wait until the time it shows. Then type `continue` in the same session |
| The Mac slept, or the network was lost | Type `continue` |
| The terminal was closed | Run the start command with `--continue` added at the end, then type `continue` |
| It asks to push, merge or delete something | Answer no, unless this runbook tells you to do it |
| The same test fails again and again | Ask: "Stop. Explain in plain words what fails, what you tried, and what you need from me." |
| You are not sure what state it is in | Close it. Start a new session and paste the text of the current session again. It continues from the progress file |

---

## Part 3: Try it

`README.md` holds these commands too, and says for each step who acts, what goes in and what comes out. The commands here are those of milestone 1b.

**3.1 Make an empty project outside this repository.**

```bash
mkdir -p ~/tmp/maket-notes && cd ~/tmp/maket-notes
git init -b main && git commit --allow-empty -m "start"
```

**3.2 Start Maket,** and open the address that it prints. This is the Build Dashboard:

```bash
cd ~/git/maket
node packages/cli/src/main.ts serve ~/tmp/maket-notes --simulated-agent examples/notes/script.ts
```

**3.3 Send the request** from a second terminal:

```bash
cd ~/git/maket
node packages/cli/src/main.ts request ~/tmp/maket-notes examples/notes/request.md
```

**3.4 On the Build Dashboard:** select an answer to the question about storage. With "In memory", press **Approve**. With "In a file", press **Send answer**, and approve the second proposal. Then watch the parts in the diagram until the request is complete. With "In memory", the list "Temporary solutions" has one entry at the end. That is correct.

**3.5 Test the restart.** Do 3.1 to 3.3 again with another folder. While tasks are being built, stop Maket with Ctrl+C and start it again. It must finish the work.

**To start again in the same folder,** stop Maket with Ctrl+C, run this, and continue with 3.2:

```bash
cd ~/git/maket
node packages/cli/src/main.ts delete-run-data ~/tmp/maket-notes --restore-main
```

It says what it deletes, and asks for the name of the project, `maket-notes`. The commits that leave main are kept in the branch `maket-backup-1`.

**3.6 Write down what you think** in `docs/feedback/milestone-1.md`. Short notes are enough:

1. Without reading code, could you say which parts exist, what passes between them, and what changed?
2. Which words or sentences did you read twice?
3. What did you look for and not find?
4. Open `maket/description/system.md`. Does it explain Maket to somebody new?

**Who reads this file:** the session that plans the next milestone (part 6, step 1). Until then nobody uses it. That session must say what it does with each remark. If a remark contradicts the design, it proposes a change of the design to you before it plans.

**Stop here if the Build Dashboard confuses you.** Tell Claude before you go on. The later milestones build on it.

---

## Part 4: Finish milestone 1

**First check that `docs/open-points.md` exists.** Later milestones need it, and the progress file is deleted after the final review. If it is missing, start a session and paste:

```text
Create docs/open-points.md. Read `git show 9ef1d42:.superpowers/sdd/2026-12-24-milestone-1/progress.md`, and the newer progress file if it still exists.
Copy every open question, known limit and note for a later milestone, in plain words. Leave out what the code has solved since then. Commit it. Do not push.
```

**Then answer the questions in it.** The file starts with "Questions for the owner". Write your answers yourself, in the file, in a new section directly below the questions. Use the same numbers:

```text
## Answers of the owner

1. Yes, acceptable until milestone 4.
2. ...
```

You need no session for this. If you don't understand a question, or want a recommendation, ask a session first: `Explain question 2 in docs/open-points.md in plain words, and recommend an answer. Do not change any file.` Write "no opinion" when you don't care. The planning session then decides, and tells you what it decided.

**Who reads the answers:** also the session that plans the next milestone (part 6, step 1).

Then merge:

```bash
cd ~/git/maket
git add docs/feedback docs/open-points.md && git commit -m "docs: feedback and answers on milestone 1"
git switch main && git merge --ff-only milestone-1
pnpm test
git push origin main
```

Then open the Actions tab of the repository on GitHub. The check must be green on macOS and Ubuntu. If it is red, start a session and paste: `The GitHub check on main fails. Read its log with gh, find the cause and fix it on a branch. Do not push.`

---

## Part 5: The separate macOS account

**If you use one account, skip this part.**

**When:** after part 4, and with permission from 1.1. Do it before milestone 2 is planned, because the plan needs the results of 5.4.

**5.1 Create it.** In System Settings, open Users & Groups and add a user:

- Type: **Standard**, not Administrator.
- Name: `Maket`. Account name: `maket`.
- A password that you use nowhere else.

In Control Center settings, turn on Fast User Switching. Then you can change accounts without signing out.

**Close your own home folder.** macOS lets the other accounts of a Mac look into it. Only some folders, such as Documents, are closed, and a folder that you made yourself, such as `~/git`, is usually open. In your own account:

```bash
chmod 700 ~
ls -ld ~          # expect: a line that starts with drwx------
```

**5.2 Sign in to it once and set it up.**

- Skip the Apple Account and iCloud.
- Install Node, pnpm and Claude Code with the commands of `README.md`, under "Install Maket" and "Start with Claude Code", steps 1 and 2. Sign in with your Claude subscription.
- **Do not add:** SSH keys, a GitHub sign-in, a password manager, cloud credentials, or email.

**5.3 Go back to your own account by switching, not by signing out.** Signing out stops everything that runs there.

**5.4 Test four things.** The design depends on them.

*Test A: does it keep running, and can you see it?* In the Maket account, start both of these, each in its own terminal window:

```bash
while true; do date >> /Users/Shared/maket-test.txt; sleep 10; done
```

```bash
node -e 'require("http").createServer((q, s) => s.end("Hello from the Maket account")).listen(8123, "127.0.0.1")'
```

Switch to your own account and wait 5 minutes. Then:

```bash
tail -3 /Users/Shared/maket-test.txt      # expect: times from the last seconds
curl http://localhost:8123                # expect: Hello from the Maket account
```

*Test B: what happens when the lid is closed?* Close the lid for 5 minutes and open it. Look at the file again. Expect a gap of about 5 minutes, and new lines after it.

*Test C: do iOS builds work there?* Needed only if your product has an iOS app. In the Maket account, open Xcode, create a new empty app and run it in the simulator. Switch to your own account, wait 5 minutes, switch back, and check that the app still runs.

*Test D: are your files protected?* In the Maket account, run `ls /Users/<your account name>` and `ls /Users/<your account name>/git`. Expect "Permission denied" both times. If you see a list of files, do the `chmod` of 5.1 again. The two accounts still share the network of the Mac, so a database or server without a password in your own account can be reached from the Maket account.

Stop both commands of test A with Ctrl+C, and delete `/Users/Shared/maket-test.txt`.

**5.5 Write the results** in `docs/feedback/account-tests.md`: what you expected, what you saw, for each test. Do not write your account name or your organisation's name, because the repository is public. Commit the file.

---

## Part 6: The steps that every later milestone follows

**You tell the next milestone what you want in two files,** and step 1 reads both:

| File | What you write there | When |
|---|---|---|
| `docs/feedback/milestone-<number>.md` | What you saw when you tried the milestone, and what confused you | Step 5 |
| `docs/open-points.md` | Your answers to "Questions for the owner", and your wishes | Step 5 |


A milestone has seven steps. Parts 6b to 12 say only what is different for each one.

```text
1 plan  ->  2 you review the plan  ->  3 build  ->  4 you try it  ->  5 write feedback  ->  6 merge  ->  7 update the Maket account
```

**Which account for which step.** Maket is always changed in your own account. From milestone 2 on, it is tried in the Maket account, because it then starts real agents.

| Step | Account | Folder |
|---|---|---|
| 1 plan, 2 review, 3 build | Own account | `~/git/maket` |
| 4 try it | Maket account, with the branch of the milestone. You open the Build Dashboard in your own account | `~/maket` |
| 5 feedback, 6 merge | Own account | `~/git/maket` |
| 7 update | Maket account, back to `main` | `~/maket` |

If you use one account, you still need both folders. A session that changes Maket then never changes the Maket that is running.

### Step 1: Plan

Start a session with the command of part 2. Paste this, with the right numbers:

```text
Plan milestone 4 of Maket. Follow part 6, step 1, and part 9 of RUNBOOK.md.
```

Milestone 1b is part 6b, milestone 2 is part 7, milestone 3a is part 8a, milestone 3b is part 8b, milestone 4 is part 9, milestone 5 is part 11, and milestone 6 is part 12.

**Rules for the planning session:**

- Create the branch `milestone-<number>` from `main`. Work in this directory, without a worktree. Do not push.
- Read the design, the milestone table in the plan of milestone 1, everything in `docs/feedback`, `docs/open-points.md`, `maket/description`, and the code as it is now. When a document and the code differ, say so.
- If the feedback contradicts the design, propose the change of the design first and wait for the owner. Then plan.
- Use superpowers:writing-plans. Start the plan with two lists:
  1. **Every requirement of the design that is not built yet,** with the milestone that will build it. No requirement may be without a milestone.
  2. **Every open point, every answer of the owner and every remark in `docs/feedback`,** with one of: solved in this milestone, later (which one), or dropped (why).
- When a question for the owner has no answer yet, ask it before you plan.
- When the plan depends on a fact that nobody has tested, the first task tests it with a small experiment.
- Automatic tests use only the simulated agent. A task that uses a real agent states the most it may spend, in tokens or money.
- The new version must open a project that the previous version made, or the plan says how to convert it.
- Divide the tasks into sessions of 3 to 6 tasks. If the plan has more than about 15 tasks, make two milestones, each with something that the owner can try.
- The last task updates `maket/description`, `README.md`, `docs/open-points.md` and `RUNBOOK.md`.
- This repository is public: no private names. Ask the owner only what you can't decide.

### Step 2: Review the plan

Read the two lists and the headings of the tasks. You don't need to read the test code. Ask in the same session until you can answer these:

1. What will I be able to do at the end that I can't do now?
2. Which requirement moved to a later milestone, and do I agree?
3. Which decisions did the session make for me?
4. How much may a real run spend?
5. Does a new part appear in Maket, or does a contract between two parts change? Do I understand why?

### Step 3: Build

For each session of the plan, start a new one with the command of part 2 and paste this, with the right numbers:

```text
Build session 1 of milestone 4a. Follow part 6, step 3 of RUNBOOK.md.
```

**Rules for the building session:**

- Find the plan of this milestone in `docs/superpowers/plans`. Read the design, the progress file and `git log` to see what is done.
- Use superpowers:executing-plans. Do only the tasks of this session, then stop. Work in this directory on the branch of the milestone, without a worktree. Do not push or merge.
- Follow the Global Constraints of the plan, also the one about private names.
- Only the last session runs the final review of the whole branch and fixes what it finds. Before it deletes the plan's workspace, it copies every open question, known limit and note for a later milestone to `docs/open-points.md`.
- At the end, list the decisions that the plan did not contain, in plain words.

After each session, run the checks:

```bash
pnpm test && pnpm types
node packages/cli/src/main.ts check .
git push -u origin HEAD       # backup
```

The table "If a session stops early" in part 2 applies here too.

### Step 4: Try it

Each part below says what to try and what must be true. Do it yourself. A session that says "it works" is not enough.

**Try it before you merge.** From milestone 2 on, get the branch in the Maket account first. Part 7.3 describes this for milestone 2, with the steps that you need only once. For a later milestone:

```bash
cd ~/maket
git fetch && git switch milestone-<number> && git pull
pnpm install --frozen-lockfile
```

Do this only when no request is active in any project.

### Step 5: Write feedback

Write `docs/feedback/milestone-<number>.md` with the four questions of part 3. Then answer the new questions in `docs/open-points.md`, as in part 4. The next planning session reads both files.

Then choose:

| What you found | What to do |
|---|---|
| A small defect | Ask a session to fix it on the same branch, with a test that fails first. From milestone 2 on, 7.5 shows how to give it the run data. Then get the branch again in the Maket account |
| A wish | Write it in `docs/open-points.md`. The next plan must answer it |
| You are lost, or the structure is wrong | Stop. Start a session and discuss the design before anything else is built |

### Step 6: Merge

Use the commands of part 4 with the new branch name. Then check that the Actions tab on GitHub is green.

### Step 7: Update the Maket account

After the merge, the Maket account goes back to `main`. Stop Maket there, and run:

```bash
cd ~/maket
git switch main && git pull
pnpm install --frozen-lockfile
```

Then start it again. **Update only when no request is active in any project.** An update in the middle of a request can stop that request.

### Requirements that no milestone names yet

The milestone table does not mention these parts of the design. The last column is a proposal. The planning sessions confirm it or change it.

| Requirement | Design section | Milestone |
|---|---|---|
| The import check for languages other than TypeScript | 6 | 4 |
| Comparing a proposal with the owner's earlier answers and rules | 7 | 4 |
| The limit of about 400 changed lines for a task. The code checks only the limit of 8 steps | 8.3 | 4 |
| Queued human checks, with screenshots for visual design | 5, 7 | 4 |
| Approving an amount before a task may spend money | 7 | 4 |
| The way in for a bug: a failing test and its fix, with no change of the description | 5 | 5 |

---

## Part 6b: Milestone 1b, a clear Build Dashboard

The owner tried milestone 1 and found the page in the browser confusing (`docs/feedback/milestone-1.md`). In milestone 2 you judge the work of a real agent through it, so it is repaired first. It is now called the Build Dashboard. This milestone uses only the simulated agent.

**When:** after part 4. It does not need the separate account, so you can do it while you wait for part 5.

**Before you start:** your answers are in `docs/open-points.md`.

**6b.1 Design it.** Start a session with the command of part 2, and paste:

```text
Design milestone 1b of Maket. Follow part 6b of RUNBOOK.md. Create the branch milestone-1b from main. Do not push.
Read docs/feedback/milestone-1.md, docs/open-points.md, the design and the code of the page first.
Use superpowers:brainstorming. Show me mock-ups in the browser, and wait for my approval before you write a plan.
```

**You must see these mock-ups,** each as a page that you can click:

1. A request that waits for you, with one question and one structure to approve.
2. The same request while it is built, and when it is complete.
3. A larger, invented system with eight parts and ten contracts. This shows if the diagram still works when a system is not tiny.

**Approve them only when you can say, without an explanation:** what am I asked, what happens when I press each button, and which parts are connected? The session then changes the design where it is needed, and writes the plan with the rules of part 6, step 1.

**6b.2 The plan must contain:**

- **One table of terms.** Each thing has one name, in formal and plain English. The page, the command line, the messages and the documents use only these names. "Shape", "stand-in", "What needs you" and "Changed since you last looked" are the first ones to replace or explain. Logs of milestone 1 can still be opened.
- **A diagram** of the parts and the contracts between them, with the status of each part. It replaces the sentences about links.
- **Clear answers.** A question and an approval look different, and each says which request it belongs to. You can change your answers until you send them all together. The buttons are "Approve" and "Request changes". The second one has a text field, and the text reaches the agent. When Maket writes a new proposal, the page says so, and says why the questions come back.
- **A list of its own for temporary solutions,** such as notes that are kept only in memory. They are not in the list of things that you must answer.
- **A command that deletes the run data of a project.** Maket also notices when the folder holds another project than before. It then says so and does not show the old run.
- **Messages with commands that work** when they are copied.
- **A new text for `maket/description` and `README.md`.** Each step of a run says who acts, what goes in and what comes out. A new reader, which is a session that sees only the page, must be able to answer questions about it.

**Not in this milestone:** pages for features and contracts, the conversation about a request, the guide, and the real agent. They stay in milestones 2 and 3.

**6b.3 Build it** with part 6, step 3. Write "milestone 1b" in place of the number. One or two sessions should be enough.

**6b.4 Try it:**

| Do this | It must be true |
|---|---|
| Run the example of part 3 in a new project | You are never surprised by what a button does |
| Run it once more with the answer "In a file" | Maket says why there is a second proposal, and does not ask the question again |
| Press "Request changes" and write what you want | The newest file `shape...` in `maket/build/context` of the project holds your text. This is what the agent received |
| Look at the Build Dashboard for ten seconds, then look away | You can draw the parts and their connections |
| Stop Maket. Delete the run data with `delete-run-data ~/tmp/maket-notes --restore-main`, as part 3 shows, and run the example again in the same folder | It starts clean. Without `--restore-main`, main keeps the code of the first run, and the parts say "No record" |
| Delete only the project folder, make it again, and start Maket | Maket says that this is another project |
| Read `maket/description/system.md` | You can explain each step of a run to a colleague. You did not read a sentence twice |

Then write `docs/feedback/milestone-1b.md`, and finish with part 6, steps 5 and 6. **If the Build Dashboard still confuses you, repeat this part.** Do not start milestone 2.

---

## Part 7: Milestone 2, with the real Claude Code

**In one sentence:** Claude builds milestone 2 in your own account, as before. Then you try it in the Maket account, before you merge it.

| | Where | What you do |
|---|---|---|
| 7.1 | Own account | Plan |
| 7.2 | Own account | Build |
| 7.3 | Maket account | Get the new version and start it |
| 7.4 | Both | Try it |
| 7.5 | Both | When something fails |
| 7.6 | Both | Feedback, merge, update |

**Before you start:** parts 4, 5 and 6b are finished and merged, and `docs/feedback/account-tests.md` exists. If you use one account, the file says only that.

### 7.1 Plan it (own account)

```bash
cd ~/git/maket
git switch main && git pull
```

Start a session with the command of part 2, and paste:

```text
Plan milestone 2 of Maket. Follow part 6, step 1, and part 7 of RUNBOOK.md.
```

**The plan must contain:**

- First, experiments for the facts under "To confirm in the first week" in sections 9 and 14 of the design. Use the results in `docs/feedback/account-tests.md`.
- Claude Code as a real harness. It passes the same conformance suite as the simulated agent.
- Lost network, sleep, and usage limits. None of them counts as a failed attempt.
- The steps to install and start Maket, written in `README.md` for both choices: a separate account, and your own account. The warning stays before the first command that starts an agent.
- Nothing in Maket that needs a second account. The shared folder is a setting.
- A limit on spending for each request, which the owner can set.
- Every remark in `docs/feedback/milestone-1b.md`.

**Who starts a real agent:** a building session may give Claude Code small tasks in an empty folder, to test facts and the adapter. The plan states the most that this may spend. A building session does not run the whole example with the real agent. The owner does that in 7.4, in the Maket account.

Review the plan with part 6, step 2.

### 7.2 Build it (own account)

Use part 6, step 3, for each session of the plan. **Do not merge yet.** The commands after each session push the branch `milestone-2` to GitHub. The Maket account gets it from there.

### 7.3 Get the new version (Maket account)

Switch to the Maket account. **The first time only,** set the name for commits and copy the repository. It is public, so you need no sign-in:

```bash
git config --global user.name "<your name>"
git config --global user.email "<your personal address>"
git clone https://github.com/mpurbo/maket.git ~/maket
```

Then get the branch that you want to try:

```bash
cd ~/maket
git switch milestone-2 && git pull
pnpm install --frozen-lockfile
claude --version          # expect: 2.1.302 or later. If not, do 5.2 first
claude auth status        # expect: "loggedIn": true
```

Make an empty project for the example:

```bash
mkdir -p ~/tmp/maket-notes && cd ~/tmp/maket-notes
git init -b main && git commit --allow-empty -m "start"
```

**Make a shared folder,** and write it in the settings. This replaces the settings that were there:

```bash
mkdir -p /Users/Shared/maket
mkdir -p ~/Library/Application\ Support/Maket
cat > ~/Library/Application\ Support/Maket/settings.json <<'END'
{ "sharedFolder": "/Users/Shared/maket" }
END
```

With a plan there is no spending limit. If you want one, add `"spendingLimitUsd": 20` to the settings.

**Start Maket with the real Claude Code:**

```bash
cd ~/maket
node packages/cli/src/main.ts serve ~/tmp/maket-notes
```

It prints the address of the Build Dashboard, which begins with `http://127.0.0.1:4747/`. Leave this terminal window open. When the port is in use, add `--port 4748`.

**Bring the address to your own account.** In a second terminal window of the Maket account:

```bash
echo '<the address, with its token>' > /Users/Shared/maket-address.txt
```

Then send the request from this second window. From here on, real agents work and use your plan:

```bash
cd ~/maket
node packages/cli/src/main.ts request ~/tmp/maket-notes examples/notes/request.md
```

### 7.4 Try it

Switch to your own account. **Switch, do not sign out.** Then open the Build Dashboard:

```bash
open "$(cat /Users/Shared/maket-address.txt)"
```

Press **Turn on notifications** at the bottom, and keep the tab open. The address stays the same for this project, so make a bookmark. Delete the file the next time you are in the Maket account, because every account on the Mac can read it.

| Do this | Where | It must be true |
|---|---|---|
| At the first proposal, press "Request changes" and write: Add a feature "Remove a note" | Own account, browser | Proposal 2 shows this feature in the parts that it concerns |
| Approve, and let it build | Own account, browser | The request is complete, and you only used the browser |
| While a task is being built, turn off Wi-Fi for 10 minutes | Own account | The Build Dashboard says why it waits. It continues by itself, and no attempt is counted as failed |
| Close the lid for 10 minutes | | The same. Afterwards, the line "Time" of the Build Dashboard says that the request stood still for about 10 minutes |
| While a task is being built, run `claude auth logout`. Wait some minutes, then start `claude` and sign in again | Maket account, second terminal window | You get one notification that Maket waits, at the latest when the next agent starts. Then it continues by itself, and no attempt is counted as failed |
| After the example is complete, send a second request that needs a program which this Mac does not have. The steps are below this table, under "A missing program" | Both accounts | The task says what is missing. After **Try again** it continues, and no attempt is counted as failed |
| While a task is being built, stop Maket with Ctrl+C and start it again | Maket account, first terminal window | It continues, and no task is merged twice |
| When the example is complete, open `/Users/Shared/maket/maket-notes`, and start the product. The steps are below this table, under "Start the product" | Own account | The folder holds the files of the product, without a folder `.git`. You can add, list and remove a note |
| Nothing. A session compared the interface to agents, the prompts and the session code with milestone 1b, and searched all code for the name, to see if another agent could replace Claude Code. This is test S7 | | Done on 2026-12-28, and it passes. Only the start code and test files name Claude Code there, and the simulated agent takes its place through one line in `packages/cli/src/serve.ts`. The test `packages/cli/src/harness-names.test.ts` checks the names each time |

#### A missing program

You take nothing away. You ask for something that needs ImageMagick, so the agent must stop and tell you. Do this after the example is complete, and not during its build. It uses some of your plan.

**Maket account:**

1. Stop Maket with Ctrl+C.
2. Run `command -v brew`. If it prints nothing, run this, so that this account finds the programs of Homebrew:

   ```bash
   echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zshrc
   ```

3. Open a **new** terminal window. There, `command -v brew` must print a path, and `command -v magick` must print nothing.
4. Start Maket in this window:

   ```bash
   cd ~/maket
   node packages/cli/src/main.ts serve ~/tmp/maket-notes
   ```

5. Send the request from a second window:

   ```bash
   cat > ~/tmp/picture.md <<'END'
   Add a command `notes picture <file>` that writes all notes as a PNG picture. Use the program `magick` of ImageMagick for it, and no package. The tests must call the real program.
   END
   cd ~/maket
   node packages/cli/src/main.ts request ~/tmp/maket-notes ~/tmp/picture.md
   ```

**Own account:**

6. Approve the proposal on the Build Dashboard. The address is the same as before.
7. Wait for the card "The agent is missing something". It names `magick`.
8. Run `brew install imagemagick`.
9. **Maket account:** give ImageMagick a font. The ImageMagick of Homebrew has none on a Mac, and then it can't draw text:

   ```bash
   mkdir -p ~/.config/ImageMagick
   cat > ~/.config/ImageMagick/type.xml <<'END'
   <typemap><type name="Default" fullname="Helvetica" family="Helvetica" style="Normal" stretch="Normal" weight="400" format="ttf" glyphs="/System/Library/Fonts/Helvetica.ttc"/></typemap>
   END
   magick -list font         # must print "Font: Default"
   ```

10. **Own account:** press **Try again**.

Without step 9, some agents choose a font themselves, and others stop once more and ask for one. Both are correct.

An agent decides itself how it reports a missing program. If the card does not appear, that is not your mistake. Write in your feedback what the agent did.

#### Start the product

Code that agents wrote can reach your files when you start it in your own account. So read it first, or start it in the Maket account. A session read the code of the run of 2026-12-28, except its tests, and found nothing harmful. After another request or another run, the code is different, and this does not count for it.

In the first terminal window, start the service:

```bash
cd /Users/Shared/maket/maket-notes
NOTES_PORT=4318 node service/main.mjs
```

In a second window, use it:

```bash
cd /Users/Shared/maket/maket-notes
export NOTES_URL=http://127.0.0.1:4318
node cli/notes.mjs add "Buy milk"
node cli/notes.mjs list
node cli/notes.mjs remove 1       # the number that "add" printed
```

Stop the service with Ctrl+C. It keeps the notes in `~/.notes/notes.jsonl`.

**Do not leave out the port.** The product uses 4747 when you name no other, and Maket uses that port already. Without `NOTES_URL`, the command line tool then talks to Maket and prints an error that does not say so.

These commands are for the run of 2026-12-28. An agent can choose other file names in another run. Then look in `maket/description/parts` in the folder of the product. The product of that run has no guide. Since milestone 3b, Maket writes one for each product.

The example is small. If a request is complete before you have tried everything, delete its run data with the command of part 3, but in the Maket account and in `~/maket`. Then send the request again.

A usage limit is difficult to cause on purpose, so its first real test comes in part 10.

### 7.5 When something fails

Expect this. It is the first time that a real agent works in Maket.

**Maket account:** stop Maket with Ctrl+C. Copy what happened to the shared folder, without the token:

```bash
mkdir /Users/Shared/maket-run
cp -R ~/Library/Application\ Support/Maket /Users/Shared/maket-run/data
cp -R ~/tmp/maket-notes /Users/Shared/maket-run/project
rm -f /Users/Shared/maket-run/data/*/token
chmod -R a+rX /Users/Shared/maket-run
```

**Own account:** start a session in `~/git/maket`, on the branch `milestone-2`, and paste:

```text
I tried milestone 2 in the Maket account. I did this: <what you did>. I expected: <what>. It did this: <what you saw>.
The run data is in /Users/Shared/maket-run/data, and the project in /Users/Shared/maket-run/project. Read them, and do not change them.
Use superpowers:systematic-debugging. Repeat the problem in a failing test with the simulated agent, then fix it on this branch. Do not push.
```

Run the checks of part 6, step 3, which also push. If only the second request failed, continue with "Repeat only the second request" below. Otherwise, in the **Maket account**:

```bash
rm -r /Users/Shared/maket-run
cd ~/maket && git pull && pnpm install --frozen-lockfile
```

Start Maket again and repeat the test.

#### Repeat only the second request

Use this when the example is complete, and the request of "A missing program" failed. The code of the example stays in main, so you do not build it again. **Leave ImageMagick installed.** You test only if the request completes. To see the card for a missing program once more, run `brew uninstall imagemagick` first.

**Maket account:**

1. Stop Maket with Ctrl+C.
2. Put the copy of the last run aside, and get the fix. You can use the copy for your feedback:

   ```bash
   mv /Users/Shared/maket-run /Users/Shared/maket-run-1
   cd ~/maket
   git switch milestone-2 && git pull
   pnpm install --frozen-lockfile
   git log --oneline -5      # the fix must be in this list
   ```

3. Delete the run data, **without** `--restore-main`. Type `maket-notes` when it asks for the name:

   ```bash
   node packages/cli/src/main.ts delete-run-data ~/tmp/maket-notes
   ```

   It says that a branch `maket/...` stays. That is correct. The branch holds the work of the failed request and disturbs nothing.
4. Start Maket. If `magick -list font` prints nothing, first do step 9 of "A missing program":

   ```bash
   command -v magick         # must print a path
   magick -list font         # must print "Font: Default"
   node packages/cli/src/main.ts serve ~/tmp/maket-notes
   ```

5. The address has a new token, because the old one was part of the run data. **Your bookmark no longer works.** In a second window, write the new address in the file, and send the request:

   ```bash
   echo '<the new address, with its token>' > /Users/Shared/maket-address.txt
   cd ~/maket
   node packages/cli/src/main.ts request ~/tmp/maket-notes ~/tmp/picture.md
   ```

   If `picture.md` is gone, make it again with step 5 of "A missing program".

**Own account:**

6. Open the new address, and make a new bookmark:

   ```bash
   open "$(cat /Users/Shared/maket-address.txt)"
   ```

7. Approve the proposal, and let it build. The run of 2026-12-28 worked for about 20 minutes until it stopped.

**It must be true:** the request is complete, and no task was refused because its tests pass before the change. The features of the example say "No record", because their records are deleted. Their code is still there.

Afterwards, delete `/Users/Shared/maket-address.txt` in the Maket account.

This works only after a request that is not complete. A complete request is in main. Then delete the run data with `--restore-main`, as part 3 shows, and begin again with the example.

### 7.6 Feedback, merge, update

1. **Own account:** write `docs/feedback/milestone-2.md`, and do part 6, steps 5 and 6.
2. **Maket account:** do part 6, step 7. From now on, it uses `main` again.

---

## Part 8a: Milestone 3a, pages that people can read

Each feature, contract and part has a page, with a diagram where the steps are many or long. Another agent reads each proposal before you do. The plan is `docs/superpowers/plans/2026-12-29-milestone-3a.md`.

**Before you try it:** find an engineer who is not a native English speaker and has never seen Maket.

There are two trials. Do both before you merge.

### 8a.1 Try it with the simulated agent (own account)

This costs nothing. Get the branch first, as in part 6, step 4, and start the example as in "Run the example" of `README.md`. If you have run it before, delete its run data first, as in step 7 there.

| Do this | It must be true |
|---|---|
| Run the example again with the answer "In memory". Read the Build Dashboard, one feature and one contract | You can say which parts exist and what passes between them, without reading code |
| Give the overview and one feature page to the other engineer. Explain nothing | They can explain both. They mark each word or sentence that they read twice. This is test S5 |
| Begin the example again, and choose "In a file" | Proposal 2 shows what the reader did not understand, under "Not clear" beside the page "List all notes". You can approve it all the same |
| Open "Run health" after the request is complete | You can say how long Maket worked and how long it waited for you |

**Maket's own pages have a flow and a sequence,** which the example does not have, because its steps are few. They are also good pages for the other engineer. Look at them in a copy, because Maket reads the branch `main`, and the pages are not there before the merge. Stop the example first, and run this in the folder of Maket:

```bash
git clone . ~/tmp/maket-copy
git -C ~/tmp/maket-copy switch -C main
node packages/cli/src/main.ts serve ~/tmp/maket-copy --simulated-agent examples/notes/script.ts
```

Open "Get a proposal" and "Build a task". Every feature says "No record", because no request has built it. Do not send a request there: the script belongs to the example. Afterwards, stop it with Ctrl+C and delete the copy:

```bash
node packages/cli/src/main.ts delete-run-data ~/tmp/maket-copy
rm -rf ~/tmp/maket-copy
```

### 8a.2 Try it with the real agent (Maket account)

**This is the first time that a real agent writes pages with the new instructions.** Until now, only the reader was tried with the real Claude Code. The templates, the check of the pages and the second writing ran with the simulated agent only.

**1. Own account:** push the branch, so that the Maket account can get it.

```bash
cd ~/git/maket
git push origin milestone-3a
```

**2. Maket account:** get the branch. Do this only when no request is active in any project, and stop Maket first.

```bash
cd ~/maket
git fetch && git switch milestone-3a && git pull
pnpm install --frozen-lockfile
claude auth status        # expect: "loggedIn": true
```

**3. Write the settings.** This replaces the settings that were there, so keep other ones that you need:

```bash
mkdir -p /Users/Shared/maket
mkdir -p ~/Library/Application\ Support/Maket
cat > ~/Library/Application\ Support/Maket/settings.json <<'END'
{ "sharedFolder": "/Users/Shared/maket", "models": { "reader": "sonnet" }, "spendingLimitUsd": 10 }
END
```

The limit counts for each request, and it is an estimate. In the first complete run, one request needed 5.86 dollars. When the limit is reached, Maket waits, and you can raise it on the Build Dashboard.

**4. Make a new, empty project and start Maket.** Leave this terminal window open:

```bash
mkdir -p ~/tmp/maket-pages && cd ~/tmp/maket-pages
git init -b main && git commit --allow-empty -m "start"
cd ~/maket
node packages/cli/src/main.ts serve ~/tmp/maket-pages
```

**5. Send the first request** from a second terminal window. From here on, real agents work and use your plan:

```bash
echo '<the address, with its token>' > /Users/Shared/maket-address.txt
cd ~/maket
node packages/cli/src/main.ts request ~/tmp/maket-pages examples/notes/request.md
```

**6. Own account:** open the Build Dashboard, read the proposal, and decide. Then let it build.

```bash
open "$(cat /Users/Shared/maket-address.txt)"
```

**7. Maket account: when the request is complete, send a second one.** It changes pages that exist already, so this is the first proposal with marks on pages that a real agent wrote:

```bash
cat > ~/tmp/delete-note.md <<'END'
Add a way to delete a note by its number. When there is no note with this number, say so.
END
cd ~/maket
node packages/cli/src/main.ts request ~/tmp/maket-pages ~/tmp/delete-note.md
```

| Do this | It must be true |
|---|---|
| Read each proposal before you approve it | You understand every page without the code. You know what the second proposal changes, and pages that have nothing to do with it are not changed |
| Look at how each page shows its steps | Short and simple steps are a numbered list. Many or long steps are a diagram, and you can read it |
| Read each remark "Not clear" | It names something that is really not clear. Count the useful remarks and the others |
| Read the pages again when both requests are complete | They say what the product does |

**8. Maket account: see what the proposals needed.** This prints, for each request, every time that a proposal was written, checked or read:

```bash
node - ~/Library/Application\ Support/Maket/maket-pages-*/log.jsonl <<'END'
const lines = require("node:fs").readFileSync(process.argv[2], "utf8").trim().split("\n");
for (const { data: d } of lines.map((line) => JSON.parse(line))) {
  if (d.kind === "change-requested") console.log(`\nRequest: ${d.text.trim().split("\n")[0]}`);
  if (d.kind === "session-ended" && /^(shape|read):/.test(d.effect)) console.log(d.effect, d.outcome, d.costUsd === undefined ? "cost not known" : `${d.costUsd.toFixed(2)} dollars`);
  if (d.kind === "proposal-checked") console.log(d.effect, d.problems.length === 0 ? "no problems" : d.problems.map((p) => `\n  - ${p.where}: ${p.what}`).join(""));
}
END
```

`shape` is the writing of a proposal, `check-proposal` is the check by code, and `read` is the reader. The first number is the proposal, and the second one is the attempt.

| What you see | What it means |
|---|---|
| `shape:1:2` after a check with problems | The agent did not follow the rules for pages, and wrote again |
| `shape:1:2` after `read:1:1` | The reader found something that was not clear. The cost of this line is the cost of the second writing, which nobody has measured before |
| The same problem in several attempts | The instructions or the check need a correction. Put it in the feedback |

When something fails, do part 7.5, with `maket-pages` in place of `maket-notes` and `milestone-3a` in place of `milestone-2`.

**Repeat it after a fix.** First push the fix in your own account. Then, in the Maket account, stop Maket with Ctrl+C and run this. Type `maket-pages` when it asks for the name:

```bash
cd ~/maket
git switch milestone-3a && git pull
pnpm install --frozen-lockfile
git log --oneline -5      # the fix must be in this list
node packages/cli/src/main.ts delete-run-data ~/tmp/maket-pages
node packages/cli/src/main.ts serve ~/tmp/maket-pages
```

Continue with step 5, because the address has a new token. An agent writes a new proposal, so read it again. When the first request was complete before, its code stays in main, and you continue with step 7.

When everything is complete, delete `/Users/Shared/maket-address.txt` in the Maket account.

### 8a.3 Feedback, merge, update

1. **Own account:** write `docs/feedback/milestone-3a.md`. Put these things in it:
   - the words and sentences that the other engineer marked, and your own. Add a word to the word list only when it can confuse others too;
   - what the command of step 8 printed;
   - how many remarks "Not clear" were useful, and if the second writing was worth its cost.
2. Do part 6, steps 5 and 6. Repair what is wrong on this branch before you merge.
3. **Maket account:** do part 6, step 7.

---

## Part 8b: Milestone 3b, the conversation, source documents and the guide

You can ask about a proposal, send a document with requirements, see what each agent does now, and follow a guide that Maket has tried. The plan is `docs/superpowers/plans/2026-12-31-milestone-3b.md`.

There are three trials. Do all of them before you merge.

### 8b.1 Follow the guide of the example (own account)

This is test S6. It costs nothing. Run these commands in the folder of Maket, on the branch `milestone-3b`:

```bash
cd ~/git/maket
git switch milestone-3b && pnpm install --frozen-lockfile
mkdir -p ~/tmp/maket-guide
git -C ~/tmp/maket-guide init -b main && git -C ~/tmp/maket-guide commit --allow-empty -m "start"
node packages/cli/src/main.ts serve ~/tmp/maket-guide --simulated-agent examples/notes/script.ts
```

Open the address that it prints. Send the request from a second terminal window:

```bash
cd ~/git/maket
node packages/cli/src/main.ts request ~/tmp/maket-guide --source examples/notes/requirements.md
```

Approve with the answer "In memory", and wait until the request is complete. This takes less than half a minute. Then go to the project, open **Guide** on the Build Dashboard, and do only what it says:

```bash
cd ~/tmp/maket-guide
```

| Do this | It must be true |
|---|---|
| Follow the guide from step 1 to the end, and use nothing else | The product runs, and each step shows what the guide says. This is test S6 |
| Read the note at the top of the guide | It says which steps Maket has run, and which step needs a person |

Stop the service as the guide says, before you continue. The next check of a guide needs its port.

### 8b.2 A question, an extra answer and the live view (own account)

This costs nothing too. Stop Maket with Ctrl+C, and begin again. Type `maket-guide` when it asks for the name:

```bash
cd ~/git/maket
node packages/cli/src/main.ts delete-run-data ~/tmp/maket-guide --restore-main
node packages/cli/src/main.ts serve ~/tmp/maket-guide --simulated-agent examples/notes/script.ts
```

Send the same request as in 8b.1, and open the new address. The simulated agent has one answer for every question.

| Do this | It must be true |
|---|---|
| Before you approve, press **Ask a question** and send "Why is there a service?" | The answer appears below "Your questions about this proposal". The proposal is still number 1 and still waits |
| Read "Your source document" | 6 of 10 entries are in the proposal. You can say why each of the other 4 is not |
| At the decision "Use the service on one computer only", press **You should have told me** | The button shows that your answer is recorded, and you can take it back. The request does not change |
| Approve, and watch "What the agents do now" | You can say what each agent does, and why the first attempt of the command line tool failed |
| When the request is complete, open the conversation, the coverage and run health | The conversation holds everything that you sent, in its order. The coverage says where each entry is. Run health lists your extra answer |

### 8b.3 A source document with the real agent (Maket account)

**This costs money or a part of your plan.** The limit is 10 dollars for the request. Until now, the real agent has written coverage lists, answers and guides only in an experiment, so expect something new.

**1. Own account:** push the branch.

```bash
cd ~/git/maket
git push origin milestone-3b
```

**2. Maket account:** get the branch. Do this only when no request is active in any project, and stop Maket first.

```bash
cd ~/maket
git fetch && git switch milestone-3b && git pull
pnpm install --frozen-lockfile
claude auth status        # expect: "loggedIn": true
```

**3. Write the settings.** This replaces the settings that were there, so keep other ones that you need:

```bash
mkdir -p /Users/Shared/maket
mkdir -p ~/Library/Application\ Support/Maket
cat > ~/Library/Application\ Support/Maket/settings.json <<'END'
{ "sharedFolder": "/Users/Shared/maket", "models": { "reader": "sonnet" }, "spendingLimitUsd": 10 }
END
```

**4. Write the document.** Use this one, or one of your own with one or two pages and 10 requirements:

```bash
cat > ~/tmp/books.md <<'END'
# Lending books in the office

Our office has a shelf with about 200 books. Until now, people wrote on a sheet of paper who has which book.

## Books

- A person can add a book with its title and its author from the terminal. The tool prints the number of the book.
- The list shows each book with its number, its title, and who has it until when.
- A person can search for books by a part of the title.

## Lending

- A person can lend a book to somebody, with the number of the book and the name of the borrower.
- A loan lasts four weeks.
- When a book is lent out and somebody else wants it, this person is put on a waiting list. When the book comes back, it is reserved for the first person on the list for three days. After that, it is reserved for the next one.
- A person can mark a book as returned.
- A person can extend a loan once, but not when somebody waits for the book.

## Technology

A small service keeps the books and the loans. The command line tool talks to it over HTTP, and never reads the data in another way.

## Later

The borrower gets an email two days before the loan ends.
END
```

**5. Make a new, empty project and start Maket.** Leave this terminal window open:

```bash
mkdir -p ~/tmp/maket-books && cd ~/tmp/maket-books
git init -b main && git commit --allow-empty -m "start"
cd ~/maket
node packages/cli/src/main.ts serve ~/tmp/maket-books
```

**6. Send the document** from a second terminal window. From here on, real agents work:

```bash
echo '<the address, with its token>' > /Users/Shared/maket-address.txt
cd ~/maket
node packages/cli/src/main.ts request ~/tmp/maket-books --source ~/tmp/books.md
```

**7. Own account:** open the Build Dashboard, read the proposal, ask at least one question, and decide.

```bash
open "$(cat /Users/Shared/maket-address.txt)"
```

| Do this | It must be true |
|---|---|
| Compare the document with "Your source document" in the approval | Each of the 10 requirements is in one of the groups, and you agree with the group. The first paragraph is "Not a requirement" |
| Look at the steps of a page, if one has a diagram | You can read it. The diagrams of a real agent were never judged before |
| Look at "Decisions in this proposal" | For each decision you can say if it came from the document, from you or from the agent |
| Watch "What the agents do now" for some minutes | You can say what each agent does, without the terminal |
| **Maket account:** follow the guide when the request is complete, in the folder `~/tmp/maket-books` | The product runs, with no help beyond the guide. The guide begins with a warning |
| Open run health | You can see what the questions and the guide used |

When the limit is reached, Maket waits, and you can raise it on the Build Dashboard. When something fails, do part 7.5, with `maket-books` in place of `maket-notes` and `milestone-3b` in place of `milestone-2`.

When everything is complete, delete `/Users/Shared/maket-address.txt` in the Maket account.

**The suite for the real agent has one session that nobody has run yet,** "uses a tool". It checks that the reports of the live view still have the same form. When you want to run it, each of its sessions may cost at most 0.25 dollars, and all together less than 2 dollars:

```bash
cd ~/maket
node --test adapters/harness-claude-code/src/real.ts
```

**Test S5 stays open.** It needs another engineer who is not a native English speaker, as part 8a.1 describes. Do it as soon as somebody is available, at the latest in part 10.

### 8b.4 Feedback, merge, update

1. **Own account:** write `docs/feedback/milestone-3b.md`. The headings are there already.
2. Do part 6, steps 5 and 6. Repair what is wrong on this branch before you merge.
3. **Maket account:** do part 6, step 7.

---

## Part 9: Milestone 4, the full build loop

**Before you plan:** decide which programming languages the first real product will use, for all of its parts. Your private notes hold the choice. For each language other than TypeScript, the plan must answer three questions:

1. **Can the test command write a JUnit report in which the name of each test holds the id of the behaviour?** Without this, Maket refuses every task in that language.
2. **Who refuses a forbidden import, the compiler or Maket?** When the modules of a part are separate packages, some compilers do it already. Then Maket only needs to read which dependencies are declared. Without any check, the Build Dashboard says "imports not checked" and the run continues.
3. **How long does the test command take when nothing is built yet?** Each task works in its own folder, and the limit for a command is 10 minutes.

Tell the planning session only the names of the languages.

**Plan it** with the text of step 1. This milestone is large, so expect two plans. A good division is:

- **4a, changes to the structure:** structural changes during a run, merge groups, contract compatibility, the import check for each language of the first product, a behaviour that belongs to several parts.
- **4b, quality and endings:** sampled and double reviews, splitting a task, proofs for setup and restructuring tasks, human checks, approval of spending, closing without unfinished tasks, the release check.

**What milestone 2 has already:** a failed review is repeated. A task can wait for the owner when an agent is missing something. Queued human checks and approvals of spending should work in the same way. The spending limit of milestone 2 counts only the cost of the agents, and not money that a task spends.

**The plan must contain** a second example project with at least three parts, and one scripted case for each new rule. For example: a task that needs a changed contract, a test that was made weaker, a failed task, and a merge that breaks another part.

**Try it:**

| Do this | It must be true |
|---|---|
| Start each scripted case and watch the Build Dashboard | You can say what happened and why, from the Build Dashboard only |
| Run the second example with the real Claude Code, and leave it alone for a night with the lid open | In the morning the request is complete, or it waits for something that only you can decide |
| Read the view of run health | You can see tokens and time per task, and what the reviews found |

**Do not start part 10 while a run needs you for something that Maket could have decided.** The first product is much larger, and the same questions would come many times.

---

## Part 10: The first real product

This is test S1 of the design. Nothing is built in Maket's repository here. **Maket works, and you watch.**

**The details of the product are in your private notes, not here,** because this repository is public. They are in the private repository that holds the product's requirements, in the folder `maket`. Its `README.md` uses the same numbers as this part. It holds the texts of the requests, the answers to the questions that you can expect, and the structure that you should see.

**The first user journey is built with two requests:**

| Request | What it builds | Why |
|---|---|---|
| 1 | The shortest complete path through all top-level parts | It shows early if the structure is right, and if app builds work without a person |
| 2 | The rest of the first user journey | Test S1 passes only after this one |

The cost of two requests is that you may have to approve the structure twice.

**10.1 Prepare the Maket account.**

- Update Maket (part 6, step 7).
- Read the settings in `README.md`. Set `sharedFolder`, so that you can read the product from your own account, and decide on a spending limit. Look in your Claude account whether usage credits are on: then work after the plan limit can cost money, and Maket may not wait.
- Install what the product needs. When an agent is still missing something, Maket tells you, and the task continues after "Try again". For an iOS app: Xcode with a simulator. For an Android app: Android Studio with an emulator. Accept the Xcode licence from your own account, because it needs an administrator.
- Set the name and email for commits: `git config --global user.name "<your name>"` and `git config --global user.email <your personal address>`.
- If the product needs Docker, run it inside the Maket account. Don't use the Docker of your own account, because its containers can read your files.

**10.2 Give it the requirements.** In the Maket account, make an empty git repository for the product. Copy the requirements into it through `/Users/Shared`, and commit them. Then delete the copy in `/Users/Shared`, because every account on the Mac can read that folder.

**10.3 Send request 1.** Give Maket the whole requirements document, so that the structure also fits what comes later. The request says what to build now. Everything else is deferred.

**10.4 Answer the questions and approve the structure. Take your time here.** This is the one approval that always waits for you, and a mistake here is the most expensive one. Before you approve, check:

1. Can I explain each part in one sentence?
2. For each contract: who produces it, who uses it, and what happens when the other side can't be reached?
3. Which requirements were deferred or dropped in the coverage list?
4. Which temporary solutions will be used?

If one answer is not clear, ask in the conversation. Do not approve yet.

**10.5 While it runs,** open the Build Dashboard about once a day, and decide what stands under "Action required".

**When something goes wrong, repair Maket, not the product.** If you correct the product by hand, the test shows nothing. Write down what happened. Then start a session in your own account, in Maket's repository, and paste:

```text
Maket did this in a real run: <what happened, in general words, without the product's name>.
Use superpowers:systematic-debugging. Repeat the problem with the simulated agent in a failing test, then fix it on a new branch. Do not push.
```

The rule of part 6, step 7 has one exception here: a fix may be needed while a request is active. In that case ask the session if the fix changes how the log is read, and make a copy of the project and of Maket's log before you update.

**10.6 Check request 1 before you send request 2.**

| Do this | It must be true |
|---|---|
| Use the app in the simulator | The path of request 1 works from start to finish |
| Look at the builds of the app | They succeeded, and no person helped |
| Read the page of each part and contract | You still agree with the structure. If not, change it now, while the product is small |
| Read the view of run health | You can say how many tokens one task costs. Compare this with the limits of your Claude subscription before you start the larger request. The Build Dashboard also shows an estimate of the cost |

**10.7 Send request 2.** It adds to a system that already exists, and Maket gets its full support for this only in milestone 5. If Maket changes pages or parts that the request does not concern, stop. Build milestone 5 first, then send request 2 again.

While request 2 runs, do each of these once:

| Do this | It must be true |
|---|---|
| Restart the Mac, and sign in to the Maket account | The run continues |
| Turn off the network for 10 minutes. Later, close the lid for 30 minutes | The run continues by itself |
| Let it reach a usage limit | The Build Dashboard says until when Maket waits. It continues by itself, with the same sessions, and no attempt is counted as failed. Until now this was tested only with prepared data. If it does not work, keep the log of Maket for the session that repairs it |
| Stay away for a day, then open the Build Dashboard for five minutes | You can say which parts exist, what passes between them, and what changed. This is test S4 |

**10.8 It is finished when:**

- the first user journey works in the simulator of the first platform;
- the Build Dashboard lists every temporary solution that is still in use;
- you can follow the guide and run the product, in the account that you choose. Its programs were written by agents, so read the warning at the beginning of the guide;
- the description has fewer words than the code (test S8). Run this in the product, with the folder of the requirements in place of `context`:

```bash
git ls-files -z -- 'maket/description' | xargs -0 cat | wc -w
git ls-files -z -- ':!maket' ':!context' ':!*lock*' ':!*.png' ':!*.jpg' | xargs -0 cat | wc -w
```

**10.9 Write feedback** in `docs/feedback/first-product.md`, without names or content of the product. Keep the details in your private notes.

---

## Part 11: Milestone 5, intake

**Before you plan:** part 10 is finished. Have two things ready: the text of request 3 from your private notes, which is a small feature that was left out of part 10, and one real defect of the product.

**Plan it** with the text of step 1. **The plan must contain** the way in for a feature and the way in for a bug. Its tests use the example projects. They must show that pages, parts and tests that the request does not concern stay the same.

**Try it on the first product:**

| Do this | It must be true |
|---|---|
| Bring in the feature as a request | Only the pages and parts that it concerns change. Check with `git diff --stat <commit before> main`. This is test S2 |
| Report the defect | There is a new test that failed before the fix. The description did not change |
| Ask for something that contradicts an earlier decision | Maket asks you before it builds |
| If the product has a second platform, ask for its app | Maket asks you to approve one new top-level part. The contracts and the other parts stay the same |

---

## Part 12: Milestone 6, adopt

**Before you plan:** prepare the test project. It is the meeting-rooms example in the public HSDD repository, in `docs/tutorial/meeting-rooms/execute`, without its documents. This needs a session of its own, because eight files outside the document folders (tests, end-to-end tests and a web test helper) read examples from `hsdd/`. Start it in your own account, in an empty folder outside both repositories, and paste:

```text
Copy ~/git/hsdd/docs/tutorial/meeting-rooms/execute to ./project, without node_modules, and make it a new git repository.
Remove every document about how it was designed: hsdd/, hsdd-context/, docs/ and .claude/, and comments that name a phase, an ADR or an RFC.
Some tests read example files from hsdd/. Move only those examples next to the tests that use them, under names that do not say which contract they belong to. Do not keep the schemas. Remove a test only if it can't work without a schema, and list each one that you remove.
All remaining tests must pass. Then write ./answer.md, outside the project: the top-level parts and the contracts between them, taken from the original documents.
```

Keep `answer.md` in your own account. Maket must not see it. The project needs Node 24.2 or later and Docker, so install both in the Maket account.

**Plan it** with the text of step 1. **The plan must contain** the scanner for routes, events and tables, the status "observed" and "guessed" for behaviours, and the list of what Maket could not read.

**Try it:**

| Do this | It must be true |
|---|---|
| Adopt the prepared project | Maket finds the same top-level parts and contracts as `answer.md`. It lists and explains each difference, and you judge the list. This is test S3 |
| Look at the project's code afterwards | Adopt changed no code |
| Adopt a copy of one of your own projects that has no such documents | You recognise your system in the overview |
| Bring in one small feature in that copy | The first request adds tests for the behaviours that it touches |

---

## Part 13: After milestone 6

The first project is finished when all eight tests of design section 12 have passed:

| Test | S1 | S2 | S3 | S4 | S5 | S6 | S7 | S8 |
|---|---|---|---|---|---|---|---|---|
| Part | 10 | 11 | 12 | 10 | 8a, 10 | 8b, 10 | 7 | 10 |

After that come the future directions of design section 13. Each one is a project of its own with its own design, so it starts with a conversation and not with a plan. The design proposes to begin with the reviewer from another company, because it is the smallest one and it improves quality where no person checks:

```text
Use superpowers:brainstorming to design the first future direction of Maket: a reviewer that runs on another harness (design section 13, row 1).
Read the design, docs/open-points.md, everything in docs/feedback, and the code. Do not build anything yet.
```

When the design is approved, use the steps of part 6 again.

---

## Rules to remember

- **This repository is public.** No private product names, organisation names or account names, in files or in commit messages.
- **Maket and its sessions never push.** Only you do.
- **One thing at a time.** Do not run two sessions in this directory at once.
- **If you feel lost, stop and ask for an explanation in plain words.** That is the problem Maket has to solve, so it is useful feedback. Write it down.
