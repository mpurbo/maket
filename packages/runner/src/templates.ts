export type PageKind = "overview" | "feature" | "detail" | "part" | "contract" | "decision" | "words";

/** Rules that a new project begins with. The owner's request can say something else. */
const DEFAULT_RULES: [string, string][] = [
  ["modular-parts", "Each part can be built, tested and replaced on its own."],
  ["pure-core", "Decisions and calculations are in code that reads no clock, file, network or random number."],
  ["contracts-only", "A part uses another part only through a contract."],
  ["test-first", "Each behaviour has a test that failed before its code was written."],
  ["observability", "Each failure is logged with its place and its cause, and without personal data."],
];

const RULES = 'rules:\n  - { id: "{{rule}}", text: "{{text}}" }\n';

/** The page as the agent returns it. The agent replaces each {{placeholder}}. */
export const TEMPLATES: Record<PageKind, { path: string; text: string }> = {
  overview: {
    path: "system.md",
    text: `---
title: "{{title}}"
purpose: "{{purpose}}"
${RULES}risks:
  - { area: "{{area}}", paths: ["{{path}}"] }
end_to_end:
  paths: ["{{path}}"]
  tests: ["{{path}}"]
  commands:
    test: '{{command}}'
---

{{text}}

1. {{step}}
`,
  },
  feature: {
    path: "features/{{feature}}/feature.md",
    text: `---
title: "{{title}}"
${RULES}---

{{text}}

- [{{title}}]({{detail}}.md)
`,
  },
  detail: {
    path: "features/{{feature}}/{{detail}}.md",
    text: `---
title: "{{title}}"
contracts: ["{{contract}}"]
behaviours:
  - { id: 1, part: "{{part}}", text: "{{behaviour}}" }
---

{{text}}

1. {{step}}
`,
  },
  part: {
    path: "parts/{{part}}/part.md",
    text: `---
title: "{{title}}"
stack: "{{stack}}"
paths: ["{{path}}"]
tests: ["{{path}}"]
uses: []
commands:
  test: '{{command}}'
  check: null
${RULES}---

{{text}}
`,
  },
  contract: {
    path: "contracts/{{contract}}/contract.md",
    text: `---
title: "{{title}}"
producer: "{{part}}"
consumers: ["{{part}}"]
stability: internal
---

{{text}}
`,
  },
  decision: {
    path: "decisions/{{decision}}.md",
    text: `---
title: "{{title}}"
about: ["{{part}}"]
---

- **Decision:** {{text}}
- **Reason:** {{text}}
`,
  },
  words: {
    path: "words.yaml",
    text: `own:
  - { word: "{{word}}", means: "{{meaning}}" }
preferred:
  - { write: "{{word}}", instead_of: ["{{other}}"] }
`,
  },
};

/** What the agent must know to write pages. It stands apart from the templates, because agents copy sentences into pages. */
export const INSTRUCTIONS = `1. Write for an engineer who reads English as a second language, and who has seen neither the request nor these instructions. Use common words and no idioms. Explain a word of the project where it first appears, or list it in \`words.yaml\` under \`own\`. Never explain Maket.
2. State each fact once, on one page. Another page that needs the fact links to that page. The link stands in a sentence about its own page, and no sentence says only what the other page contains. A link is relative, such as \`../../contracts/<id>/contract.md\`.
3. Write a behaviour as one full sentence that names who acts and on what condition.
4. A page has at most 400 words. When it needs more, move details to a detail page. A feature with detail pages has no behaviours of its own.
5. Choose how a page shows the steps of a feature or a contract. This is a guideline, so decide what helps the reader most:
   - About 5 steps or fewer, each short, with 2 or 3 parts: write a numbered list in the text, and no \`steps\` in the header.
   - More steps, longer steps, or more parts: write \`steps\` in the header with \`diagram: flow\`.
   - Many parts, and the order in time matters: write \`steps\` in the header with \`diagram: sequence\`.
6. When the header has \`steps\`, the text says in one or two sentences what happens. It does not repeat the steps, and it does not say that they are in the header. Maket draws them as a diagram below the text. Never write a diagram in the text, in any notation.
7. Each step has a short \`id\` that no other step of the page has, and that stays the same when the text changes.
   In a sequence, \`from\` acts and \`to\` receives. Both are the id of a part, or a name that is listed under \`outside\`, such as a person or another system. When somebody acts alone, both are the same. A step with \`back\` has no \`from\` and no \`to\`. It says that the sequence goes on again at an earlier step:

   \`\`\`yaml
   steps:
     diagram: sequence
     outside: ["{{who}}"]
     list:
       - { id: ask, from: "{{who}}", to: "{{part}}", text: "{{text}}" }
       - { id: answer, from: "{{part}}", to: "{{who}}", text: "{{text}}" }
       - { id: again, back: ask, text: "{{text}}" }
   \`\`\`

   In a flow, a step with \`no\` is a question. \`yes\`, \`no\` and \`next\` hold the id of the step that follows. Without \`yes\` or \`next\`, the following step of the list comes next. Each way ends at a step with \`end: complete\` or \`end: failed\`. A text has at most 90 characters:

   \`\`\`yaml
   steps:
     diagram: flow
     list:
       - { id: check, text: "{{text}}", yes: save, no: refuse }
       - { id: save, text: "{{text}}", end: complete }
       - { id: refuse, text: "{{text}}", end: failed }
   \`\`\`
8. Keep the default rules of a new project, except where the request says something else.`;

