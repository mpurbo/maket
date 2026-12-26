---
title: Local API
producer: server
consumers:
  - web
  - cli
stability: internal
---

HTTP on 127.0.0.1 with JSON bodies. The schema and the examples describe the answer of `GET /api/dashboard`, which is everything that the Build Dashboard shows.

| Request | Answer |
|---|---|
| `GET /?token=<token>` | Sets a cookie and leads to the Build Dashboard |
| `GET /api/dashboard` | The content of the Build Dashboard |
| `GET /api/trace/<task>` | Everything that happened to a task |
| `GET /api/health` | Measures of the run |
| `GET /api/stream` | Server-sent events: `changed` after each event, `notify` with a text |
| `POST /api/requests` with `{ text }` | 200, 400, or 409 with the reason |
| `POST /api/decisions` with `{ proposal, answers, verdict, text }` | 200, 400, or 409 with the reason |
| `POST /api/retry` with `{}` | 200, or 409 with the reason |

- A decision holds everything at once. `answers` gives the choice for each question id. `verdict` is `approved`, `changes-requested` with a `text`, or null when only answers are sent.
- `POST /api/retry` tries again to finish a request whose end was refused.
- Every request except the first needs the cookie, or the header `Authorization: Bearer <token>`. Without it the answer is 401.
- A request with another `Host` or another `Origin` than the server's own gets 403.
- Until the new Build Dashboard replaces the old page, the old addresses also work: `GET /api/overview`, `POST /api/changes`, `POST /api/items/<id>` and `POST /api/looked`.
