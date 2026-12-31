import type { CoverageRow, Dashboard, Inline, TextBlock, TraceLine } from "@maket/contracts";

type Request = NonNullable<Dashboard["request"]>;
type Decision = NonNullable<Dashboard["decision"]>;
type Coverage = NonNullable<NonNullable<Decision["approval"]>["coverage"]>;
type Box = Dashboard["structure"]["boxes"][number];

/** Writes a complete command for the project: its name, and what follows the path of the project. */
export type Command = (...words: string[]) => string;

/** The complete address of a page, which works in every browser. `to` is one such as "#/feature/notes.add". */
export type Address = (to: string) => string;

const indent = (text: string, by = "  "): string => text.split("\n").map((line) => (line === "" ? "" : `${by}${line}`)).join("\n");
const quoted = (names: string[]): string => names.map((n) => `“${n}”`).join(" and ");
const withCount = (heading: string, n: number): string => `${heading} (${n})`;

export const dollars = (usd: number): string => usd.toFixed(2);

// The Build Dashboard shows the same texts. They are in packages/web/public/words.js, and end-to-end.test.ts compares both.

export const costText = ({ usd, limitUsd, isPlan }: NonNullable<Request["cost"]>): string => {
  const used = `Cost: about ${dollars(usd)}`;
  if (limitUsd !== null) return `${used} of ${dollars(limitUsd)} dollars`;
  return `${used} dollars${isPlan ? " at list prices, covered by your plan" : ""}`;
};

