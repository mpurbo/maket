# Maket

Maket turns a request into tested code with coding agents, and shows you the structure of your system while it happens: which parts exist, how they are connected, and what is built.

The name is Indonesian for an architect's scale model.

## Status

**Milestone 2** is in work. One run goes from a request to tested code in the main branch of your project. The agent is Claude Code, or a simulated agent that returns prepared results from a script.

- Design: [docs/superpowers/specs/2026-12-24-maket-design.md](docs/superpowers/specs/2026-12-24-maket-design.md)
- Maket's description of itself: [maket/description/system.md](maket/description/system.md)
- The terms that Maket uses: [docs/terms.md](docs/terms.md)
- What is open, and the known limits: [docs/open-points.md](docs/open-points.md)

## What you need

- Node 22.18 or later
- pnpm 9
- git

```bash
pnpm install
```

## Choose where Maket runs: a separate account or your own

Agents write tests and build scripts, and Maket runs them for hours while nobody watches. You decide in which macOS account that happens. Maket works in the same way in both, and it does not check which one you use.

| | A separate macOS account (recommended) | Your own account |
|---|---|---|
| Your files, passwords and keys | Out of reach, when your home folder is closed to other accounts | Every program that an agent writes can read, change and delete them |
| Your sign-ins, for example to git or a cloud | Not there, so nothing can be published | Every program that an agent writes can use them |
| A serious mistake, such as a test that deletes the wrong folder | Harms only the work of Maket | Can harm everything that you own |
| Effort | About an hour to set up. You switch accounts now and then | None |

> **Warning about your own account.** Nothing protects your files there. Instructions to an agent are not protection, and neither is the sandbox of an agent. The sandbox of Claude Code covers its shell commands, but not the tests and builds that Maket starts. Programs in the iOS simulator run outside such a sandbox: in a test, one of them read and wrote files in the home folder, although the command that started it was not allowed to.

**If you use your own account,** do it only on a computer that holds nothing that you must not lose or make public. Before you start:

- make a backup, and disconnect it;
- remove the keys and sign-ins that the product does not need, first of all those that can publish or spend money.

**If you use a separate account,** make it a standard account and not an administrator, and do not add your keys or sign-ins to it. Close your own home folder once, from your own account. macOS lets other accounts of the same Mac look into it, and only some folders, such as Documents, are closed:

```bash
chmod 700 ~
```

Part 5 of [RUNBOOK.md](RUNBOOK.md) describes the setup and four tests. A virtual machine can also protect your files without a second account, but nobody has tried Maket in one.

## Start with Claude Code

Read "Choose where Maket runs" first. From here on, agents write and run programs in the account in which you start Maket. To see Maket without a real agent, go to "Run the example".

**1. Install Claude Code, version 2.1.302 or later, and sign in.** Start `claude` once in the account in which Maket will run, and follow its instructions. The sessions of Maket count towards the usage limit of your plan.

**2. Make a project,** a git repository with a branch `main` that has a commit.

```bash
mkdir -p ~/projects/my-product && cd ~/projects/my-product
git init -b main && git commit --allow-empty -m "start"
```

**3. Start Maket** from the folder of this repository, and open the address that it prints.

```bash
node packages/cli/src/main.ts serve ~/projects/my-product
```

When Claude Code is missing, too old or not signed in, Maket says so and does not start.

**4. Write what you want in a file, and send it** from a second terminal.

```bash
node packages/cli/src/main.ts request ~/projects/my-product request.md
```

Then decide on the Build Dashboard, as in the example below. Nothing is built before you approve the structure.

What happens when an agent can't work. The Build Dashboard and `status` say why Maket waits, and until when if that is known:

