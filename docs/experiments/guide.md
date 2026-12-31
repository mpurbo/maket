# Can a real agent cover a document, answer a question and write a guide?

- **Version:** Claude Code 2.1.358, on macOS, with the sign-in of a subscription
- **Date:** 2026-12-31
- **Model:** the default of Claude Code, which was `claude-opus-5-6`. The recording of the tools used `haiku`
- **Used:** 1.36 dollars of estimated cost, from 7 starts
- **Repeat it:** `node adapters/harness-claude-code/experiments/guide.ts <document | question | guide | tools>`. It starts the real program and costs money

**Answer:** yes, all three. Each guide worked at the first attempt.

## Every run

| What | Version of the prompt | Result | Seconds | Dollars |
|---|---|---|---|---|
| Document | 1 | Coverage without a mistake. The pages had two mistakes, see below | 115 | 0.3816 |
| Document | 2 | Coverage without a mistake. The pages can be read, and the form check finds nothing | 114 | 0.3399 |
| Question | 1 | Correct, but 155 words | 5 | 0.0906 |
| Question | 2 | Correct, 141 words | 5 | 0.0801 |
| Guide | 1 | All 5 commands worked, and 1 step was for a person | 28 | 0.2601 |
| Guide | 1 | All 6 commands worked, and 1 step was for a person | 27 | 0.2076 |
| Tools | | One line for each of Read, Bash, Grep and Glob | 11 | 0.0036 |

The cost of a document is the cost of the whole proposal, with all its pages. What the coverage list alone costs is not known.

## The document

The agent wrote the first proposal for an empty project. The document had these 13 entries. 1, 2 and 9 are background, 11 replaces 7, and 12 and 13 say "later":

1. Our office has a shelf with about 200 books that everybody may borrow.
2. Until now, people wrote on a sheet of paper who has which book.
3. A person can add a book with its title and its author from the terminal. The tool prints the number of the book.
4. A person can lend a book to somebody, with the number of the book and the name of the borrower.
5. A book that is lent out can't be lent again before it is returned.
6. A person can mark a book as returned.
7. A loan lasts two weeks.
8. The list shows each book with its number, its title, and who has it until when.
9. Most people borrow one or two books in a year.
10. A small service keeps the books and the loans. The command line tool talks to it over HTTP, and never reads the data in another way.
11. A loan lasts four weeks. This was decided after the first version of this document.
12. Later, the borrower gets an email two days before the loan ends.
13. Later, a person can search for the books of an author.

Good enough meant: no entry is missing or listed twice, each behaviour or rule under `where` exists, and no requirement is marked as "not a requirement". Both runs passed. Both put 1, 2 and 9 under `not-a-requirement`, 7 under `dropped`, 12 and 13 under `later`, and the rest under `included`.

**The agent names the rule of a part as `parts/cli/part.md#http-only`.** That is the path of the page and the id of the rule, as in `system.md#no-direct-access`. So the check of the coverage must accept this form for the pages of parts and features too.

**What was wrong with the pages of run 1.** Both mistakes come from the prompt as it is today, and not from the coverage list. Each one would have cost another attempt:

| Mistake | Sentence in version 2 |
|---|---|
| Each path began with `maket/description/`, so no page was found | "Each path is relative to maket/description, such as `system.md` or `features/notes/add.md`." in place of "The path starts below maket/description." |
| A part named a contract under `uses` | "`uses` on a part holds the ids of the parts whose code it imports, and never a contract. Most parts leave it out." |

Version 2 did not have these mistakes, but one run does not prove that they never come back. The product gets the two sentences together with the section on the coverage.

The section on the coverage is the same in both versions:

```text
## The source document

The request has a source document. Each entry below has a number. In `coverage`, list every number exactly once.

- `included`: the proposal does what the entry asks. Name the behaviours or rules under `where`, such as "notes.add/3" or "system.md#no-direct-access".
- `later`: it is a requirement, but not part of this proposal.
- `dropped`: it is a requirement that nobody should build, for example because another entry replaces it.
- `not-a-requirement`: it only explains or describes.

The last three need a reason in one sentence under `why`, written for the person who wrote the document. When you are not sure whether an entry is a requirement, it is one.
```

After it, each entry stands with its number.

## The question

The question was "Why does the service keep the data, and not the command line tool?", about the proposal of the second document run. Good enough meant: the answer uses only facts of the request and the proposal, and has at most 150 words.

Both answers quoted the request and said that it gives no reason. Each other fact stands in the proposal. Both said that "Request changes" is the way to get something else. The first one was 5 words too long, so version 2 asks for at most 120 words, and not 150:

```text
A person must decide about the proposal below, and asks you a question. Answer only from the request, the proposal and the files of the project. If they do not say it, say so. Do not change the proposal, and do not promise a change. When the person should request a change, say that they can press "Request changes". Use at most 120 words, common words and no idioms.
```

After it come the request with the document, the pages of the proposal with its questions, and the question of the person.

## The guide

The agent got a clean copy of the example with its description, and could only read. The commands were then run as the check of the guide will do it: in this order, each in a new shell, and the service kept running. Both guides passed at the first attempt, so it was not tried what the agent does with the reasons of a failed attempt.

- Both guides began with a check of the version of Node, which nobody had asked for.
- Both used the tests of the project as the last step under `test`, with `expect` "pass 8".
- One step had a command and no `expect`. This is allowed, and the command must then only end without an error.
- One `expect` had two lines.

```text
All tasks of this product are built and tested. Write the guide for a person who has never seen it, and who has a clean copy of the project. Read the code, and do not guess.

- `start`: everything from the clean copy to the running product, also the installation of packages.
- `test`: how the person sees that it works, with a real example.
- `stop`: how to end it.

Each command runs in the folder of the project, in a new shell, on one line, and must work without an answer from the keyboard. `expect` is a short text that the command prints each time, without a time, a path or a random number. Set `stays` for a command that keeps running. Set `person` only when a person must do the step, such as pressing Ctrl+C or typing a password. A program runs every other step after you, in this order.
```

After it come the overview, the temporary solutions in use, and why earlier attempts failed.

## The tools

An agent that writes a guide has no shell, so a session of its own recorded the lines of the tools, in `adapters/harness-claude-code/src/recorded/activity.jsonl`.

| Tool | Fields of `input` |
|---|---|
| Read | `file_path`, an absolute path |
| Bash | `command`, `description` |
| Grep | `pattern`, `path`, also `glob`, `output_mode` and `head_limit` |
| Glob | `pattern` |

When a result is long, Claude Code saves it in a file in the folder of its settings, and the agent reads that file. So a report can name a path outside the project.

## Changed after the experiment

The final review of milestone 3b added two things to the prompt of the guide, in `packages/runner/src/guide.ts`: data outside the folder stays there after each run, and where the guide of an earlier request is. The real agent has not tried this version yet.
