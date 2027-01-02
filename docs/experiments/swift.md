# Can an agent run Swift tests and tests in the iOS simulator?

- **Version:** Claude Code 2.1.358, Swift 6.4.4, Xcode 27.3, a simulator with iOS 27.3, on macOS
- **Date:** 2027-01-01
- **Model:** `haiku`, because only the sandbox is tested and not the agent
- **Used:** less than 0.06 dollars of estimated cost, from 23 starts
- **Repeat it:** `node adapters/harness-claude-code/experiments/swift.ts <case>`. It starts the real program and costs money. It makes a simulator device with the name `maket-experiment`

**Answer:** yes, with two changes to the sandbox that Maket sets today:

1. The agent may also write to the temporary folder of the account (`getconf DARWIN_USER_TEMP_DIR`). Then `swift test --disable-sandbox` works inside the sandbox.
2. `xcodebuild *` and `xcrun simctl *` run outside the sandbox (`excludedCommands`). Tests in the simulator can't run inside it, because they need a pseudo terminal, and the documentation of Claude Code has no setting for that.

This was the case `chosen`. Both kinds of tests passed in 3 of 3 runs.

**What this costs in safety:**

- `xcodebuild` runs the code of the agent without limits. That is already true for the tests that Maket starts.
- Maket keeps the reports of its tests in this temporary folder, so an agent could change the report of another task. Maket must keep them in another place before it allows the folder.

## The project

A Swift package with the modules `Store` and `Greeting` and two tests. One of them uses UIKit in the simulator. Each case began with nothing built and the device turned off. The agent was allowed to run only the commands of its case, also without the sandbox.

## Without an agent, as Maket starts tests

| Command | First time | Again |
|---|---|---|
| `swift test --xunit-output r.xml` | 16 seconds | |
| `xcodebuild test` in the simulator | 29 seconds | 13 seconds |

The limit for one command is 10 minutes, so there is enough time. A real app needs longer than this small package.

- The scheme has the name of the package, `Notes`, and not `Notes-Package`. `xcodebuild -list` shows it.
- The simulator is turned off again after the tests, when `xcodebuild` started it.
- `xcrun xcresulttool get test-results tests --path <folder>` gives each test with `name`, `nodeType` and `result`. The name contains the id, such as `[notes.greet/1] greets with the name`.

## With an agent

| Case | What is added to the sandbox of today | `swift test` | Simulator |
|---|---|---|---|
| `now` | Nothing | Fails | Fails, no connection to the simulator |
| `lookup` | `allowMachLookup` for `com.apple.CoreSimulator.*`, and the folders of Xcode and Swift in the home folder | Fails | Connects, then fails for `Package.swift` |
| `lookup-all` | The same with `*` | Fails | The same |
| `saving` | `TemporaryItems` in the temporary folder of the account | Works with `--build-system native`, 5 seconds | Fails, no connection |
| `all-temporary` | The whole temporary folder and the cache folder of the account, and the lookup | Works, 7 seconds | Builds and starts. The socket of the test runner is refused |
| `socket` | The same, and the socket with `*` in its path | Works | The same. `*` does not work in the path of a socket |
| `socket-folder` | The same, and all sockets in `/private/var/tmp` | Works | The socket works. **The pseudo terminal is refused** |
| `excluded` | `xcodebuild *` and `xcrun simctl *` run outside | Fails, as in `now` | **Works, 26 seconds** |
| names of folders | `TemporaryItems` and `swbuild.tmp.**`, with the simulator excluded | Fails when it links, 3 of 3 runs | Works, 17 to 32 seconds, 3 of 3 runs |
| **`chosen`** | The whole temporary folder of the account, with the simulator excluded | **Works, 6 to 8 seconds, 3 of 3 runs** | **Works, 17 to 25 seconds, 3 of 3 runs** |
| `off` | No sandbox | Works, 6 seconds | Works, 18 seconds |

**Why each part failed:**

