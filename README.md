# Maket

Maket turns a request into tested code with coding agents, and shows you the structure of your system while it happens: which parts exist, how they are connected, and what is built.

The name is Indonesian for an architect's scale model.

## Status

**Milestone 3b** is built. One run goes from a request or a document with requirements to tested code in the main branch of your project, together with a guide that says how to operate it. Each feature, contract and part has a page that you can read. The agent is Claude Code, or a simulated agent that returns prepared results from a script.

- Design: [docs/superpowers/specs/2026-12-24-maket-design.md](docs/superpowers/specs/2026-12-24-maket-design.md)
- Maket's description of itself: [maket/description/system.md](maket/description/system.md)
- The terms that Maket uses: [docs/terms.md](docs/terms.md)
- What is open, and the known limits: [docs/open-points.md](docs/open-points.md)

## Which part do you need?

| You want to | Read |
|---|---|
| See Maket without a real agent | "Install Maket", then "Run the example". This is safe in every account |
| Build something with Claude Code | "Choose where Maket runs", "Prepare the account", "Install Maket", "Start with Claude Code", in this order |

## Choose where Maket runs: a separate account or your own

With Claude Code, agents write tests and build scripts, and Maket runs them for hours while nobody watches. You decide in which macOS account that happens. Maket works in the same way in both, and it does not check which one you use.

| | A separate macOS account (recommended) | Your own account |
|---|---|---|
| Your files, passwords and keys | Out of reach, when your home folder is closed to other accounts | Every program that an agent writes can read, change and delete them |
| Your sign-ins, for example to git or a cloud | Not there, so nothing can be published in your name. Only the sign-in of Claude Code is there, and an API key if you use one. A program can still send what is in this account to the internet | Every program that an agent writes can use them |
| A serious mistake, such as a test that deletes the wrong folder | Harms only the work of Maket | Can harm everything that you own |
| Effort | About an hour to set up. You switch accounts now and then | None |

> **Warning about your own account.** Nothing protects your files there. Instructions to an agent are not protection, and the sandbox of an agent prevents only some accidents.

**What the sandbox covers.** The sandbox is a set of limits that Claude Code puts on the shell commands of its agents. Maket turns it on in both accounts.

| | Limited by the sandbox? |
|---|---|
| A shell command of an agent changes files outside the folder of its task | Yes, it is refused. Temporary folders are an exception |
| A shell command of an agent connects to the internet | Yes, only the registries for packages can be reached, and the addresses that you allow in the setting `hosts` |
| A shell command of an agent reads your files | **No,** except for a few usual folders of keys, such as `~/.ssh` |
| The tests, the builds and the commands of the guide, which an agent wrote and Maket starts | **No.** They can do everything that the account can do |
| Programs in the iOS simulator | **No.** In a test, one of them read and wrote files in the home folder, although the command that started it was not allowed to |

A virtual machine can also protect your files without a second account, but nobody has tried Maket in one.

## Prepare the account

Follow one of these two lists. They are for macOS.

### A separate account

Do steps 1 to 3 in your own account. Steps 1 and 3 need the password of an administrator of this Mac.

1. **Create the account.** In System Settings, open Users & Groups and add a user of the type **Standard**, not Administrator. In the settings of Control Center, turn on Fast User Switching.
2. **Close your own home folder.** Without this step, other accounts of the same Mac can read most of your files, because macOS closes only some folders, such as Documents.

   ```bash
   chmod 700 ~
   ```

3. **Install the command line tools of Apple,** which contain git. When they are installed already, this command says so.

   ```bash
   xcode-select --install
   ```

4. **Switch to the new account.** Do not add your keys, your password manager or your sign-ins to it. The only sign-in that it needs is the one of Claude Code. Do all the following steps in the new account, also when they say "open a new terminal window".

From now on, switch between the accounts and do not sign out of the new one. Signing out stops Maket. Part 5 of [RUNBOOK.md](RUNBOOK.md) describes the setup in more detail, with four tests.

### Your own account

Use it only on a computer that holds nothing that you must not lose or make public.

1. **Make a backup,** and disconnect it.
2. **Remove the keys and sign-ins that the product does not need,** first of all those that can publish or spend money.
3. **Install the command line tools of Apple,** which contain git. When they are installed already, this command says so.

   ```bash
   xcode-select --install
   ```

