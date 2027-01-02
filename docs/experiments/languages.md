# Can an agent run tests in Go, Rust, Kotlin and Flutter?

- **Version:** Go 1.27.5, Rust 1.101.0 with cargo-nextest 0.9.155, Kotlin 2.5.0 with Gradle 9.9.4 and Java 21, Flutter 3.50.4, on macOS
- **Date:** 2027-01-02
- **Model:** `haiku`, because only the sandbox is tested and not the agent
- **Used:** about 0.04 dollars of estimated cost, from 25 starts
- **Repeat it:** `node adapters/harness-claude-code/experiments/languages.ts <language>:<case>`. It starts the real program and costs money. The programs of the language must be in `PATH`

**Answer:** yes, for all four. Each of the chosen ways below worked in 3 of 3 runs, and two of these runs began without any package. Rust needs no change of the sandbox.

**Not tried:** the Android SDK, tests in an Android emulator, and Flutter on a phone or in a simulator. The Android SDK has a licence that only the owner can accept.

## What each language needs in the sandbox

| Language | What failed | The chosen way |
|---|---|---|
| Go | It can't check certificates, because the sandbox blocks the service of macOS that does this | `SSL_CERT_FILE=/etc/ssl/cert.pem`. Folders of its own: `GOPATH`, `GOCACHE`. Addresses: `proxy.golang.org`, `sum.golang.org` |
| Rust | Nothing | `CARGO_HOME` in the folder for packages |
| Kotlin | Java does not read `HTTPS_PROXY`. Then the compiler could not write to the temporary folder of the account | `GRADLE_USER_HOME` in the folder for packages, with two files that Maket writes: a start script that gives Gradle the proxy, and `gradle.properties` with another temporary folder and without a background process. Six addresses of Gradle and Maven, and `dl.google.com` |
| Flutter | Its package tool can't check certificates either, and has no option for a file. The tool also writes into its own folder at each start | The setting `enableWeakerNetworkIsolation`, a clone of Flutter in the folder for packages, `PUB_CACHE`. Address: `pub.dev` |

**What was not chosen:**

- **`enableWeakerNetworkIsolation` for Go.** It works, but the documentation of Claude Code warns that data can leave through the service. Go has the better way.
- **`flutter pub get` outside the sandbox.** It works. But agents need a Flutter that they can change, and then a changed Flutter would run without limits.
- **Write access to the real folder of Flutter.** An agent could change the program that the owner and Maket use.

**Other results:**

- The clone took 4.4 seconds for 4 GB. On the file system of macOS it needs almost no space.
- **Gradle leaves a background process** after the agent has ended, when nobody turns that off.
- **The Gradle wrapper `./gradlew` can't download Gradle.** The download is redirected to `github.com`, which is not allowed. `gradle` must be installed.

## What the reports hold

| Language | The command writes | An id in brackets |
|---|---|---|
| Go | JSON lines, with `go test -json` | Yes, in `t.Run("[notes.greet/1] greets", …)`. Spaces become `_`, so two ids look like `[notes.greet/2,_notes.greet/3]` |
| Rust | JUnit, only with cargo-nextest, at a fixed path below `target` | No, a function name can't hold them |
| Kotlin | JUnit, one file for each test class. The folder can be set in the build file | No: `Name contains illegal characters: .[]/`. `@DisplayName` of JUnit 5 works |
| Flutter | JSON lines, with `--file-reporter json:<file>` | Yes, in the text of `test` and `testWidgets` |

- **In Rust and Kotlin, the id must be written as a name,** such as `notes_greet_1_greets`. With two `_` in a row, Rust prints a warning.
- **Kotlin runs its tests again** when the folder of the report is another one, so the second run also has a report.

**When the code does not compile:**

| Language | Exit code | Report |
|---|---|---|
| Go | 1 | Holds `build-fail` and the message of the compiler |
| Rust | 101 | Not written |
| Kotlin | 1 | Not written |
| Flutter | 1 | Holds a failed test with the name `loading <file>` |

Without any test, nextest ends with an error. With `--no-tests=pass` it ends with 0 and an empty report.

## Imports that are not declared

Rust and Kotlin refuse them: the compiler does not find the other module. Go has no such declaration inside one module. For Dart, this was not settled.
