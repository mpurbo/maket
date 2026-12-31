# Terms

The Build Dashboard, the command line, the messages and the documents use these terms, and no other word for the same thing. "Page" means only a page of the description.

| Term | Meaning | Replaces |
|---|---|---|
| Build Dashboard | What Maket shows in your browser: the request, the action required, and the structure with its status. It covers all five steps of a request, not only the step "Build" | web page, first page |
| Request | What you ask Maket to build or change | change |
| Proposal | New and changed pages of the description, and questions for you. An agent writes it for a request. Proposals of one request have numbers | shape, shaping |
| Description | The pages in `maket/description` that say what the system is and does | |
| Structure | The parts, the contracts between them, and the decisions about them | |
| Part | A piece of the system that runs or ships separately, such as an app or a service | |
| Contract | What one part offers to other parts, for example an API | link |
| Feature | Something that a user can do | |
| Behaviour | One sentence about a feature that a test can prove | |
| Steps | What happens in a feature or with a contract, in order. A page has them as a numbered list, or as a diagram when they are many or long | |
| Glossary | The words of the project with their meanings, and the words that should not be used. They are in the file `words.yaml` | words of the project |
| Source document | A text that you send with a request, such as a list of requirements. Maket keeps it unchanged in `maket/sources` | |
| Entry | One numbered piece of a source document: a list item, a paragraph or a row of a table | |
| Coverage | What happened to each entry of a source document: it is in the description, comes later, was dropped, or is not a requirement | |
| Conversation | Everything that you, the agents and Maket said about a request, in its order | |
| Decided by the agent itself | A decision that comes neither from the request nor from an answer of yours. An agent made it and gave its reason | |
| Guide | How a person starts the product, checks that it works, and stops it. An agent writes it, and Maket follows it on a clean copy of the project | |
| Reader check | Another agent reads the changed pages of a proposal before you do, and says what is not clear | |
| Action required | The questions and approvals that Maket waits for | what needs you, item |
| Your decision | Your answers, together with your approval or the changes that you request | |
| Task | One piece of the build. One agent works on it | |
| Temporary solution | Something simple that works now and must be replaced later, such as notes that are kept only in memory | stand-in |
| Failed task | A task that failed three times. Maket does not try it again | set aside |
| Agent | The program that writes proposals, plans, code, reviews, answers and guides | session |
| Simulated agent | A script that returns prepared results in place of an agent | fake, scripted fake |
| Usage limit | How much your plan for the agent allows in some hours or days. It is reset by itself, and Maket waits for that | |
| Spending limit | The most that the agents may spend for one request. You set it, and only you can raise it | |
| Sandbox | The limits for the shell commands of an agent: which folders they can change, and which internet addresses they can reach. It does not limit the tests that Maket starts | |
| Run health | How the work goes: the tokens and the time for each task, what the reviews found, and how long Maket waited for you | |
| Run data | What Maket stores about a project outside the project: the log, your decisions and the working folders | |

## Words for status

A part in the diagram shows one of these. The first row that fits counts.

| Status | When |
|---|---|
| No features | The description of the part names no feature |
| Planned | None of its features is started or finished, and all belong to the open request |
| Building, n of m features | The open request builds features of this part, and not all of them are finished |
| No record | Maket has no test result for at least one feature. The code may exist. This happens after the run data was deleted |
| Temporary solution | Everything works, and at least one feature uses a temporary solution |
| Complete | The tests prove every feature |

## Names in the code and in the log

They keep their older words, such as `shape` and `stand-in`, because the logs of milestone 1 contain them. The files in `maket/build` also keep the old words, for example `shape:2:1.md`.