## Install Maket

You need git, Node 22.18 or later, and pnpm 9. To check what this account has already, run `git --version`, `node --version` and `pnpm --version`, and leave out what you don't need.

**1. Install Node and pnpm.** This way needs no administrator:

```bash
touch ~/.zshrc
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.42.0/install.sh | bash
```

Open a new terminal window. Then:

```bash
nvm install 22
npm install -g pnpm@9.14.2
```

**2. Tell git your name.** Maket needs it for commits. Leave this out when git knows it already.

```bash
git config --global user.name "<your name>"
git config --global user.email "<your email address>"
```

**3. Get Maket.** It needs no sign-in to GitHub. The commands on this page expect it in the folder `~/maket`.

```bash
git clone https://github.com/mpurbo/maket.git ~/maket
cd ~/maket
pnpm install --frozen-lockfile
```

## Start with Claude Code

**Read "Choose where Maket runs" first.** From here on, agents write and run programs in the account in which you start Maket. You need a Claude plan that includes Claude Code, or an API key.

**1. Install Claude Code,** version 2.1.302 or later:

```bash
curl -fsSL https://claude.ai/install.sh | bash
echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.zshrc
```

**2. Sign in.** Open a new terminal window, start `claude`, and follow its instructions. Then leave it with `/exit`.

```bash
claude
```

**3. Make a project,** a git repository with a branch `main` that has a commit.

```bash
mkdir -p ~/projects/my-product && cd ~/projects/my-product
git init -b main && git commit --allow-empty -m "start"
```

**4. Start Maket.** Leave this terminal window open.

```bash
cd ~/maket
node packages/cli/src/main.ts serve ~/projects/my-product
```

When Claude Code is missing, too old or not signed in, Maket says so and does not start.

**5. Open the address that Maket prints.** This is the Build Dashboard. With a separate account, you can open the same address in the browser of your own account. It contains the sign-in to the Build Dashboard, so do not give it to others. It stays the same for this project, so make a bookmark.

**6. Turn on notifications.** Press **Turn on notifications** at the bottom of the Build Dashboard, and keep it open in a tab. Your browser then tells you when an action is required, when a task failed, and when the request is complete.

**7. Write what you want in a file, and send it** from a second terminal window. The request of the example is a good first one, because it is small:

```bash
cd ~/maket
node packages/cli/src/main.ts request ~/projects/my-product examples/notes/request.md
```

An agent now writes a proposal, which takes some minutes. Another agent reads it, as "The reader check" describes. Then you decide on the Build Dashboard. Nothing is built before you approve the structure.

### What you can read on the Build Dashboard

The Build Dashboard shows the request, the action required and the structure. Its links lead to these pages:

| Page | What it shows |
|---|---|
| Overview | What the system does, its rules, features, parts, contracts and decisions |
| Feature | What a user can do, the steps, and the behaviours with their status. Steps that are many or long are a diagram |
| Contract | Who provides it and who uses it, the rules for the data, and examples |
| Part | What it does, the modules in it, its contracts, and where its code is |
| Conversation | Everything that you, the agents and Maket said about the request, in its order |
| Coverage | What happened to each entry of your source document. It is there when the request has one |
| Guide | How to operate what was built. It is there after the first complete request |
| Run health | Tokens and time for each task, what the reviews found, how long Maket waited for you, and your extra answers |

The last four are not pages of the description.

A proposal has a table of everything that it changes, and marks what is new, changed or removed. The glossary and the decisions that the agent made have sections of their own. Each decision says where it comes from: the request, an answer of yours, or the agent itself. The terminal can't show a diagram, so `status` prints the address of each changed page.

### Ask a question about a proposal

Press **Ask a question** on the Build Dashboard. An agent answers from the proposal and the description, and the proposal stays the same. You can ask one question after the other, and you can decide without waiting for the answer. In the terminal, `status` prints the complete command `ask`.

**What it costs:** two questions to the real agent cost 8 and 9 cents, and each answer took 5 seconds. A question counts against the spending limit of the request.

### Send a source document

When you have a document with requirements, send it with the request. Maket gives each entry a number, and the proposal says what happens to each one: it is in the proposal, comes later, is dropped, or is not a requirement. You read this list before you approve, so nothing is lost without your knowledge.

