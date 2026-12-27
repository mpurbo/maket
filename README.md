# Maket

Maket turns a request into tested code with coding agents, and shows you the structure of your system while it happens: which parts exist, how they are connected, and what is built.

The name is Indonesian for an architect's scale model.

## Status

Maket is at **milestone 1b**. One run goes from a request to tested code in the main branch of your project. **This version has no real agent.** A simulated agent returns prepared results from a script. A real agent comes with milestone 2.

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

The example below uses the simulated agent and starts no real one, so you can run it in your own account.

## Run the example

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
| `serve <project> --simulated-agent <script> [--port 4317]` | Starts Maket for a project, and prints the address of the Build Dashboard |
| `request <project> <file>` | Sends the request in a file |
| `status <project>` | Shows what the Build Dashboard shows, with a complete command for each possible decision |
| `decide <project> --request <id> --proposal <n> [--answer <question>=<choice>] [--approve \| --request-changes <text>]` | Sends your decision about a proposal. Repeat `--answer` for each question. `status` prints complete commands |
| `retry <project> [--item <id>]` | Tries again what Maket could not do, for example a task whose agent was missing a program. `status` prints the complete command |
| `trace <project> <task>` | Shows everything that happened to a task |
| `check <project>` | Checks the description, and compares it with the imports in the code. The exit code is 1 when there is a problem |
| `delete-run-data <project> [--restore-main] [--yes]` | Deletes what Maket stored about a project. It says what it deletes, and asks for the name of the project. `--yes` leaves out the question |

## Where Maket keeps things

| What | Where |
|---|---|
| The description of a project | `maket/description` in the project, committed |
| Files for debugging | `maket/build` in the project, ignored by git |
| Run data: the log, your decisions, the sign-in token and the working folders | `$MAKET_HOME`. The default is `~/Library/Application Support/Maket` on macOS and `~/.local/share/maket` elsewhere |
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
