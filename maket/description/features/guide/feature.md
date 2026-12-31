---
title: Get a guide for operating the product
contracts:
  - local-api
steps:
  diagram: flow
  list:
    - { id: write, text: "An agent reads the code and writes the guide." }
    - { id: follow, text: "Maket follows the guide on a clean copy of the project." }
    - { id: works, text: "Does each step show what the guide says?", no: third }
    - { id: save, text: "Maket saves the guide. Then it finishes the request.", end: complete }
    - { id: third, text: "Was this the third attempt?", no: write }
    - { id: choice, text: "Do you want to complete the request without a checked guide?", no: write }
    - { id: mark, text: "The guide says at its top which step failed. Then Maket finishes the request.", end: complete }
behaviours:
  - { id: 1, part: engine, text: "When all tasks are merged, an agent writes the guide, before Maket updates the main branch." }
  - { id: 2, part: runner, text: "Maket runs the commands of the guide on a clean copy of the project, without the steps that need a person." }
  - { id: 3, part: checks-local, text: "A program that a step of the guide starts keeps running during the next steps, and ends after the last one." }
  - { id: 4, part: checks-local, text: "If Maket is killed while it follows a guide, the programs of the guide end too." }
  - { id: 5, part: engine, text: "If a step fails, a new agent writes the guide and gets the reasons of all earlier attempts, and after three failed attempts Maket asks you." }
  - { id: 6, part: runner, text: "If you complete a request without a checked guide, the guide says at its top which step failed." }
  - { id: 7, part: runner, text: "If no agent could write a guide, the guide of an earlier request says at its top that it was not checked." }
  - { id: 8, part: runner, text: "The guide lists the temporary solutions that the product uses." }
  - { id: 9, part: views, text: "The guide on the Build Dashboard says which steps Maket has run, and which ones need a person." }
---

The guide says how a person starts the product, checks that it works, and stops it. It is written for somebody who has never seen the project. Each request that builds something replaces it.

The guide is the file `maket/description/guide/guide.md` of your project, and the Build Dashboard shows it. Only Maket writes this file. A proposal can't change it.

A request that builds nothing leaves the guide as it is.