- **A sandbox inside a sandbox.** Swift and Xcode start a sandbox of their own for `Package.swift`, and macOS refuses that. `swift test` needs `--disable-sandbox`. `xcodebuild` needs `-IDEPackageSupportDisableManifestSandbox=1 -IDEPackageSupportDisablePluginExecutionSandbox=1`, but only when it runs inside the sandbox.
- **Saving a file.** The libraries of Apple write a file to `TemporaryItems` first, and then move it to its place. This folder is in the temporary folder of the account (`getconf DARWIN_USER_TEMP_DIR`). `TMPDIR` does not change it. So Swift can't even save in the folder of its own task.
- **The new build system of Swift 6.4** also makes folders with names such as `swbuild.tmp.DFZkJb0y` there. Allowing these names was not enough, because the linker needs more. A list of names would also break with the next version of Swift, so the whole folder is allowed.

**What the documentation says about excluded commands:** a command with a redirection, a `cd`, a subshell or a variable as its name stays in the sandbox. So the agent must be told to write `xcodebuild` at the start, and without `> file`. Read, not tried.

## A package in a folder

Tried on 2027-01-02 with the case `folder`, which uses the settings that Maket makes itself. The package was in the folder `ios`.

The agent ran `cd ios` in one call, and `xcodebuild test …` in the next. **The tests in the simulator passed in 2 of 2 runs,** in 26 and 18 seconds. So the second command runs outside the sandbox, and in the folder of the first one.

## Through the checks of Maket

Tried on 2027-01-02, without an agent, with a package that has tests of Swift Testing and of XCTest. Maket read all tests with their reasons, from `swift test` and from the simulator. With the name of a device that does not exist, the run counted as not finished, and the output showed the list of devices.

## Two tests at the same time on one device

Two copies of the project ran `xcodebuild test` on the same device at the same moment, without an agent. Both passed, each in 18 seconds. Tried once, with a package that has no app and no stored data. Two tests of a real app could disturb each other.

## Imports that are not declared

`Greeting` imports `Store`, but `Package.swift` does not declare it.

| How it is built | Result |
|---|---|
| `swift build`, nothing built before | Refused |
| The same after `Store` was built | **Accepted, exit code 0** |
| `--explicit-target-dependency-import-check error`, nothing built before | Refused. With `--build-system native`, the message names both modules |

So the compiler is no reliable check, and Maket needs its own reader of imports.

## Python

Tried with Python 3.9.6, pytest 8.4.2 and import-linter 2.5.2.

- A fixture in `conftest.py` puts the id into the name in the report: `[shop.prices/1] test_doubles`.
- The `conftest.py` that an agent gets from Maket was tried on 2027-01-02. A test with two ids has both in its name.
- **One test file that can't be imported stops the whole run,** and the report holds only this file. With `--continue-on-collection-errors` the other tests run too, and the file counts as failed.

## A home folder of its own, for the commands of a guide

`HOME` was an empty folder. `swift test`, `python3 -m venv`, `pip install`, `pytest` and `npm install` work. They need to download their packages again.

Tried on 2027-01-02, without an agent:

- **A program that uses the libraries of Apple ignores `HOME`.** It finds the real home folder, and uses the other one only when `CFFIXED_USER_HOME` is set too.
- **`xcodebuild test` in the simulator works** with both variables set to an empty folder. All results were the same.

## What the reports hold

Tried on 2027-01-02 with one package that has tests of Swift Testing and of XCTest:

| Command | `report.xml` | `report-swift-testing.xml` |
|---|---|---|
| `swift test --xunit-output <folder>/report.xml` | **Not written.** The results of XCTest are in no report | Swift Testing |
| The same with `--parallel` | XCTest | Swift Testing |
| The code does not compile | Not written, exit code 1 | Not written |

- A test of Swift Testing that is turned off has `<skipped>` in the report.
- The simulator can write to `<report>.xcresult`. Each test is a node with the `nodeType` "Test Case" and the `result` "Passed", "Failed" or "Skipped". The reason is in a child with the `nodeType` "Failure Message". The name has no backticks there.
