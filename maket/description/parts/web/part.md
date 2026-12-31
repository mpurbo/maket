---
title: Build Dashboard
stack: HTML, CSS and JavaScript without a framework
paths:
  - packages/web/**
tests:
  - packages/web/**/*.test.js
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/web/**/*.test.js"'
---

What the owner sees in the browser: the request and its current step, the action required, the structure as a diagram, the changed pages of a proposal, failed tasks and temporary solutions. Each feature, contract and part has a page of its own. The conversation, the coverage of a source document and the guide have addresses of their own too.

- It uses only the local API, and draws what `GET /api/dashboard` and `GET /api/page/<id>` give. It computes nothing about the project itself, not even the positions in a diagram.
- The rules of the buttons are in `decision.js`, and the addresses of the pages are in `route.js`. Both do not use the document of the browser, so that Node can test them.
- It keeps the selected answers and the text of "Request changes" in the browser tab until the owner sends them. The text also stays when a new proposal comes.
- A section is drawn again only when its data is new, so a refresh never removes what the owner is typing.
- It writes every text with `textContent`, never as HTML.
- It asks for permission to show notifications only after a click.