const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? "" : "s"}`;

const duration = (ms: number): string => {
  const all = Math.floor(ms / 60_000);
  const [hours, minutes] = [Math.floor(all / 60), all % 60];
  if (all === 0) return "less than a minute";
  return [...(hours === 0 ? [] : [count(hours, "hour")]), ...(minutes === 0 ? [] : [count(minutes, "minute")])].join(" ");
};

export const timeText = ({ workedMs, stoodStillMs }: NonNullable<Request["time"]>): string =>
  `Time: worked for ${duration(workedMs)}${stoodStillMs < 60_000 ? "" : `, stood still for ${duration(stoodStillMs)}`}`;

/** The wait, and when its end is expected. An end that has passed is left out, because the next try comes soon. */
export const waitText = ({ text, until }: NonNullable<Request["wait"]>, now = new Date()): string => {
  if (until === null) return text;
  const end = new Date(until);
  if (!(end > now)) return text;
  const time = end.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const day = end.toDateString() === now.toDateString() ? "" : `on ${end.toLocaleDateString("en-GB", { day: "numeric", month: "long" })} `;
  return `${text} This is expected ${day}at ${time}.`;
};

export const signInText = (signIn: Dashboard["signIn"]): string | null => (signIn === null || !signIn.isSoon ? null
  : `The sign-in of the agent ends on ${new Date(signIn.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Sign in again in the account where Maket runs.`);

/** How long ago a report came. */
export const agoText = (ms: number): string => {
  if (ms < 5000) return "just now";
  return ms < 60_000 ? `${Math.floor(ms / 1000)} seconds ago` : `${count(Math.floor(ms / 60_000), "minute")} ago`;
};

/** What stands at an agent that has reported nothing for 5 minutes, or null. */
export const silentText = (ms: number, limitMinutes: number): string | null => (ms < 5 * 60_000 ? null
  : `No report for ${count(Math.floor(ms / 60_000), "minute")}. Maket stops an agent after ${count(limitMinutes, "minute")}.`);

/** What each agent does now, with its last report only. */
const agentLines = ({ rows, limitMinutes }: Dashboard["agents"], now: number): string[] => (rows.length === 0 ? [] : [
  `${withCount(rows.some((r) => r.isAgent) ? "What the agents do now" : "What Maket does now", rows.length)}:`,
  ...rows.flatMap(({ title, detail, isAgent, since, reports, reasons }) => {
    const worked = duration(now - Date.parse(since));
    const last = reports.at(-1);
    const quietMs = now - Date.parse(last?.at ?? since);
    const silent = isAgent ? silentText(quietMs, limitMinutes) : null;
    return [
      `- ${title}: ${detail === null ? "Working" : `${detail}, working`} for ${worked}`,
      ...(last === undefined ? [] : [`  ${last.text} (${agoText(quietMs)})`]),
      ...(silent !== null ? [`  ${silent}`] : isAgent && last === undefined ? ["  No report yet"] : []),
      ...(reasons.length === 0 ? [] : ["  Why the last attempt failed:", ...reasons.map((r) => indent(r, "    "))]),
    ];
  }),
]);

const STATES: Record<Request["steps"][number]["state"], string> = {
  "done": "done", "current": "now", "next": "", "not needed": "not needed", "stopped": "stopped", "failed": "a task failed",
};

const requestLines = ({ request, agents, commands }: Dashboard, address: Address, now: number): string[] => {
  if (request === null) return ["Request", "  No request yet. Write your request in a file. Then run:", indent(commands.request)];
  const isOver = request.steps.at(-1)?.state === "done" || request.steps.some((s) => s.state === "stopped");
  const { tasks } = request;
  return [
    `Request: ${request.title}`,
    `  ${request.steps.map((s) => (STATES[s.state] === "" ? s.name : `${s.name} (${STATES[s.state]})`)).join(" > ")}`,
    `  ${request.now}`,
    ...(request.wait === null ? [] : [indent(waitText(request.wait))]),
    ...(tasks === null ? [] : [`  ${tasks.complete} of ${tasks.all} tasks complete`]),
    ...agentLines(agents, now).map((line) => indent(line)),
    // The tasks that have begun stand here while nothing runs, for example during a wait.
    ...(agents.rows.length > 0 ? [] : tasks?.current ?? []).flatMap((t) => [
      `  - ${t.title}, attempt ${t.attempt} of ${t.attempts}`,
      ...(t.reasons.length === 0 ? [] : ["    Why the last attempt failed:", ...t.reasons.map((r) => indent(r, "      "))]),
    ]),
    ...(request.time === null ? [] : [`  ${timeText(request.time)}`]),
    ...(request.cost === null ? [] : [`  ${costText(request.cost)}`]),
    indent(request.action),
    ...(request.problems.length === 0 ? [] : ["  Problems of the last attempt:", ...request.problems.map((p) => indent(p, "    "))]),
    ...(request.decided.length === 0 ? [] : ["  What you decided:", ...request.decided.flatMap((d) => [
      ...d.answers.map((a) => `  - Proposal ${d.proposal}: ${a.question} ${a.choice}`),
      ...(d.verdict === null ? [] : [`  - Proposal ${d.proposal}: ${d.verdict}${d.text === null ? "" : `: ${indent(d.text, "    ").trimStart()}`}`]),
    ])]),
    "  To read the conversation about the request, open:",
    `    ${address("#/conversation")}`,
    ...(request.source === null ? [] : ["  To see what became of your source document, open:", `    ${address("#/coverage")}`]),
    ...(isOver ? ["  To send a new request, run:", indent(commands.request)] : []),
  ];
};

const boxLines = (b: Box): string[] => [
  `- ${b.title}: ${b.words}`,
  ...b.features.map((f) => `    ${f.title}: ${f.words}`),
  ...b.uses.map((u) => `    Uses: ${u.title} of ${u.from}`),
  ...b.provides.map((p, n) => {
    const mark = b.rows[n]?.mark ?? null;
    return `    Provides: ${p.title}${mark === null ? "" : ` (${mark})`}, to ${p.to.join(", ")}`;
  }),
];

/** One command for the recommended answers, one for each other choice, and one for "Request changes". */
const decideLines = ({ request, proposal, questions, approval, asked, note }: Decision, command: Command): string[] => {
  const decide = (...options: string[]): string => indent(command("decide", "--request", request, "--proposal", String(proposal), ...options), "    ");
  const chosen = questions.map((q) => ({ id: q.id, name: (q.choices.find((c) => c.isRecommended) ?? q.choices[0])?.name ?? "" }));
  const answers = (list: typeof chosen): string[] => list.flatMap((a) => ["--answer", `${a.id}=${a.name}`]);

  const what = [
    ...(approval === null ? [] : ["Approve"]),
    ...(questions.length === 0 ? [] : [`${approval === null ? "Answer" : "with"} ${quoted(chosen.map((a) => a.name))}`]),
  ].join(" ");
  const others = questions.flatMap((q) => q.choices.filter((c) => !chosen.some((a) => a.id === q.id && a.name === c.name)).map((c) => ({ id: q.id, name: c.name })));
  return [
    "To decide, run one of these commands:",
    `  ${what}. Maket then plans, builds and tests, and merges the result into the main branch.`,
    decide(...answers(chosen), ...(approval === null ? [] : ["--approve"])),
    ...others.flatMap((other) => [
      `  Answer “${other.name}”. The agent writes a new proposal. ${approval === null ? "Maket asks you again only if it changes the structure or has a new question." : "Nothing is built before you approve it."}`,
      decide(...answers(chosen.map((a) => (a.id === other.id ? other : a)))),
    ]),
    "  Request changes. The agent receives your text and writes a new proposal, and you decide again.",
    ...(note === null ? [] : [`  ${note}`]),
    decide("--request-changes", "Write here what should change."),
    ...(asked.some((q) => q.state === "open") ? ["  You can ask the next question when this one is answered."] : [
      "  Ask a question. An agent answers, and the proposal stays the same.",
      indent(command("ask", "--request", request, "--proposal", String(proposal), "Write here what you want to know."), "    "),
    ]),
  ];
};

/** What stands below a question of the owner that has no answer. The Build Dashboard shows the same sentences. */
export const ASKED = { open: "An agent writes the answer. You can already decide, or wait for it.", failed: "No agent could answer this. You can ask again." };

/** What stands above the entries of the source document in an approval. The Build Dashboard shows the same sentences. */
export const coverageText = ({ included, later, dropped, notRequired }: Coverage): { title: string; hint: string | null } => {
  const others = later.length + dropped.length + notRequired.length;
  const all = included.length + others;
  return {
    title: `Your source document: ${included.length} of ${all} ${all === 1 ? "entry" : "entries"} ${included.length === 1 ? "is" : "are"} in this proposal`,
    hint: others === 0 ? null : others === 1
      ? "Read the other one before you approve. If it is in the wrong group, request changes."
      : `Read the other ${others} before you approve. If one is in the wrong group, request changes.`,
  };
};

/** The entries that the proposal leaves out stand first, as on the Build Dashboard. */
const coverageLines = (coverage: Coverage | null): string[] => {
  if (coverage === null) return [];
  const { title, hint } = coverageText(coverage);
  const groups: [string, CoverageRow[]][] = [["Later", coverage.later], ["Dropped", coverage.dropped], ["Not a requirement", coverage.notRequired], ["In this proposal", coverage.included]];
  return ["", title, ...(hint === null ? [] : [hint]), ...groups.filter(([, rows]) => rows.length > 0).flatMap(([name, rows]) => [
    `  ${withCount(name, rows.length)}:`, ...rows.flatMap((r) => [`  - ${r.number}. ${r.text}`, `      ${r.why ?? r.where.map((w) => w.title).join("; ")}`]),
  ])];
};

/** What stands above the decisions of a proposal. The Build Dashboard shows the same sentence. */
export const DECISIONS = "The agent asks only about choices that are costly to undo, and makes the other decisions itself. Request changes if you disagree with one.";

/** A link to a page is only its text here. The address of another link would be lost. */
const lineOf = (line: Inline[]): string =>
  line.map(({ text, look, to }) => `${look === "code" ? `\`${text}\`` : text}${to === null || to.startsWith("#") ? "" : ` (${to})`}`).join("");

const named = (words: string[]): string => words.map((w) => `“${w}”`).join(" or ");

/** The text of a page for a terminal. */
const blockText = (b: TextBlock): string => {
  switch (b.kind) {
    case "paragraph":
    case "heading": return lineOf(b.text);
    case "list": return b.items.map((item, i) => `${b.isNumbered ? `${i + 1}.` : "-"} ${lineOf(item)}`).join("\n");
    case "code": return b.text;
    case "table": return [b.head, ...b.rows].map((row) => row.map(lineOf).join(" | ")).join("\n");
  }
};

const glossaryLines = ({ glossary }: Decision): string[] => (glossary === null ? [] : [
  "",
  "Glossary:",
  ...glossary.words.flatMap((w) => [`- ${w.word} (${w.mark.toLowerCase()}): ${w.means}`, ...(w.before === null ? [] : [`    Before: ${w.before}`])]),
  ...glossary.preferred.flatMap((w) => [
    `- Write “${w.write}”${w.insteadOf.length === 0 ? "" : `, and not ${named(w.insteadOf)}`} (${w.mark.toLowerCase()})`,
    ...(w.before === null || w.before.length === 0 ? [] : [`    Before: not ${named(w.before)}`]),
  ]),
]);

const pageLines = ({ pages, unclear }: Decision, address: Address): string[] => [
  ...(pages.length === 0 ? [] : [
    "",
    `What this proposal changes (${pages.length}):`,
    ...pages.flatMap((p) => [`- ${p.title} (${p.kind.toLowerCase()}, ${p.mark.toLowerCase()}): ${p.counts}`, ...(p.to === null ? [] : [`    ${address(p.to)}`]), ...p.notes.map((n) => indent(n, "    "))]),
  ]),
  ...unclear,
];

const askedLines = ({ asked }: Decision): string[] => (asked.length === 0 ? [] : [
  "",
  `${withCount("Your questions about this proposal", asked.length)}:`,
  ...asked.flatMap((q) => [`- ${indent(q.text).trimStart()}`, indent(q.state === "answered" ? (q.answer ?? []).map(blockText).join("\n\n") : ASKED[q.state], "    ")]),
]);

const decisionLines = (d: Dashboard, decision: Decision, command: Command, address: Address): string[] => {
  const { proposal, reason, kept, questions, approval } = decision;
  return [
    withCount("Action required", decision.count),
    ...(reason === null ? [] : [reason]),
    ...kept.map((k) => `Your answer is kept: ${k.question} ${k.choice}`),
    ...questions.flatMap((q) => [
      "",
      `Question about proposal ${proposal}: ${q.text}`,
      ...(q.again === null ? [] : [indent(q.again)]),
      ...(q.selected === null ? [] : [`  Your earlier answer: ${q.selected}`]),
      ...q.choices.map((c) => `  - ${c.name}${c.isRecommended ? " (recommended)" : ""}${c.effect === null ? "" : `: ${c.effect}`}`),
    ]),
    ...(approval === null ? [] : [
      "",
      `Approval of proposal ${proposal}: Do you approve this proposal?`,
      indent(approval.counts),
      ...d.structure.boxes.flatMap(boxLines).map((line) => indent(line)),
      ...(approval.decisions.length === 0 ? [] : [
        "  Decisions in this proposal:",
        `    ${DECISIONS}`,
        ...approval.decisions.flatMap((c) => [`    - ${c.title} (${c.mark.toLowerCase()})`, indent([...(c.origin === null ? [] : [c.origin]), ...c.text.map(blockText)].join("\n\n"), "        ")]),
      ]),
      ...approval.breaks.map((b) => `  The contract ${b.contract} changes in a way that breaks its current users: ${b.users.join(", ")}`),
    ]),
    ...pageLines(decision, address),
    ...coverageLines(approval?.coverage ?? null),
    ...glossaryLines(decision),
    ...askedLines(decision),
    "",
    ...decideLines(decision, command),
  ];
};

/** The step of the last guide that failed, what Maket saw there, and why the attempts before failed. */
const guideFailedLines = ({ step, saw, earlier }: NonNullable<Dashboard["retries"][number]["guide"]>): string[] => [
  ...(step === null ? [] : [`Step ${step.number} of the last guide: ${step.text}`, ...(step.run === null ? [] : [indent(step.run)]), ...(step.expect === null ? [] : ["The guide says that you see:", indent(step.expect)])]),
  ...(saw === null ? [] : ["Maket saw:", indent(saw)]),
  ...earlier.flatMap(({ attempt, reason }) => [`Attempt ${attempt} failed:`, indent(reason)]),
];

// The reasons can hold commands on lines of their own, so nothing stands before them.
const retryLines = ({ retries, raise, commands }: Dashboard, command: Command): string[] => [
  withCount("Action required", retries.length + (raise === null ? 0 : 1)),
  ...(raise === null ? [] : [
    "",
    "The spending limit is reached",
    `The request has used about ${dollars(raise.usedUsd)} of ${dollars(raise.limitUsd)} dollars. The agents wait until you raise the limit.`,
    "To set a higher limit, or to go on without one, run one of these commands:",
    indent(command("limit", String(raise.proposedUsd))),
    indent(command("limit", "none")),
  ]),
  ...retries.flatMap((retry) => [
    "",
    retry.title,
    retry.text,
    ...retry.reasons.map((r) => indent(r)),
    ...(retry.guide === null ? [] : guideFailedLines(retry.guide)),
    "To try again, run:",
    indent(command("retry", "--item", retry.item)),
    retry.effect,
    ...(retry.other === null ? [] : [`${retry.other.label}:`, indent(command("retry", "--complete-without-guide")), retry.other.effect]),
    ...(retry.wayOut === null ? [] : [retry.wayOut, indent(commands.deleteRunData)]),
  ]),
];

const failedLines = ({ failed, commands }: Dashboard): string[] => [
  withCount("Failed tasks", failed.length),
  ...failed.flatMap((t) => [
    `- ${t.title}`,
    ...t.attempts.flatMap(({ attempt, reasons }) => [`    Attempt ${attempt} failed:`, ...reasons.map((r) => indent(r, "      "))]),
    ...(t.waiting.length === 0 ? [] : [`    These tasks wait for it: ${t.waiting.join(", ")}`]),
  ]),
  "Maket does not try a failed task again. In this version, the only way out is to delete the run data:",
  indent(commands.deleteRunData),
];

const aloneLines = ({ decidedAlone }: Dashboard): string[] => [
  withCount("What agents decided themselves", decidedAlone.length),
  ...decidedAlone.flatMap((d) => [`- ${d.title}`, ...(d.why.length === 0 ? [] : [indent(d.why.map(blockText).join("\n\n"), "    ")]), `    ${d.who}`]),
];

const temporaryLines = ({ temporary }: Dashboard): string[] => [
  withCount("Temporary solutions", temporary.length),
  "These work now, and must be replaced later. No action is required.",
  ...temporary.flatMap((t) => [
    `- ${t.title}`,
    ...(t.effect === null ? [] : [`    Effect: ${t.effect}`]),
    ...(t.parts.length === 0 ? [] : [`    Part: ${t.parts.join(", ")}`]),
    `    To replace it: ${t.todo}`,
  ]),
];

const guideLines = ({ title, state, file }: NonNullable<Dashboard["guide"]>, address: Address): string[] => [
  `Guide: ${title} (${state.toLowerCase()})`, `  To read it, open ${file} in your project, or this address:`, `    ${address("#/guide")}`,
];

/** What the Build Dashboard shows, in the same order, as text for a terminal. A section without content is left out. */
export const dashboardText = (d: Dashboard, command: Command, address: Address, now = new Date()): string => {
  const sections: string[][] = [
    [d.purpose === "" ? d.title : `${d.title}: ${d.purpose}`, ...(d.simulated === null ? [] : [d.simulated]), ...(d.notice === null ? [] : [d.notice]), ...[signInText(d.signIn)].filter((t) => t !== null)],
    d.guide === null ? [] : guideLines(d.guide, address),
    d.problems.length === 0 ? [] : ["The description has problems:", ...d.problems.map((p) => indent(p))],
    requestLines(d, address, now.getTime()),
    d.decision === null ? [] : decisionLines(d, d.decision, command, address),
    d.retries.length === 0 && d.raise === null ? [] : retryLines(d, command),
    d.failed.length === 0 ? [] : failedLines(d),
    d.decidedAlone.length === 0 ? [] : aloneLines(d),
    // An approval shows the structure itself.
    d.structure.boxes.length === 0 || (d.decision?.approval ?? null) !== null ? [] : [d.structure.title, ...d.structure.boxes.flatMap(boxLines)],
    d.notChecked.length === 0 ? [] : [`Imports not checked: ${d.notChecked.join(", ")}.`],
    d.temporary.length === 0 ? [] : temporaryLines(d),
  ];
  return sections.filter((lines) => lines.length > 0).map((lines) => lines.join("\n")).join("\n\n");
};

/** Everything that happened to a task, each line below its cause. */
export const traceText = (lines: TraceLine[]): string =>
  lines.map((l) => `${"  ".repeat(l.depth)}${l.text.split("\n").join(`\n${"  ".repeat(l.depth + 1)}`)}`).join("\n");
