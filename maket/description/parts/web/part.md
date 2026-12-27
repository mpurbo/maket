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

What the owner sees in the browser: the request and its current step, the action required, the structure as a diagram, failed tasks and temporary solutions.

- It uses only the local API, and draws what `GET /api/dashboard` gives. It computes nothing about the project itself.
- The rules of the buttons are in `decision.js`, which does not use the document of the browser, so that Node can test it.
- It keeps the selected answers and the text of "Request changes" in the browser tab until the owner sends them.
- A section is drawn again only when its data is new, so a refresh never removes what the owner is typing.
- It writes every text with `textContent`, never as HTML.
- It asks for permission to show notifications only after a click.
