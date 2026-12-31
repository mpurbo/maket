---
title: Send a source document
contracts:
  - local-api
behaviours:
  - { id: 1, part: description, text: "Maket divides a source document into numbered entries, and no word of it is lost." }
  - { id: 2, part: description, text: "If Maket can't read a document, for example because it is a picture or too long, it refuses the request and says why." }
  - { id: 3, part: runner, text: "If a proposal says nothing about an entry, a new agent writes the proposal again, and gets the numbers of the missing entries." }
  - { id: 4, part: attention, text: "A proposal for a source document always waits for your approval, also when the structure stays the same." }
  - { id: 5, part: views, text: "An approval shows the entries in four groups: in this proposal, later, dropped, and not a requirement." }
  - { id: 6, part: views, text: "The coverage shows for each entry where it is in the description and if it is built, or why it was left out." }
  - { id: 7, part: runner, text: "Maket saves the document and its coverage together with the approved proposal." }
---

A request can have a source document: a text that describes what you want, such as a list of requirements. You send it with the option `--source` of the command `request`. Then you can see that no requirement was forgotten.

1. Maket divides the document into entries. A list item, a paragraph and a row of a table are each one entry.
2. The agent that writes the proposal says for each entry what happens to it. An entry that is left out needs a reason.
3. You read the entries that are left out before you approve. If one is in the wrong group, request changes.
4. The document and its coverage are in the folder `maket/sources` of your project. The Build Dashboard shows how far each entry is built.