- **The usage limit of your plan is reached:** Maket waits until one minute after the reset, and the same sessions continue. When the reset is not known, Maket tries again every 15 minutes.
- **The service can't be reached:** Maket asks again after some seconds, later every 5 minutes, and the sessions continue.
- **The computer sleeps:** Work goes on when it wakes up. The time asleep does not count for a time limit. While a request is worked on and the Mac has power, Maket keeps it awake, but not when the lid is closed.
- **The battery is low:** No new agent starts below 20 percent without a power supply. Agents that run already continue.
- **The sign-in has ended, or Claude Code can't be started any more:** Maket notifies you once and waits. The sessions continue some minutes after you signed in again or repaired it. From 7 days before the sign-in ends, the Build Dashboard asks you to sign in again. Maket does not notify you about a crash after which the agent can start again.
- **The agent fails to start or crashes three times in a row:** Maket tells you the reason. Solve it, and press **Try again**.
- **The agent is missing something,** such as a program: Maket tells you what and why. Install it, and press **Try again**.

None of these counts as a failed attempt of a task.

Notifications come from your browser. Press **Turn on notifications** on the Build Dashboard once, and keep it open in a tab.

Rules for the commands of your project, such as its tests:

- They run one at a time, also when several agents work, because they may use the same port or database.
- When they install packages, no script of a package runs, and packages come from the npm registry. A task that adds a package from an address or a git repository fails its check. `trace` shows each new package.

### Settings

The settings are optional. They are in the file `settings.json` in the folder of the run data, which is `~/Library/Application Support/Maket` on macOS. Maket reads them again before each session. A wrong or unknown setting is an error.

```json
{ "models": { "review": "opus" }, "hosts": ["api.example.com"] }
```

| Setting | Default | What it does |
|---|---|---|
| `program` | `null` | The full path of Claude Code. With `null`, Maket finds `claude` through `PATH` |
| `sandbox` | `true` | Limits what the commands of agents can write and which addresses they can reach. With `false`, they can reach everything that the account can reach |
| `tools` | `[]` | More tools of Claude Code that building agents may use, for example `["WebFetch"]` |
| `hosts` | `[]` | More internet addresses that the commands of building agents may reach. The registries of npm, Python and Rust are always allowed |
| `models` | `{}` | The model for `proposal`, `plan`, `build` and `review`. What is left out uses the default of Claude Code |
| `apiKey` | `false` | Pay with an API key in place of a plan |
| `spendingLimitUsd` | `null`, or `20` with `apiKey` | The most that the agents may spend for a new request, in dollars. The cost is an estimate from list prices. At the limit no agent starts, and the Build Dashboard asks you for a higher limit |
| `sharedFolder` | `null` | Not used yet |
| `batteryPercent` | `20` | Without a power supply, no agent starts below this level. Agents that run already continue. Work goes on when the power is connected, or when the level is 5 points higher |
| `traceUrl` | `null` | Not used yet |

## Run the example

The example uses the simulated agent and starts no real one, so you can run it in your own account.

The example project `notes` is a small service that keeps notes, and a command line tool that talks to it. The script `examples/notes/script.ts` holds the prepared results of the simulated agent.

**1. Make an empty project outside this repository.**

```bash
mkdir -p ~/tmp/maket-notes && cd ~/tmp/maket-notes
git init -b main && git commit --allow-empty -m "start"
```

**2. Start Maket** from the folder of this repository, and open the address that it prints. This is the Build Dashboard.

```bash
node packages/cli/src/main.ts serve ~/tmp/maket-notes --simulated-agent examples/notes/script.ts
```

**3. Send the request** from a second terminal, also from the folder of this repository.

```bash
node packages/cli/src/main.ts request ~/tmp/maket-notes examples/notes/request.md
```

**4. Make your decision on the Build Dashboard.** Answer the question about storage. With the recommended answer, press **Approve**. With the other answer, press **Send answer**: the agent then writes a second proposal, and you approve that one.

**5. Watch the build.** It takes less than half a minute.

