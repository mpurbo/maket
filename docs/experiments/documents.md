# Can an agent propose from thousands of requirements in several files?

- **Version:** Claude Code 2.1.358, on macOS, with the sign-in of a subscription
- **Date:** 2027-01-01
- **Model:** the default of Claude Code, which was `claude-opus-5-6`, with room for 1,000,000 tokens
- **Used:** 5.46 dollars of estimated cost, from 25 starts
- **Repeat it:** `node adapters/harness-claude-code/experiments/documents.ts <one | read | propose | check | diagram>`. It starts the real program and costs money. `GARDENS=4` before it makes the input four times as large

**Answer:** yes, in one session. Reading the documents in sections first was not better, and cost twice as much.

## The input

An invented product for community gardens: five Markdown files with 2,522 entries and 150,000 characters, and three pictures of screens. The larger one has 10,022 entries. The request asks only for the first journey: find a garden, see its free plots, ask for one.

14 entries have an answer that was known before. 10 belong to the request, and 3 of these stand far from their subject, such as a rule about offline use below "Statistics". One is replaced by an entry at the end of another file. Three are background.

**The coverage used ranges:** one line covers the entries `from` to `to` of one file with the same status and the same reason.

## Results

| Way | Entries | Lines of coverage | Missing or twice | Known answers | Seconds | Dollars |
|---|---|---|---|---|---|---|
| One session | 2,525 | 30 | 0 | 14 of 14 | 170 | 0.97 |
| 20 sessions for the sections, then the proposal | 2,525 | 32 | 0 | 13 of 14 | about 260 | 2.05 |
| One session | 10,025 | 31 | 0 | 14 of 14 | 163 | 2.38 |

The entries are those of the files and one for each picture. The one different answer was "Most gardens have between 10 and 60 plots", which the proposal used as a limit. That can also be right.

- **Pictures:** every proposal opened all three, and wrote behaviours that only a picture shows, such as the button "Ask for this plot".
- **The pages** of the first two runs repeated one and three sentences on two contract pages, which the form check refuses. In the third run it found nothing.

**What this does not show:** most entries were made from 100 patterns, so entries with the same answer stood next to each other. In a real document they are mixed, so the coverage has more lines and costs more. Each way was tried once for each size.

## A second agent checks what is left out

It got the 6 entries that the proposal marked as "dropped" or "not a requirement", and 3 more that were marked wrong on purpose. It named exactly these 3, each with a correct reason. 6 seconds, 0.04 dollars.

## A missing diagram

The pages of all three proposals had at most 5 steps in a list, so the guideline asks for no diagram, and they had none.

A reader got four pages without a diagram: 7 steps in a list, 7 steps in sentences, 3 steps, and 7 rules. It named the first two and nothing else. 4 seconds, 0.03 dollars.
