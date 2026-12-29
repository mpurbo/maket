# Does a reader find what a person marked?

- **Version:** Claude Code 2.1.358, on macOS, with the sign-in of a subscription
- **Date:** 2026-12-29
- **Used:** 0.46 dollars of estimated cost, from 54 starts
- **Repeat it:** `node adapters/harness-claude-code/experiments/reader.ts <text> <model>`. It starts the real program and costs money

**Answer:** yes, with the model `sonnet` and the third version of the prompt. `haiku` is not steady enough.

## What was tried

An agent without any tool got the text of some pages and fixed questions about each one. It returned its answers, and the sentences that it did not understand.

| Text | What it is | What is expected |
|---|---|---|
| `old` | The overview of Maket after milestone 1, with title and purpose, without the rest of the header | The agent finds at least 3 of the 4 places that the owner marked in `docs/feedback/milestone-1.md`, in at least 2 of 3 runs |
| `good` | The features "Add a note" and "List all notes" of the mock-ups, with steps and behaviours | The agent reports at most 1 thing in each run |
| `now` | The overview of Maket on 2026-12-29, in the same form as `old` | Nothing. It shows what the agent says about a long page |

The four places of `old`:

1. "a scripted fake in place of a real agent"
2. The word "Shape", which nobody explained
3. "A session proposes a change of the description, and asks its questions."
4. "A session proposes tasks. Code checks them."

A place counts when its sentence is listed. "Shape" counts only when the agent names this word, or lists it with its sentence. A question with the answer null counts as one thing.

## No tools

`--tools ""` together with `--json-schema` returns a result. The only tool of the session is then `StructuredOutput`, which the program uses for the result itself. So the reader check can use `--tools ""`.

## The results

| Prompt | Model | `old`, places found in each run | `good`, things reported in each run | Good enough |
|---|---|---|---|---|
| 1 | `haiku` | 3, 2, 4 | 6, 5, 5 | No |
| 1 | `sonnet` | 3, 2, 2 | 1, 1, 1 | No |
| 2 | `haiku` | 3, 3, 4 | 2, 2, 8 | No |
| 2 | `sonnet` | 1, 2, 1 | 1, 1, 1 | No |
| 3 | `haiku` | 2, 3, 2 | 2, 2, 1 | No |
| 3 | `sonnet` | 3, 2, 3 | 1, 1, 1 | **Yes** |
| 3, once more | `sonnet` | 3, 3, 3 | 1, 1, 1 | Yes |

- The one thing in `good` is always the same, and it is true: the page "List all notes" does not say what happens when something goes wrong.
- `haiku` reports things that every engineer knows, such as the status code 201, or the name of a part.
- `sonnet` does not find "a scripted fake" with the third version. It listed this place only once, with the first version. The other three places are found in five of six runs.
- For `now`, `sonnet` listed 5, 8 and 10 sentences with the third version, and `haiku` 4, 5 and 2. Four sentences came in every run of `sonnet`. They begin with "After step 2, step 3 follows", "When an earlier task of the request", "When a review itself fails" and "Sometimes no agent can work". The page has 714 words.

**What this means for Maket:** the reader finds something on almost every page, also on a short and clear one. So most proposals will be rewritten once, and some remarks will stay after the rewrite.

## The cost of one reading

| Text | `haiku` | `sonnet` | Seconds with `sonnet` |
|---|---|---|---|
| Two short pages | 0.001 to 0.003 dollars | 0.007 to 0.013 dollars | 4 to 6 |
| One long page | 0.001 to 0.003 dollars | 0.011 to 0.028 dollars | 6 to 16 |

A proposal has at most two readings, and one more session of the agent that writes the proposal. That session costs more than both readings. Its cost was not measured here.

## The recommended model

`sonnet`. A stronger model was not tried.

## The prompt

This is the third version, which Maket uses:

```text
You are an engineer. English is your second language. You know the usual words of software engineering, such as HTTP status codes, ids, branches and tests. You have never seen this project.

Read the pages below and answer the questions about each one, only from what the pages say. If the pages do not say it, the answer is null.

Then go through the pages again, sentence by sentence, also the labels. List every sentence, copied exactly, for which one of these is true, and say what you did not understand. List it also when you can guess what it means, because only the listed sentences are corrected:

- It uses a word in a meaning that belongs to this project, and the pages do not explain it. A name for a part of the system is clear when the pages show what that part does.
- You can't say who or what acts, or what exactly is done.
- You had to read it twice.

Do not list a sentence only because you would write it differently, or because you would like to know more details. When everything is clear, the list is empty.
```

After it, each page has a heading with its path and its kind, its questions as a list, and its text as a quotation.

The questions:

