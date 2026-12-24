# Runbook: from the plan to the first real run

Follow the parts in order. Each part says what to do, what you should see, and when to stop.

| Part | What happens | Who works |
|---|---|---|
| 1 | Prepare | you, about 10 minutes |
| 2 | Build milestone 1 | Claude, in three sessions |
| 3 | Try it and write down what you think | you, about 30 minutes |
| 4 | Finish milestone 1 | you, about 10 minutes |
| 5 | Create and test the separate macOS account | you, about 1 hour |
| 6 | Plan and build milestone 2 | Claude, with your review |
| 7 | What comes later | |

**The new macOS account is needed only in part 5.** Milestone 1 uses a scripted fake in place of a real agent, so it runs in your own account.

- Design: `docs/superpowers/specs/2026-12-24-maket-design.md`
- Plan: `docs/superpowers/plans/2026-12-24-milestone-1.md`

---

## Part 1: Prepare

**1.1 Ask now whether you may add a macOS account.** If an organisation manages this Mac, ask its IT team if you may add a standard (not administrator) account that runs a coding agent for days. The answer can take time, and part 5 needs it. If the answer is no, continue with parts 2 to 4 and tell Claude in part 5. The design then needs another way to protect your files, such as another Mac.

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

Session 3 gives you the exact commands, and `README.md` holds them too. If they differ from the ones here, use those.

**3.1 Make an empty project outside this repository.**

```bash
mkdir -p ~/tmp/maket-notes && cd ~/tmp/maket-notes
git init -b main && git commit --allow-empty -m "start"
```

**3.2 Start Maket,** and open the address that it prints:

```bash
cd ~/git/maket
node packages/cli/src/main.ts serve ~/tmp/maket-notes --fake examples/notes/script.ts
```

**3.3 Send the request** from a second terminal:

```bash
cd ~/git/maket
node packages/cli/src/main.ts change ~/tmp/maket-notes examples/notes/request.md
```

**3.4 In the browser:** answer the question about storage, approve the structure, and watch the parts change until the change is closed. One item stays in your list: the stand-in for the file store. That is correct.

**3.5 Test the restart.** Do 3.1 to 3.3 again with another folder. While tasks are being built, stop Maket with Ctrl+C and start it again. It must finish the work.

**3.6 Write down what you think** in `docs/feedback/milestone-1.md`. Short notes are enough:

1. Without reading code, could you say which parts exist, what passes between them, and what changed?
2. Which words or sentences did you read twice?
3. What did you look for and not find?
4. Open `maket/description/system.md`. Does it explain Maket to somebody new?

**Stop here if the page confuses you.** Tell Claude before you go on. The later milestones build on this page.

---

## Part 4: Finish milestone 1

```bash
cd ~/git/maket
git add docs/feedback && git commit -m "docs: feedback on milestone 1"
git switch main && git merge --ff-only milestone-1
pnpm test
git push origin main
```

Then open the Actions tab of the repository on GitHub. The check must be green on macOS and Ubuntu. If it is red, start a session and paste: `The GitHub check on main fails. Read its log with gh, find the cause and fix it on a branch. Do not push.`

---

## Part 5: The separate macOS account

**When:** after part 4, and with permission from 1.1. Do it before milestone 2 is planned, because the plan needs the results of 5.4.

**5.1 Create it.** In System Settings, open Users & Groups and add a user:

- Type: **Standard**, not Administrator.
- Name: `Maket`. Account name: `maket`.
- A password that you use nowhere else.

In Control Center settings, turn on Fast User Switching. Then you can change accounts without signing out.

**5.2 Sign in to it once and set it up.**

- Skip the Apple Account and iCloud.
- Install Node 22 (nvm works without administrator rights) and pnpm.
- Install Claude Code as described on https://code.claude.com/docs/en/setup, run `claude`, and sign in with your Claude subscription.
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

*Test D: are your files protected?* In the Maket account, run `ls /Users/<your account name>/Documents`. Expect "Permission denied" or "Operation not permitted". Then run `ls -l /Users/<your account name>` and check that no private folder is listed as readable for everyone.

Stop both commands of test A with Ctrl+C, and delete `/Users/Shared/maket-test.txt`.

**5.5 Write the results** in `docs/feedback/account-tests.md`: what you expected, what you saw, for each test. Do not write your account name or your organisation's name, because the repository is public. Commit the file.

---

## Part 6: Milestone 2, with the real Claude Code

**6.1 Plan it.** Start a new session with the command of part 2, and paste:

```text
Use superpowers:writing-plans to plan milestone 2 of Maket: Claude Code as a real harness, running in the separate macOS account.
Read the design, the plan of milestone 1, docs/feedback, and the code as it is now.
The first task must test the facts that the design lists under "To confirm in the first week", with small experiments, before anything depends on them.
Include network loss, sleep, usage limits, and one real run of the example project in place of the script.
This repository is public: never write private names.
Work on a new branch milestone-2. Do not push. Ask me only what you can't decide.
```

**6.2 Review the plan.** Look at three things: does the first task test the open facts, is there a limit on how much a real run may spend, and is anything in it that you did not expect?

**6.3 Build it** as in part 2. Ask the planning session to divide the tasks into sessions and to write the text that you paste for each one.

**6.4 The first real run happens in the Maket account.** The plan of milestone 2 must contain the steps. Update this runbook in the same milestone.

---

## Part 7: What comes later

| Milestone | Content | What you need to prepare |
|---|---|---|
| 3 | Pages, diagrams, writing rules, the conversation, the operator guide | An engineer who is not a native English speaker and can read two pages and mark what is unclear |
| 4 | The full build loop | Nothing |
| First real product | Test S1 of the design, with your private product | Its requirements document, which stays outside this repository. Xcode and Android Studio in the Maket account. Your answers to the costly choices, such as the app framework and the backend platform |
| 5 | Intake | A small feature of that product that was left out |
| 6 | Adopt | A copy of an existing project without its documents |

Each milestone follows the same steps: plan it, review the plan, build it, try it, write down what you think, merge.

## Rules to remember

- **This repository is public.** No private product names, organisation names or account names, in files or in commit messages.
- **Maket and its sessions never push.** Only you do.
- **One thing at a time.** Do not run two sessions in this directory at once.
- **If you feel lost, stop and ask for an explanation in plain words.** That is the problem Maket has to solve, so it is useful feedback. Write it down.