```bash
cd ~/maket
node packages/cli/src/main.ts request ~/projects/my-product --source ~/requirements.md
```

You can also give a file with a request before `--source`, for example to say which part of the document you want first.

- **What Maket accepts:** a text file, such as Markdown, with at most 200 entries and 200,000 characters. It refuses PDF and Word files and says why.
- **What an entry is:** a list item, a paragraph, a row of a table or a block of code. A heading counts only when no text follows below it. Lines without a list mark and without an empty line between them are one paragraph, and so one entry.
- **Where it is kept:** the document and the list are in `maket/sources/<request>` in your project, and are committed.

### Tell Maket what it should ask

Below each action required is **You didn't need to tell me**. Below each decision that an agent made itself is **You should have told me**. Your answer changes nothing in the request, and you can take it back. Run health lists these answers, so that you can see which rules of Maket should change.

### The guide of your product

When all tasks are merged, an agent writes a guide: how to start the product, check that it works, and stop it. Maket runs its commands on a clean copy of the project. When a command fails or does not print what the guide says, an agent writes the guide again. After three attempts you choose: try again, or complete the request without a checked guide.

- **Where it is:** in `maket/description/guide/guide.md` in your project, and on the Build Dashboard under **Guide**. Each request that builds something updates it.
- **Do not change this file by hand.** The next request replaces what you wrote.
- **The commands of the guide have no sandbox.** They run with all rights of the account in which Maket runs, like the tests of the project. They also use the real ports of the product. So stop the product in every account before a request ends, or the check of the guide fails.
- **The commands can change data of the product outside the project folder.** When the product keeps its data in the home folder, the check adds its test data there, each time a guide is checked. The agent is told not to delete or change other data, but nothing prevents it. So do not keep important data of the product in the account in which Maket runs.
- **Before you follow it,** read "Choose where Maket runs". The guide of a real product begins with a warning, because agents wrote its programs.

**What it costs:** two guides by the real agent cost 21 and 26 cents, for a very small product.

### The reader check

Before you see a proposal, another agent reads the changed pages. It sees nothing else, and it says what is not clear. Then the proposal is written again once, and the pages are read again. What is still not clear stands beside the page, under "Not clear". It is a remark for you, and never stops a request.

Set the model `sonnet` for it. In [an experiment](docs/experiments/reader.md), it found most of the sentences that a person had marked, and `haiku` was not steady enough. Without this setting, the reader uses the default model of Claude Code, which can cost more:

```json
{ "models": { "reader": "sonnet" } }
```

**What it costs:** one reading of one or two pages cost at most 3 cents with `sonnet`, and took 4 to 16 seconds. A proposal has at most two readings. The experiment found something on almost every page, so expect that most proposals are written twice. The second writing costs more than both readings. In the two requests of the first real run, everything after the first reading cost 22 and 52 cents.

### Follow an agent while it works

The Build Dashboard shows under "What the agents do now" what each agent works on, which attempt it is, why the last attempt failed, and its last 10 reports, such as a file that it reads or changes. `status` prints the last report. Maket keeps these reports in memory only, so the list is empty after a restart.

**To see more,** use the terminal. The account in which Maket runs has two files that grow during the work. Both hold JSON, one entry in each line. Leave `tail` with Ctrl+C.

What Maket does, with `my-product` as the name of the project folder:

```bash
tail -f ~/Library/Application\ Support/Maket/my-product-*/log.jsonl
```

What the agent does that wrote something last:

```bash
tail -f "$(ls -t ~/.claude/projects/*/*.jsonl | head -1)"
```

The second command also finds your own sessions of Claude Code, when you use it in the same account.

### When Maket waits

The Build Dashboard and `status` say why Maket waits, and until when if that is known.