| Page | Questions |
|---|---|
| Overview | What does the system do, and for whom? What happens from the start to the end, and who does each step? |
| Feature | Who uses this feature, and what do they get? What happens, step by step, and who does each step? What happens when something goes wrong? |
| Contract | What does the user of the contract send, and what comes back? What comes back when something wrong is sent? |
| Part | What does this part do? Which other parts does it work with? |

The questions for a contract and a part were not tried.

## The earlier versions of the prompt

The first version:

```text
You are an engineer. English is your second language. You have never seen this project. Read the pages below and answer the questions about each one, only from what the pages say. If the pages do not say it, the answer is null. Then list each sentence that you had to read twice or that uses a word nobody explained, copied exactly, and say what you did not understand. Do not list a sentence only because you would write it differently.
```

The second version was the third one without two sentences: "List it also when you can guess what it means, because only the listed sentences are corrected", and "A name for a part of the system is clear when the pages show what that part does". It said "List each sentence" in place of "List every sentence". In the texts of `good`, the label of a behaviour of several parts was "Several parts together" until then. The mock-ups say "All parts together", so the third version used this.

## Every run

The number of places found in `old`, and of things reported in `good` and `now`.

| Prompt | Text | Model | Result | Dollars |
|---|---|---|---|---|
| 1 | `old` | `haiku` | 3 | 0.0015 |
| 1 | `old` | `haiku` | 2 | 0.0006 |
| 1 | `old` | `haiku` | 4 | 0.0012 |
| 1 | `old` | `sonnet` | 3 | 0.0257 |
| 1 | `old` | `sonnet` | 2 | 0.0110 |
| 1 | `old` | `sonnet` | 2 | 0.0124 |
| 1 | `now` | `haiku` | 6 | 0.0019 |
| 1 | `now` | `haiku` | 7 | 0.0020 |
| 1 | `now` | `haiku` | 8 | 0.0021 |
| 1 | `now` | `sonnet` | 7 | 0.0276 |
| 1 | `now` | `sonnet` | 9 | 0.0192 |
| 1 | `now` | `sonnet` | 5 | 0.0131 |
| 1 | `good` | `haiku` | 6 | 0.0024 |
| 1 | `good` | `haiku` | 5 | 0.0015 |
| 1 | `good` | `haiku` | 5 | 0.0013 |
| 1 | `good` | `sonnet` | 1 | 0.0110 |
| 1 | `good` | `sonnet` | 1 | 0.0074 |
| 1 | `good` | `sonnet` | 1 | 0.0073 |
| 2 | `old` | `haiku` | 3 | 0.0026 |
| 2 | `old` | `haiku` | 3 | 0.0019 |
| 2 | `old` | `haiku` | 4 | 0.0019 |
| 2 | `old` | `sonnet` | 1 | 0.0159 |
| 2 | `old` | `sonnet` | 2 | 0.0123 |
| 2 | `old` | `sonnet` | 1 | 0.0132 |
| 2 | `good` | `haiku` | 2 | 0.0022 |
| 2 | `good` | `haiku` | 2 | 0.0018 |
| 2 | `good` | `haiku` | 8 | 0.0032 |
| 2 | `good` | `sonnet` | 1 | 0.0113 |
| 2 | `good` | `sonnet` | 1 | 0.0072 |
| 2 | `good` | `sonnet` | 1 | 0.0074 |
| 3 | `old` | `haiku` | 2 | 0.0023 |
| 3 | `old` | `haiku` | 3 | 0.0029 |
| 3 | `old` | `haiku` | 2 | 0.0020 |
| 3 | `old` | `sonnet` | 3 | 0.0175 |
| 3 | `old` | `sonnet` | 2 | 0.0142 |
| 3 | `old` | `sonnet` | 3 | 0.0153 |
| 3 | `old` | `sonnet` | 3 | 0.0211 |
| 3 | `old` | `sonnet` | 3 | 0.0153 |
| 3 | `old` | `sonnet` | 3 | 0.0127 |
| 3 | `now` | `haiku` | 4 | 0.0026 |
| 3 | `now` | `haiku` | 5 | 0.0027 |
| 3 | `now` | `haiku` | 2 | 0.0024 |
| 3 | `now` | `sonnet` | 5 | 0.0179 |
| 3 | `now` | `sonnet` | 8 | 0.0217 |
| 3 | `now` | `sonnet` | 10 | 0.0250 |
| 3 | `good` | `haiku` | 2 | 0.0015 |
| 3 | `good` | `haiku` | 2 | 0.0016 |
| 3 | `good` | `haiku` | 1 | 0.0013 |
| 3 | `good` | `sonnet` | 1 | 0.0130 |
| 3 | `good` | `sonnet` | 1 | 0.0073 |
| 3 | `good` | `sonnet` | 1 | 0.0073 |
| 3 | `good` | `sonnet` | 1 | 0.0097 |
| 3 | `good` | `sonnet` | 1 | 0.0073 |
| 3 | `good` | `sonnet` | 1 | 0.0074 |
