# How Claude Code behaves when a program starts it

- **Version:** 2.1.358, on macOS, with the sign-in of a subscription
- **Date:** 2026-12-27
- **Model:** `haiku`
- **Used:** less than 0.03 dollars of estimated cost, from 23 starts. The cost of the one that was stopped is not in this sum
- **Repeat it:** `node adapters/harness-claude-code/experiments/run.ts <name>`. It starts the real program and costs money

"Tried" means that an experiment showed it. "Read" means that only the documentation says it.

## The arguments

Every start had these, and the prompt came through standard input:

```text
claude -p --output-format stream-json --verbose --safe-mode --setting-sources "" --strict-mcp-config
  --permission-mode dontAsk --permission-prompts none --session-id <uuid> --model haiku --max-budget-usd 0.25
```

Every variable that begins with `CLAUDE` or `ANTHROPIC` was removed, except `CLAUDE_CONFIG_DIR`. The table names what each experiment added.

## Results

| Experiment | Added arguments | Answer | |
|---|---|---|---|
| `finished` | `--json-schema <one text field> --tools Read,Grep,Glob` | The sign-in of the subscription works. The line `result` holds `structured_output`. Exit code 0 | Tried |
| `finished` | the same | One `rate_limit_event` comes in every session. Its field `rate_limit_info` has `status`, `resetsAt` in seconds, `rateLimitType` (`five_hour`), `isUsingOverage`, and the used share of the five hours and of the seven days. So `-p` counts against the plan | Tried |
| `no-result` | `--json-schema` with a text that must be `a` and have 5 characters | The `result` is `success` without `is_error` and without `structured_output`. Exit code 0 | Tried |
| `no-result` | `--json-schema` with `"enum": []` | The program refuses the schema at once: a text on standard error, no line on standard output, exit code 1 | Tried |
| `refused` | `--tools Read,Grep,Glob` | No file is made. The tool does not exist for the agent, so `permission_denials` is empty | Tried |
| `refused` | `--tools Read,Grep,Glob,Edit,Write --allowedTools "Edit(./**)"` | A file inside the folder is made, also with the tool `Write`. One outside is refused, and `permission_denials` holds `tool_name`, `tool_use_id` and `tool_input` | Tried |
| `refused` | `--tools Read,Grep,Glob` | The tool `Read` is refused for a file outside the folder | Tried |
| `budget` | `--max-budget-usd 0.0001` | `subtype` is `error_max_budget_usd`, exit code 1. `usage` holds only zeros. The budget is compared between two calls of the model, so a session can pass it by one call | Tried |
| `no-network` | `HTTPS_PROXY=http://127.0.0.1:9`, `CLAUDE_CODE_MAX_RETRIES=2` | Two lines `system/api_retry` with `error: "unknown"` and `error_status: null`. Then a `result` with `subtype: "success"`, `is_error: true`, `api_error_status: null` and `api_error: "connection_failed"`. Exit code 1 after 3 seconds | Tried |
| `stopped` | `--tools ...,Bash --allowedTools Bash`, then SIGTERM | Exit code 143. There is no `result`. The last line is the answer of the shell command that was stopped. The `sleep` that it started is gone | Tried |
| `continued` | `--resume <id> --json-schema` | The session remembers the word, also after SIGTERM. The result has the form of the schema | Tried |
| `continued` | `--resume` with an id that does not exist | `No conversation found with session ID: <id>` on standard error, **and** a `result` with `error_during_execution`, `is_error: true` and `startup_failure_reason: "resume_target_not_found"`. Exit code 1 | Tried |
| `cost` | two times `--resume` | **`total_cost_usd` and `modelUsage` do not begin at 0. They hold the cost of the whole conversation, also of a start that was stopped.** `usage` and `model_usage_since_last_result` hold only the new start | Tried |
| `budget-continued` | `--resume` with a budget below the cost so far | The session finishes. So the budget counts only the new start | Tried |
| `sandbox` | the settings below | See the next table | Tried |
| [reader](reader.md) | `--json-schema <the result of a reader> --tools ""` | The session has only the tool `StructuredOutput`, and `structured_output` holds the result. Tried on 2026-12-29 | Tried |
| [guide](guide.md) | `--json-schema <a coverage list, an answer or a guide> --tools Read,Grep,Glob` | An `assistant` line with `tool_use` holds the name and the input of the tool, also for `Bash`, `Grep` and `Glob`. Tried on 2026-12-31 | Tried |

The schemas in these experiments did not name their standard. With `"$schema": "https://json-schema.org/draft/2020-12/schema"`, as `zod` writes it, the program refuses the schema at once, with exit code 1. The adapter leaves this field out. Tried with the adapter.

## The sandbox

```json
{"sandbox":{"enabled":true,"failIfUnavailable":true,"allowUnsandboxedCommands":false,
  "filesystem":{"denyRead":["~/.ssh","~/.aws","~/.gnupg","~/.config/gh","~/Library/Keychains"]},
  "network":{"allowedDomains":["registry.npmjs.org","pypi.org","files.pythonhosted.org","index.crates.io","static.crates.io"],"allowLocalBinding":true}}}
```