| Step | Who acts | What goes in | What comes out |
|---|---|---|---|
| 1. Proposal | The agent | The text in `request.md`, and an empty description | Pages for two parts, one contract and the features, and the question "Where should notes be stored?" |
| 2. Your decision | You | The question, and a diagram with the command line tool, the service and the API between them | Your answer and your approval |
| 3. Plan | The agent | The approved description | Three tasks: the service, the command line tool, and the tests of both together |
| 4. Build | One agent for each task | The task, and the pages that it needs | Tests and code. The first attempt of the command line tool fails on purpose, and the second one succeeds |
| 5. Complete | Maket | The tested code of the three tasks | An updated main branch on your computer |

With the answer "In memory", the list "Temporary solutions" has one entry at the end. That is correct: the notes are lost when the service stops.

**6. Use what was built.**

```bash
cd ~/tmp/maket-notes
git log --oneline
NOTES_PORT=4318 node service/src/main.ts &
node cli/src/main.ts add "Buy milk"
node cli/src/main.ts list
kill %1
```

With the answer "In a file", the service keeps the notes in the file `notes.json` in the folder where you start it. `NOTES_FILE` names another file.

Stop Maket with Ctrl+C. When you start it again with the same command, it continues where it stopped, also in the middle of a run.

**7. Start again from the beginning.** Stop Maket first. Then run this from the folder of this repository, and continue with step 2.

```bash
node packages/cli/src/main.ts delete-run-data ~/tmp/maket-notes --restore-main
```

It deletes what Maket stored about the project, and returns main to the commit before the first request. The commits that leave main are kept in a branch, such as `maket-backup-1`. Without `--restore-main`, it deletes only the run data, and your code stays in main.

When you delete the project folder and make a new project there, Maket notices it at the next start. It then says so, and starts without the old run data.

## Commands

Run them as `node packages/cli/src/main.ts <command>`. `<project>` is the folder of a git repository with a branch `main`.

| Command | What it does |
|---|---|
| `serve <project> [--simulated-agent <script>] [--port 4747]` | Starts Maket for a project, and prints the address of the Build Dashboard. With `--simulated-agent`, a script returns prepared results, and no real agent starts |
| `request <project> <file>` | Sends the request in a file |
| `status <project>` | Shows what the Build Dashboard shows, with a complete command for each possible decision |
| `decide <project> --request <id> --proposal <n> [--answer <question>=<choice>] [--approve \| --request-changes <text>]` | Sends your decision about a proposal. Repeat `--answer` for each question. `status` prints complete commands |
| `retry <project> [--item <id>]` | Tries again what Maket could not do, for example a task whose agent was missing a program. `status` prints the complete command |
| `limit <project> <dollars \| none>` | Changes the most that the agents may spend for the open request. With `none`, nothing limits it |
| `trace <project> <task>` | Shows everything that happened to a task |
| `check <project>` | Checks the description, and compares it with the imports in the code. The exit code is 1 when there is a problem |
| `delete-run-data <project> [--restore-main] [--yes]` | Deletes what Maket stored about a project. It says what it deletes, and asks for the name of the project. `--yes` leaves out the question |

## Where Maket keeps things

| What | Where |
|---|---|
| The description of a project | `maket/description` in the project, committed |
| Files for debugging | `maket/build` in the project. Git ignores it through a line in `.git/info/exclude`, and later through `.gitignore` |
| Run data: the log, your decisions, the sign-in token and the working folders | `$MAKET_HOME`. The default is `~/Library/Application Support/Maket` on macOS and `~/.local/share/maket` elsewhere |
| Your settings | `settings.json` in the same folder |
| The id of the project, which connects it with its run data | The setting `maket.projectid` in the git settings of the project, not committed |
| The mark of the commit before the first request | `refs/maket/start` in the git data of the project, not committed |

Maket commits to the branch `maket/<request>` and merges it into the local `main` when the request is complete. It never pushes.

## Work on Maket

```bash
pnpm types                                # type check
pnpm test                                 # all tests
node packages/cli/src/main.ts check .     # Maket's own description against its code
```

The code is TypeScript that Node runs directly, without a build step. `packages` holds the modules, `adapters` holds one adapter for each port, and `examples/notes` holds the example.

## Licence

MIT