| What happened | What Maket does | What you do |
|---|---|---|
| The usage limit of your plan is reached | It starts no agent. It continues one minute after the limit is reset. When this time is not known, it tries again every 15 minutes | Nothing |
| The service of Claude Code can't be reached | It asks again after some seconds, later every 5 minutes, and then continues | Nothing, when your network works |
| The computer sleeps | It continues when the computer wakes up. The time asleep does not count for a time limit | Nothing. Maket keeps the Mac awake while a request is worked on and the Mac has power, but not when the lid is closed |
| The battery is below 20 percent, without a power supply | It starts no new agent. Agents that run already continue | Connect the power |
| The sign-in has ended, or Claude Code can't be started | It notifies you once and waits. It continues some minutes after the problem is solved | Sign in again, or repair Claude Code. From 7 days before the sign-in ends, the Build Dashboard asks you to sign in again |
| The check of Claude Code finds nothing wrong, but the agent could not start or crashed three times in a row, for example because the settings name a model that does not exist | It stops trying, notifies you and tells you the reason | Solve it, and press **Try again** |
| An agent is missing something, such as a program | The task waits, and other tasks continue. It notifies you and tells you what is missing and why | Install the program in the account where Maket runs, or allow an internet address in the setting `hosts`. Then press **Try again**. See "When an agent is missing something" |
| The spending limit is reached | It starts no agent and notifies you | Set a higher limit on the Build Dashboard, or leave the request as it is |

Afterwards, the agents continue the work that they began. None of these cases counts as a failed attempt of a task. Maket does not notify you about a crash after which the agent can start again.

### When an agent is missing something

The task waits until you press **Try again.** When something is still missing then, the agent tells you again.

- **A program:** install it so that the account in which Maket runs finds it. A standard account can't install everything itself. With [Homebrew](https://brew.sh), install it from the account that owns Homebrew, for example with `brew install ffmpeg`. The other accounts can then use it, when this line is in their `~/.zshrc`:

  ```bash
  eval "$(/opt/homebrew/bin/brew shellenv)"
  ```

  Check it with `command -v ffmpeg` in a new terminal window of the account in which Maket runs. If you had to add the line, stop Maket and start it again in this window, because Maket finds programs only in the places that it knew when it started.
- **An internet address:** add it to the settings, for example `{ "hosts": ["api.example.com"] }`. You do not have to start Maket again.
- **Something else on the computer,** such as a font or a setting: do what the card says, in the account in which Maket runs. An agent wrote this text, so read a command or a file before you use it.
- **Something that you don't want to give:** there is no button for this yet. The only way out is to delete the run data and to send the request again, with a sentence that says what the agent must not use.

### Stop Maket and start it again

Stop it with Ctrl+C. Closing the terminal window also stops it. When you start it again with the same command, it continues where it stopped. So Ctrl+C is also the way to pause a request: the agents stop, and after the next start they continue the work that they began. After a restart of the Mac, sign in to the account and start it again.

### What it costs

- **With a plan,** the agents use the usage limit of your plan, together with everything else that you do with Claude.
- **Paid extra usage:** in your Claude account you can turn on usage credits, which are used after the limit of the plan is reached. The agents can then go on working, and **you pay for them.** Maket waits only when Claude Code says that the limit is reached. Nobody has tried yet what it says when usage credits are on. To prevent this, turn usage credits off in the settings of your Claude account, under Usage. A spending limit makes the damage smaller but does not prevent it, because it uses an estimate and counts for one request.
- **With an API key,** you pay for everything. Maket uses a key only when the settings say `"apiKey": true`. It takes the key from the variable `ANTHROPIC_API_KEY` of the terminal window in which you start it. Without this setting, it ignores the variable. You can change to a key while a request is open, for example when Maket waits for the limit of your plan. The request then gets the spending limit of the settings, if it has none.
- **The cost that Maket shows is an estimate** from list prices, and not your bill. The cost of an agent that was stopped is not known. With a spending limit, Maket counts an estimate for it. Without one, it is left out.

**To set a spending limit for the request that is open now,** for example 30 dollars. When the limit is reached, you can also raise it on the Build Dashboard:

```bash
cd ~/maket
node packages/cli/src/main.ts limit ~/projects/my-product 30
```

**To set one for every new request,** write `spendingLimitUsd` in the settings, as the next section shows. With a plan there is no spending limit until you set one. With an API key it is 20 dollars for each request.

### Settings

The settings are optional. They are in the file `settings.json` in the folder of the run data, which is `~/Library/Application Support/Maket` on macOS. The file does not exist until you write it. This example sets a spending limit of 30 dollars for each new request. It replaces the settings that you wrote before, so when the file exists already, change it with an editor instead:

