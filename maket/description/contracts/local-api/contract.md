---
title: Local API
producer: server
consumers:
  - web
  - cli
stability: internal
---

HTTP on 127.0.0.1 with JSON bodies. The schema and the example describe the answer of `GET /api/overview`, which is the data of the first page.

| Request | Answer |
|---|---|
| `GET /?token=<token>` | Sets a cookie and leads to the page |
| `GET /api/overview` | The overview |
| `GET /api/trace/<task>` | Everything that happened to a task |
| `GET /api/health` | Measures of the run |
| `GET /api/stream` | Server-sent events: `changed` after each event, `notify` with a text |
| `POST /api/changes` with `{ text }` | 200, or 409 with the reason |
| `POST /api/items/<id>` with `{ answer }` | 200, or 409 with the reason |
| `POST /api/looked` | 200 |

- Every request except the first needs the cookie, or the header `Authorization: Bearer <token>`. Without it the answer is 401.
- A request with another `Host` or another `Origin` than the server's own gets 403.
