---
title: Web page
stack: HTML, CSS and JavaScript without a framework
paths:
  - packages/web/**
tests:
  - packages/web/**/*.test.js
commands:
  test: 'node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "packages/web/**/*.test.js"'
---

The first page, in the owner's browser. It shows what needs the owner, the parts with the status of their features, the links between parts, and what changed in the structure.

- It uses only the local API.
- It writes every text with `textContent`, never as HTML.
- It asks for permission to show notifications only after a click.
