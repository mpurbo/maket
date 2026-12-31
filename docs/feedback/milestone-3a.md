# Feedback on milestone 3a

From the real run of part 8a.2 on 2026-12-30 and 2026-12-31: the notes example, and then "delete a note by its number".

## The section "Approval of proposal 1"

1. When I expand the details of a part (click on a part in the diagram, for example "Command line tool"), I see literal Markdown. Text in backticks is not shown as code, and a link is shown with its brackets.
2. The title "Changed pages (6)":
   - "Page" is too general. "Artifact" could be better, or another word.
   - All of them were new, so "Changed" is confusing.
   - A table would be simpler, with "New" or "Changed" as a value in a column:

     | Name | Type | Update | Scope |
     |---|---|---|---|
     | Notes | Overview | New | 5 rules |
     | Save and list notes | Feature | New | 15 behaviours |

3. The title "Words of the project" is strange. "Glossary" is sufficient. The line "Words. New page, 4 new words" is not necessary.
4. The words can be a table too:

   | Word | Meaning | Update |
   |---|---|---|
   | Note | A short text that the user saved, together with its id. | New |
   | Service | The program that keeps the notes and answers requests over HTTP. | New |

5. The title "Changed decisions" is smaller than the others. It looks like a subsection of "Words of the project", but it is not.
6. "Use the service on one computer only" was asked as a question before. "Keep the notes in one text file" was not asked anywhere, so I don't see where it comes from.
7. When I expand a changed decision, I also see literal Markdown. The overview shows the same decisions correctly.

## Failures and progress

8. When the request failed, the circle of the current step stayed blue. It should be red.
9. When I opened the Build Dashboard early in the second run, it showed an unfinished proposal and did not say so clearly. I thought that I had to decide something, but there was no section for a decision. There was a status text, but it did not stand out. Grey out the page until it is ready for me, and highlight the status.

## The failed run and the second run

10. The first real run ended with two failed tasks. Both causes were bugs in Maket, fixed in `7dd92c3`.
11. The Build Dashboard did not help me to find the cause. It showed only the last reason for each task, and "did not finish" was misleading.
12. The only way out was to delete everything and pay for a new run. The failed run cost about 4.18 dollars.
13. The second run reached the spending limit of 5 dollars. I raised it to 20, and the request was complete at 5.86 dollars.

## What the proposals needed

| | First request | Second request |
|---|---|---|
| Times that a proposal was written | 3 | 3 |
| Cost of writing and reading | 0.85 dollars | 0.83 dollars |
| Part of it after the first reading | 0.22 dollars | 0.52 dollars |
| Result of the last writing | Refused by the form check, so the version before it counted | Accepted |

All three checks that failed had the same kind of problem: "This sentence is also on ...". The instructions tell the agent to link to a fact on another page. When two pages link to the same place, the agent writes the same sentence on both, and the form check refuses it.

## Other answers

- The remarks "Not clear" were useful.
- "Run health" is fine.
- Test S5 was not done, because I work alone at the moment. So no other person has read the pages yet.
- The diagrams of the steps are not judged yet, because the pages of this run have none.

## What was changed before the merge

- Points 1 to 5, 7, 8, 9 and 11 are done. The column that point 2 and 4 call "Update" has the name "Change". Only the sections of the unfinished proposal are grey, so that the status stays easy to read.
- Point 6: the section now has the title "Decisions in this proposal", and says that the agent makes some decisions itself. Which decisions these are comes with milestone 3b.
- Point 12, a way out of a failed task, belongs to milestone 4.
- Point 13: the runbook now sets a limit of 10 dollars.
- Two pages may now link to the same page with the same sentence.