The settings came through `--settings`. All of this was tried, with one shell script that the agent started in a worktree of another repository.

| A shell command | Result |
|---|---|
| `node --test` with a server on 127.0.0.1 | Works |
| Write to the home folder | Refused |
| Write to the temporary folder. `TMPDIR` is `/tmp/claude-<user number>` inside the sandbox | Works |
| List `~/.ssh` | Refused |
| List the home folder | Works. The sandbox limits writing, not reading |
| `https://example.com` | Refused by the proxy of the sandbox, with 403 |
| `https://registry.npmjs.org` with `curl` | Works |
| `npm view`, `npm install` | **Fail.** npm can't write to its cache in `~/.npm` |
| `pnpm add` | **Fails.** pnpm can't write its lock in `/tmp/pnpm-store-operation-locks-<user number>` |
| `npm install` with `npm_config_cache` in a folder of `filesystem.allowWrite` | Works |
| `pnpm add` with the folder of the lock in `filesystem.allowWrite` | Works, but pnpm makes its store `.pnpm-store` inside the project |
| The same, with `pnpm_config_store_dir`, `XDG_CACHE_HOME` and `XDG_STATE_HOME` in a folder of `filesystem.allowWrite` | Works, and the project stays clean |
| `git status` and `git commit` in the worktree | Work |
| Write a git hook, change the settings of the repository | Refused |
| Move another branch of the repository with `git update-ref` | **Works.** An agent can move every branch, also `main` |

Not tried: `cargo` and `pip`.

## A plan limit

It can't be caused on purpose, so all of this was read.

- The [type of the message](https://code.claude.com/docs/en/agent-sdk/typescript): `rate_limit_event` with `rate_limit_info.status` `allowed`, `allowed_warning` or `rejected`. `resetsAt` is optional. The page does not say its unit. The experiments show seconds.
- [Retries](https://code.claude.com/docs/en/headless#handle-api-retries): `system/api_retry` has `usage_limit.resets_at` in seconds only when `CLAUDE_CODE_RETRY_WATCHDOG` is set. Maket does not set it, because then the program itself would wait, for hours, and Maket would not know.
- An error of the service that ends the run gives a `result` with `subtype: "success"` and `is_error: true`. The text for a person is `You've hit your session limit · resets 3:45pm` ([errors](https://code.claude.com/docs/en/errors#youve-hit-your-session-limit)). The text and the exit code of `-p` for this case are not documented.
- The kinds of error in `api_retry` include `account_on_hold` and `cloud_credential_error`, which the plan of milestone 2 does not name.

## The sign-in

- `claude auth status` prints `loggedIn`, `authMethod` (`claude.ai` for a subscription) and `loginExpiresAt`. It also prints the email address and the organisation. Tried.
- Using Claude Code does not extend the sign-in. The documentation does not say how many days it lasts ([authentication](https://code.claude.com/docs/en/authentication#check-when-a-stored-login-ends)). Read.
- `claude setup-token` makes a sign-in for one year ([authentication](https://code.claude.com/docs/en/authentication#generate-a-long-lived-token)). Read.

## The adapter with the real program

`node --test adapters/harness-claude-code/src/real.ts`, on 2026-12-27, with `haiku` and at most 0.25 dollars for each session.

| Test | Result | Dollars |
|---|---|---|
| It says whether it is ready | Passed | 0 |
| A finished session reports its usage and a result that matches the schema of a build | Passed | 0.0026 |
| A session is continued by another harness | Passed | 0.0012 |
| A session with a model that does not exist is interrupted and says why, because a person must correct the settings. Run on 2026-12-29 | Passed | 0 |
| A session with a prompt that is too long fails and says why. Run on 2026-12-29 | Passed | 0 |
| A slow session is stopped | Passed | Not known |
| A session that may not write changes no file | Passed | 0.0017 |
| A building session installs a package with npm and with pnpm in the sandbox | Passed | 0.0019 |

An earlier run failed because of the field `$schema`. It ended before the model was called, so it cost nothing.

## What this changes in the plan of milestone 2

| The plan says | What is true | What follows |
|---|---|---|
| `total_cost_usd` is a running total for one start | It is the total of the conversation | The adapter reports the cost from `model_usage_since_last_result`. No contract changes |
| The message about an unknown id comes without a `result` | It comes with one | The adapter reads `startup_failure_reason` |
| The sandbox allows the package registries | It does, but npm and pnpm still fail, because they can't write to their stores | The owner decided on 2026-12-27: agents get a folder for packages in the temporary folder, `maket-packages-<user number>`, and the folder of the lock of pnpm. Both are in `filesystem.allowWrite`. The stores of the account stay out of reach |
| Nothing about the branches | An agent can move every branch in the sandbox, also `main` | The owner decided on 2026-12-27: this becomes an open point |