const FIELDS = `- Replace each placeholder between {{ and }}. Leave out a field or a line that the page does not need. \`title\`, \`purpose\`, \`stack\`, \`paths\`, \`tests\`, \`commands\`, \`producer\`, \`consumers\` and \`stability\` are always needed on the pages that have them.
- \`uses\` on a part holds the ids of the parts whose code it imports, and never a contract. Most parts leave it out.
- A feature without detail pages has its behaviours on its own page, \`feature.md\`.
- A behaviour has an id, a part and one sentence that a test can prove. The part is null when only an end-to-end test can prove it. When two apps must do the same, write the behaviour once, with all its parts: \`part: [ios, android]\`. Each of them gets its own test.
- The \`producer\` of a contract is null when an outside system offers it. \`stability\` is internal, deployed or external.
- Beside each contract page are \`schema.json\`, a JSON Schema, and \`examples/<name>.json\`. Each example matches the schema.
- \`about\` on a decision holds the ids of the parts, contracts and features that the decision concerns. The agents that build them get the decision.
- \`risks\` in the overview names areas such as sign-in, payments or personal data, with the paths of their code.
- \`words.yaml\` has no lines of ---. Write it only when the project has words of its own, or words that must not be used.`;

/** Each of these was tried. See docs/experiments/swift.md. */
const TEST_COMMANDS = `The name of each test in the report must hold the id of the behaviour in brackets. These commands were tried:

- Node: \`node --test --test-reporter=junit --test-reporter-destination="$MAKET_REPORT" "<files>"\`
- Swift without a simulator: \`swift test --disable-sandbox --parallel --xunit-output "$MAKET_REPORT"\`. For a package in a folder, add \`--package-path <folder>\`. The id stands in the name of the function: @Test func \`[shop.prices/1] doubles\`().
- iOS simulator: \`xcodebuild test -scheme <scheme> -destination 'platform=iOS Simulator,name=<device>' -derivedDataPath .derived -resultBundlePath "$MAKET_REPORT.xcresult"\`. For a package in a folder, put \`cd <folder> && \` before it. Write \`xcodebuild\` into the command itself, and not into a script. A Swift package needs no Xcode project, and its scheme has the name of the package.
- Python: \`python3 -m pytest --continue-on-collection-errors -o junit_family=xunit1 --junitxml="$MAKET_REPORT"\`, with the file \`conftest.py\` that puts the ids of a marker into the names.`;

/** The template of the overview, with the default rules in place of the placeholder for a rule. */
const newOverview = TEMPLATES.overview.text.replace(RULES, `rules:\n${DEFAULT_RULES.map(([id, text]) => `  - { id: ${id}, text: "${text}" }\n`).join("")}`);

/** The part of the prompt about pages. A project without a description gets the default rules in its overview. */
export const pagesSection = (isNew: boolean): string => [
  "## How to write pages",
  INSTRUCTIONS,
  "## The templates of the pages",
  FIELDS,
  "Each page starts with its fields as YAML between two lines of ---. A test command writes a JUnit report to the file named in $MAKET_REPORT.",
  TEST_COMMANDS,
  "Maket runs the test command of every part after each merge. For a part that has no files yet it must succeed without tests. The check command of a part runs after each merge too, when the part has files.",
  ...Object.entries(TEMPLATES).map(([kind, { path, text }]) => `### ${path}\n\n\`\`\`\`\n${(kind === "overview" && isNew ? newOverview : text).trimEnd()}\n\`\`\`\``),
].join("\n\n");