```bash
mkdir -p ~/Library/Application\ Support/Maket
cat > ~/Library/Application\ Support/Maket/settings.json <<'END'
{ "spendingLimitUsd": 30 }
END
```

A change counts from the next start of an agent, and you do not have to start Maket again. Only a change of `traceUrl` needs a new start of Maket. A wrong or unknown setting is an error.

| Setting | Default | What it does |
|---|---|---|
| `spendingLimitUsd` | `null`, or `20` with `apiKey` | The most that the agents may spend for a new request, in dollars. At the limit no agent starts, and the Build Dashboard asks you for a higher limit |
| `sharedFolder` | `null` | The full path of a folder that exists. When a request is complete, Maket copies the files of main to a folder there with the name of the project, and replaces the copy of the request before. Use it with a separate account, to read the product from your own. Make the folder in the account in which Maket runs, for example with `mkdir -p /Users/Shared/maket`. **When you start the product in your own account, the code that agents wrote can reach your files.** The folder must not hold the project itself. Maket uses nothing from there |
| `models` | `{}` | The model for `proposal`, `reader`, `plan`, `build`, `review`, `answer`, which answers your questions about a proposal, and `guide`, which writes the guide. For example `{ "reader": "sonnet" }`, which is recommended. What is left out uses the default of Claude Code |
| `sandbox` | `true` | Limits the shell commands of agents, as "Choose where Maket runs" says. With `false`, they can reach everything that the account can reach |
| `hosts` | `[]` | More internet addresses that the commands of building agents may reach, for example `["api.example.com"]`. The registries of npm, Python and Rust are always allowed |
| `tools` | `[]` | More tools of Claude Code that building agents may use, for example `["WebFetch"]` |
| `batteryPercent` | `20` | Without a power supply, no agent starts below this level. Work goes on when the power is connected, or when the level is 5 points higher |
| `apiKey` | `false` | Pay with an API key in place of a plan |
| `program` | `null` | The full path of Claude Code. With `null`, Maket finds `claude` through `PATH` |
| `traceUrl` | `null` | The address of a receiver for OpenTelemetry traces, for example `http://localhost:4318`. Maket and Claude Code then send there how long each step took. With `null`, nothing is sent |

### Rules for the commands of your project

These count for its tests, for example:

- They run one at a time, also when several agents work, because they may use the same port or database.
- When they install packages, no script of a package runs, and packages come from the npm registry. A task that adds a package from an address or a git repository fails its check. `trace` shows each new package.
- When a command fails, `trace` shows a line "To repeat it" that runs it again in the folder of the task. This works until the next attempt begins, because each attempt gets a new folder.

## Run the example

The example uses the simulated agent and starts no real one, so you can run it in your own account. Do "Install Maket" first.

The example project `notes` is a small service that keeps notes, and a command line tool that talks to it. The script `examples/notes/script.ts` holds the prepared results of the simulated agent.

**1. Make an empty project outside this repository.**

```bash
mkdir -p ~/tmp/maket-notes && cd ~/tmp/maket-notes
git init -b main && git commit --allow-empty -m "start"
```

**2. Start Maket,** and open the address that it prints. This is the Build Dashboard.

```bash
cd ~/maket
node packages/cli/src/main.ts serve ~/tmp/maket-notes --simulated-agent examples/notes/script.ts
```

**3. Send the request** from a second terminal window.

```bash
cd ~/maket
node packages/cli/src/main.ts request ~/tmp/maket-notes examples/notes/request.md
```

**4. Make your decision on the Build Dashboard.** Answer the question about storage. With the recommended answer, press **Approve**. With the other answer, press **Send answer**: the agent then writes a second proposal, and you approve that one. It has a remark "Not clear" on purpose, so that you see what the reader check does.

**5. Watch the build.** It takes less than half a minute.

| Step | Who acts | What goes in | What comes out |
|---|---|---|---|
| 1. Proposal | The agent | The text in `request.md`, and an empty description | Pages for two parts, one contract and the features, and the question "Where should notes be stored?" |
| 2. Your decision | You | The question, and a diagram with the command line tool, the service and the API between them | Your answer and your approval |
| 3. Plan | The agent | The approved description | Three tasks: the service, the command line tool, and the tests of both together |
| 4. Build | One agent for each task | The task, and the pages that it needs | Tests and code. The first attempt of the command line tool fails on purpose, and the second one succeeds |
| 5. Complete | The agent, then Maket | The tested code of the three tasks | A guide that Maket has followed, and an updated main branch on your computer |

