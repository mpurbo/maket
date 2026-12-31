---
title: Local API
producer: server
consumers:
  - web
  - cli
stability: internal
---

HTTP on 127.0.0.1 with JSON bodies. The schema and the examples describe the answers of `GET /api/dashboard`, `GET /api/page/<id>`, `GET /api/health`, `GET /api/conversation`, `GET /api/coverage`, `GET /api/agents` and `GET /api/guide`.

| Request | Answer |
|---|---|
| `GET /?token=<token>` | Sets a cookie and leads to the Build Dashboard |
| `GET /api/dashboard` | The content of the Build Dashboard |
| `GET /api/page/<id>` | The content of one page of the description, or 404. An id is `overview`, or a kind and a name, such as `feature:notes.add` |
| `GET /api/trace/<task>` | Everything that happened to a task |
| `GET /api/health` | Measures of the run |
| `GET /api/conversation` | What the owner and the agents wrote about the last request, or 404 before the first one |
| `GET /api/coverage` | What happened to each entry of the source document of the last request, or 404 when it has none |
| `GET /api/agents` | What each agent does now, with its last 10 reports. The dashboard has the same under `agents` |
| `GET /api/guide` | How to operate the product, or 404 without a guide |
| `GET /api/stream` | Server-sent events: `changed` after each event, `agents` when an agent does something else, at most once in a second, and `notify` with a text |
| `POST /api/requests` with `{ text }`, or `{ text, source: { name, text } }` with a source document | 200, 400, or 409 with the reason |
| `POST /api/decisions` with `{ request, proposal, answers, verdict, text }` | 200, 400, or 409 with the reason |
| `POST /api/questions` with `{ request, proposal, text }` | 200, 400, or 409 with the reason |
| `POST /api/feedback` with `{ request, about, says, isOn }` | 200, 400, or 409 with the reason |
| `POST /api/retry` with `{ item, answer }` | 200, 400, or 409 with the reason |
| `POST /api/limit` with `{ usd }` | 200, 400, or 409 with the reason |

- A decision holds everything at once. `request` and `proposal` are those that `GET /api/dashboard` shows under `decision`, so an old browser tab or command can't approve another proposal. `answers` gives the choice for each question id. `verdict` is `approved`, `changes-requested` with a `text`, or null when only answers are sent.
- A question leaves the proposal as it is. The dashboard shows the answer under `decision`, in `asked`. Until then, the next question is refused.
- An extra answer says that Maket did not need to ask (`not-needed`) or should have asked (`should-have-told`). It changes nothing in the request. `about` and `says` are those of a `subject` that the dashboard shows. `isOn` is false to take it back.
- While a proposal waits, `GET /api/page/<id>` shows the version of the proposal and marks what changes. A page that the proposal removes is shown as it is in the main branch.
- `POST /api/retry` tries again what waits for the owner. `item` is one of those that `GET /api/dashboard` shows under `retries`. Without it, the one that waits longest is tried again. An item with `other` also accepts the `answer` that stands there.
- `POST /api/limit` changes the most that the open request may cost, in dollars. `usd` is a number above 0, or null for no limit. A limit that is not above what the request has used is refused. `GET /api/dashboard` shows under `raise` when the agents wait for a higher limit.
- Every request except the first needs the cookie, or the header `Authorization: Bearer <token>`. Without it the answer is 401.
- A request with another `Host` or another `Origin` than the server's own gets 403.
