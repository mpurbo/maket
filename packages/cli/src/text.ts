import type { Dashboard, TraceLine } from "@maket/contracts";

type Request = NonNullable<Dashboard["request"]>;
type Decision = NonNullable<Dashboard["decision"]>;
type Box = Dashboard["structure"]["boxes"][number];

/** Writes a complete command for the project: its name, and what follows the path of the project. */
export type Command = (...words: string[]) => string;

const indent = (text: string, by = "  "): string => text.split("\n").map((line) => (line === "" ? "" : `${by}${line}`)).join("\n");
const quoted = (names: string[]): string => names.map((n) => `“${n}”`).join(" and ");
const withCount = (heading: string, n: number): string => `${heading} (${n})`;

export const dollars = (usd: number): string => usd.toFixed(2);

const costText = ({ usd, limitUsd }: NonNullable<Request["cost"]>): string => `Cost: about ${dollars(usd)}${limitUsd === null ? "" : ` of ${dollars(limitUsd)}`} dollars`;

const STATES: Record<Request["steps"][number]["state"], string> = {
  "done": "done", "current": "now", "next": "", "not needed": "not needed", "stopped": "stopped",
};

const requestLines = ({ request, commands }: Dashboard): string[] => {
  if (request === null) return ["Request", "  No request yet. Write your request in a file. Then run:", indent(commands.request)];
  const isOver = request.steps.at(-1)?.state === "done" || request.steps.some((s) => s.state === "stopped");
  const { tasks } = request;
  return [
    `Request: ${request.title}`,
    `  ${request.steps.map((s) => (STATES[s.state] === "" ? s.name : `${s.name} (${STATES[s.state]})`)).join(" > ")}`,
    `  ${request.now}`,
    ...(tasks === null ? [] : [`  ${tasks.complete} of ${tasks.all} tasks complete`]),
    ...(tasks?.current ?? []).flatMap((t) => [
      `  - ${t.title}, attempt ${t.attempt} of ${t.attempts}`,
      ...(t.reasons.length === 0 ? [] : ["    Why the last attempt failed:", ...t.reasons.map((r) => indent(r, "      "))]),
    ]),
    ...(request.cost === null ? [] : [`  ${costText(request.cost)}`]),
    indent(request.action),
    ...(request.problems.length === 0 ? [] : ["  Problems of the last attempt:", ...request.problems.map((p) => indent(p, "    "))]),
    ...(request.decided.length === 0 ? [] : ["  What you decided:", ...request.decided.flatMap((d) => [
      ...d.answers.map((a) => `  - Proposal ${d.proposal}: ${a.question} ${a.choice}`),
      ...(d.verdict === null ? [] : [`  - Proposal ${d.proposal}: ${d.verdict}${d.text === null ? "" : `: ${indent(d.text, "    ").trimStart()}`}`]),
    ])]),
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
const decideLines = ({ request, proposal, questions, approval }: Decision, command: Command): string[] => {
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
    decide("--request-changes", "Write here what should change."),
  ];
};

const decisionLines = (d: Dashboard, decision: Decision, command: Command): string[] => {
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
      `Approval of proposal ${proposal}: Do you approve this structure?`,
      indent(approval.counts),
      ...d.structure.boxes.flatMap(boxLines).map((line) => indent(line)),
      ...approval.decisions.map((c) => `  Changed decision: ${c.title}\n${indent(c.text, "    ")}`),
      ...approval.breaks.map((b) => `  The contract ${b.contract} changes in a way that breaks its current users: ${b.users.join(", ")}`),
    ]),
    "",
    ...decideLines(decision, command),
  ];
};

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
    "To try again, run:",
    indent(command("retry", "--item", retry.item)),
    retry.effect,
    ...(retry.wayOut === null ? [] : [retry.wayOut, indent(commands.deleteRunData)]),
  ]),
];

const failedLines = ({ failed, commands }: Dashboard): string[] => [
  withCount("Failed tasks", failed.length),
  ...failed.flatMap((t) => [
    `- ${t.title}`,
    ...t.reasons.map((r) => indent(r, "    ")),
    ...(t.waiting.length === 0 ? [] : [`    These tasks wait for it: ${t.waiting.join(", ")}`]),
  ]),
  "Maket does not try a failed task again. In this version, the only way out is to delete the run data:",
  indent(commands.deleteRunData),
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

/** What the Build Dashboard shows, in the same order, as text for a terminal. A section without content is left out. */
export const dashboardText = (d: Dashboard, command: Command): string => {
  const sections: string[][] = [
    [d.purpose === "" ? d.title : `${d.title}: ${d.purpose}`, ...(d.simulated === null ? [] : [d.simulated]), ...(d.notice === null ? [] : [d.notice])],
    requestLines(d),
    d.decision === null ? [] : decisionLines(d, d.decision, command),
    d.retries.length === 0 && d.raise === null ? [] : retryLines(d, command),
    d.failed.length === 0 ? [] : failedLines(d),
    // An approval shows the structure itself.
    d.structure.boxes.length === 0 || (d.decision?.approval ?? null) !== null ? [] : [d.structure.title, ...d.structure.boxes.flatMap(boxLines)],
    d.temporary.length === 0 ? [] : temporaryLines(d),
  ];
  return sections.filter((lines) => lines.length > 0).map((lines) => lines.join("\n")).join("\n\n");
};

/** Everything that happened to a task, each line below its cause. */
export const traceText = (lines: TraceLine[]): string =>
  lines.map((l) => `${"  ".repeat(l.depth)}${l.text.split("\n").join(`\n${"  ".repeat(l.depth + 1)}`)}`).join("\n");
