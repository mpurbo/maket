# Maket

Maket turns a request into working software with coding agents, and keeps you informed about the structure while it happens: which parts exist, what passes between them, what is built, and what changed since you last looked.

The name is Indonesian for an architect's scale model.

## Status

Maket is at **milestone 1**. Every module exists in its smallest useful form, and one run goes from a request to merged, tested code. **It works only with a fake harness:** a script plays the sessions in place of a real agent. A real agent comes with milestone 2.

- Design: [docs/superpowers/specs/2026-12-24-maket-design.md](docs/superpowers/specs/2026-12-24-maket-design.md)
- Maket's description of itself: [maket/description/system.md](maket/description/system.md)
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

The example below plays a script and starts no agent, so you can run it in your own account.

## Run the example

The example project `notes` is a small service that keeps notes, and a command line tool that talks to it. The script in `examples/notes/script.ts` plays the agent.

**1. Make an empty project outside this repository.**

```bash
mkdir -p ~/tmp/maket-notes && cd ~/tmp/maket-notes
git init -b main && git commit --allow-empty -m "start"
```

**2. Start Maket** from the folder of this repository, and open the address that it prints.

```bash
node packages/cli/src/main.ts serve ~/tmp/maket-notes --fake examples/notes/script.ts
```

**3. Send the request** from a second terminal, also from the folder of this repository.

```bash
node packages/cli/src/main.ts change ~/tmp/maket-notes examples/notes/request.md
```

**4. In the browser,** answer the question about storage and approve the structure. Then watch the parts change until the page says that the change is complete. This takes about 15 seconds.

- The task for the command line tool fails its first attempt on purpose, and passes the second.
- One item stays in your list: the stand-in for the file store. That is correct.

**5. Use what was built.**

```bash
cd ~/tmp/maket-notes
git log --oneline
NOTES_PORT=4318 node service/src/main.ts &
node cli/src/main.ts add "Buy milk"
node cli/src/main.ts list
kill %1
```

Stop Maket with Ctrl+C. When you start it again with the same command, it continues where it stopped, also in the middle of a run.

## Commands

Run them as `node packages/cli/src/main.ts <command>`. `<project>` is the folder of a git repository with a branch `main`.

| Command | What it does |
|---|---|
| `serve <project> [--port 4317] --fake <script>` | Starts the engine, and prints the address of its page with the token |
| `change <project> <file>` | Sends the request in a file to the running engine |
| `status <project>` | Shows the parts, their features and what needs you |
| `answer <project> <item> <answer>` | Answers an item that needs you |
| `trace <project> <task>` | Shows everything that happened to a task |
| `check <project>` | Checks the description, and compares it with the imports in the code. The exit code is 1 when there is a problem |

## Where Maket keeps things

| What | Where |
|---|---|
| The description of a project | `maket/description` in the project, committed |
| Files for debugging | `maket/build` in the project, ignored by git |
| The log of a run, the token and the working folders | `$MAKET_HOME`. The default is `~/Library/Application Support/Maket` on macOS and `~/.local/share/maket` elsewhere |

Maket commits to the branch `maket/<change>` and merges it into the local `main` when the change is complete. It never pushes.

## Work on Maket

```bash
pnpm types                                # type check
pnpm test                                 # all tests
node packages/cli/src/main.ts check .     # Maket's own description against its code
```

The code is TypeScript that Node runs directly, without a build step. `packages` holds the modules, `adapters` holds one adapter for each port, and `examples/notes` holds the example.

## Licence

MIT