With the answer "In memory", the list "Temporary solutions" has one entry at the end. That is correct: the notes are lost when the service stops.

**6. Use what was built.** Open **Guide** on the Build Dashboard and do what it says, in the folder of the project. The programs of the example are part of this repository, so they are safe in your own account.

```bash
cd ~/tmp/maket-notes
cat maket/description/guide/guide.md
```

**Stop the service afterwards,** as the guide says. Otherwise the guide of the next request can't be checked, because the port is in use.

With the answer "In a file", the service keeps the notes in the file `notes.json` in the folder where you start it. `NOTES_FILE` names another file.

Stop Maket with Ctrl+C. When you start it again with the same command, it continues where it stopped, also in the middle of a run.

**7. Start again from the beginning.** Stop Maket first. Then run this, and continue with step 2. To try a source document, send the request in step 3 with `request ~/tmp/maket-notes --source examples/notes/requirements.md`.

```bash
cd ~/maket
node packages/cli/src/main.ts delete-run-data ~/tmp/maket-notes --restore-main
```

It deletes what Maket stored about the project, and returns main to the commit before the first request. The commits that leave main are kept in a branch, such as `maket-backup-1`. Without `--restore-main`, it deletes only the run data, and your code stays in main.

When you delete the project folder and make a new project there, Maket notices it at the next start. It then says so, and starts without the old run data.

## Commands

Run them in the folder `~/maket`, as `node packages/cli/src/main.ts <command>`. `<project>` is the folder of a git repository with a branch `main`.

| Command | What it does |
|---|---|
| `serve <project> [--simulated-agent <script>] [--port 4747]` | Starts Maket for a project, and prints the address of the Build Dashboard. With `--simulated-agent`, a script returns prepared results, and no real agent starts |
| `request <project> [<file>] [--source <document>]` | Sends the request in a file. With `--source`, Maket also reads a document, such as a list of requirements, and gives each entry a number. Without a file, the request is to build what the document describes |
| `status <project>` | Shows what the Build Dashboard shows, with a complete command for each possible decision |
| `decide <project> --request <id> --proposal <n> [--answer <question>=<choice>] [--approve \| --request-changes <text>]` | Sends your decision about a proposal. Repeat `--answer` for each question. `status` prints complete commands |
| `ask <project> --request <id> --proposal <n> <text>` | Asks a question about a proposal. `status` prints the complete command, and later the answer |
| `retry <project> [--item <id> \| --complete-without-guide]` | Tries again what Maket could not do, for example a task whose agent was missing a program. With `--complete-without-guide`, a request whose guide does not work is completed, and the guide says that it was not checked. `status` prints the complete command |
| `limit <project> <dollars \| none>` | Changes the most that the agents may spend for the open request. With `none`, nothing limits it |
| `trace <project> <task>` | Shows everything that happened to a task |
| `check <project>` | Checks the description, and compares it with the imports in the code. The exit code is 1 when there is a problem |
| `delete-run-data <project> [--restore-main] [--yes]` | Deletes what Maket stored about a project. It says what it deletes, and asks for the name of the project. `--yes` leaves out the question |

## Where Maket keeps things

| What | Where |
|---|---|
| The description of a project, with the guide | `maket/description` in the project, committed |
| Source documents with their coverage | `maket/sources/<request>` in the project, committed |
| Files for debugging | `maket/build` in the project. Git ignores it through a line in `.git/info/exclude`, and later through `.gitignore` |
| Run data: the log, your decisions, the sign-in token and the working folders | `$MAKET_HOME`. The default is `~/Library/Application Support/Maket` on macOS and `~/.local/share/maket` elsewhere |
| Your settings | `settings.json` in the same folder |
| The id of the project, which connects it with its run data | The setting `maket.projectid` in the git settings of the project, not committed |
| Files of packages that agents install | `maket-packages-<user number>` in the temporary folder of the account |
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
