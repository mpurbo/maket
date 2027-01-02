import { commandLine, isNamed, proofOf, WITHOUT_GUIDE } from "@maket/contracts";
import type { Dashboard, Description, Item, LiveWork, Problem, Snapshot } from "@maket/contracts";
import { agentsView } from "./agents.ts";
import { decisionView } from "./decision.ts";
import { guideLine, stepsOf } from "./guide.ts";
import { decidedAlone, subject } from "./origins.ts";
import { contractRow, featureRows } from "./refs.ts";
import { isLimitReached, openRetries, requestView, titleOf, versionOf } from "./request.ts";
import type { Around } from "./request.ts";
import { proofsOf, topOf } from "./status.ts";
import { structure } from "./structure.ts";

export type DashboardInput = Around & {
  /** The description in main, or null when it has none that can be read. */
  main: Description | null;
  /** The description to show: that of the proposal, of the open request, or of main. */
  shown: Description;
  /** What the open request must build: ids of behaviours, and proofs in one part. */
  required: string[];
  snapshot: Snapshot;
  /** What runs now, and how long an agent may work. */
  live: LiveWork[];
  sessionMs: number;
  /** The pages of a proposal that are too long. */
  warnings: Problem[];
  /** Why the description can't be read, or an empty list. */
  problems: string[];
  isSimulated: boolean;
  /** A message about the start of Maket. It is shown until the first request. */
  notice: string | null;
  /** The full paths of the program and of the project, for the commands. */
  program: string;
  project: string;
};

const SIMULATED = "Simulated agent. A script returns prepared results. It does not react to your comments.";

/** From this time before the end of the sign-in, the owner is asked to sign in again. */
const SOON_MS = 7 * 24 * 60 * 60_000;

const signInOf = ({ readiness, now }: Around): Dashboard["signIn"] => {
  if (readiness?.ready !== true || readiness.signInEndsAt === undefined) return null;
  const endsAt = readiness.signInEndsAt;
  return { endsAt, isSoon: Date.parse(endsAt) - Date.parse(now) <= SOON_MS };
};

type Retry = Dashboard["retries"][number];

const RETRIES: Record<string, Pick<Retry, "title" | "effect">> = {
  close: { title: "The request could not be finished", effect: "Maket then runs the tests across all parts again. When they pass, it updates the main branch." },
  guide: { title: "The guide does not work", effect: "A new agent writes the guide, and gets the reasons of all attempts. It has 3 attempts again." },
  harness: { title: "The agent can't be started", effect: "Maket then starts the agent again. This does not count as an attempt of a task." },
  missing: { title: "The agent is missing something", effect: "The agent then continues where it stopped. This does not count as an attempt of the task." },
  review: { title: "A review could not be completed", effect: "A new agent then reviews the task. This does not count as an attempt of the task." },
};

const WHAT_TO_DO = "Install or allow it in the account where Maket runs, and then try again. README.md says how. Until then, the task waits.";

/** What the owner sees of a guide that does not work, and what happens without a checked one. */
const guideRetry = ({ guide }: Snapshot, shown: Description): Pick<Retry, "guide" | "other"> => {
  const { last = null, attempt = null, saw = null, reasons = [] } = guide ?? {};
  const step = last === null || saw === null ? undefined : stepsOf(last).find((s) => s.number === saw.step);
  const effect = last !== null ? `The guide says at its top that it was not checked${saw?.step == null ? "" : ", and which step failed"}.`
    : shown.guide === undefined ? "It has no guide." : "The guide that the project has already says at its top that it was not checked.";
  return {
    other: { answer: WITHOUT_GUIDE, label: "Complete without a checked guide", effect: `The product goes to the main branch. ${effect}` },
    guide: {
      step: step === undefined ? null : { number: step.number, text: step.text, run: step.run ?? null, expect: step.expect ?? null }, saw: saw?.saw ?? null,
      // What Maket saw stands above them. When the last attempt gave no guide, that is from an earlier one, and all reasons are listed.
      earlier: reasons.map((reason, i) => ({ attempt: i + 1, reason })).slice(0, attempt === reasons.length ? -1 : undefined),
    },
  };
};

/** The first line of an item says what happened, and each other line is a reason. */
const retryOf = (s: Snapshot, i: Item, shown: Description): Retry => {
  const [text = "", ...rest] = i.text.split("\n");
  const reasons = rest.map((line) => line.replace(/^- /, "")).filter((line) => line.trim() !== "");
  const about = i.id.split(":")[0]!;
  const retry = { item: i.id, ...RETRIES[about]!, text, reasons, wayOut: null, other: null, guide: null, subject: subject(s, `retry:${i.id}`, "not-needed", RETRIES[about]!.title) };
  if (about === "missing") return { ...retry, text: `${text} ${WHAT_TO_DO}` };
  if (about === "guide") return { ...retry, reasons: [], ...guideRetry(s, shown) };
  if (about !== "close") return retry;
  if (reasons.some((r) => r.startsWith("Guide: "))) return { ...retry, text: "The guide could not be saved.", effect: "Maket then saves the guide again, runs the tests across all parts, and updates the main branch." };
  return reasons.some((r) => r.startsWith("end to end: "))
    ? { ...retry, text: "The tests across all parts failed.", wayOut: "If they fail each time, the only way out in this version is to delete the run data." }
    : { ...retry, text: "The main branch could not be updated." };
};

/** Twice the limit. When the agents used even more than that, a limit that is not above the used amount would be refused. */
const proposedLimit = (usd: number, limitUsd: number): number => (usd < 2 * limitUsd ? 2 * limitUsd : Math.ceil(2 * usd));

const raiseOf = (s: Snapshot): Dashboard["raise"] => {
  const { usd, limitUsd } = s.cost;
  return limitUsd === null || !isLimitReached(s) ? null : { usedUsd: usd, limitUsd, proposedUsd: proposedLimit(usd, limitUsd) };
};

/** The tasks that failed too often, each with the tasks that can't start because of it. */
const failedOf = ({ tasks }: Snapshot): Dashboard["failed"] => {
  const waitingFor = (id: string, seen: string[]): string[] =>
    tasks.filter((t) => t.needs.includes(id)).reduce((all, t) => (all.includes(t.id) ? all : waitingFor(t.id, [...all, t.id])), seen);
  return tasks.filter((t) => t.status === "set-aside").map((t) => {
    const waiting = waitingFor(t.id, []);
    const attempts = [...t.earlierNotes, t.notes].map((reasons, i) => ({ attempt: i + 1, reasons }));
    return { id: t.id, title: t.title, attempts, waiting: tasks.filter((other) => waiting.includes(other.id)).map((other) => other.title) };
  });
};

export const temporaryOf = (d: Description, s: Snapshot): Dashboard["temporary"] => {
  const proofs = d.features.flatMap((f) => f.behaviours).flatMap(proofsOf);
  return s.standIns.map((i) => {
    const parts = new Set(proofs.flatMap(({ id, part }) => (part !== null && isNamed(i.behaviours, proofOf(id, part)) ? [topOf(d, part)] : [])));
    return { id: i.id, title: titleOf(i), effect: i.effect ?? null, parts: d.parts.filter((p) => parts.has(p.id)).map((p) => p.title), todo: i.todo };
  });
};

/** Everything that the Build Dashboard shows. The browser and the terminal only draw it. */
export const dashboard = (i: DashboardInput): Dashboard => {
  const { shown, snapshot } = i;
  const version = versionOf(snapshot);
  const command = (name: string, ...more: string[]): string => commandLine("node", i.program, name, i.project, ...more);
  return {
    title: shown.system.title,
    purpose: shown.system.purpose,
    simulated: i.isSimulated ? SIMULATED : null,
    notice: snapshot.change === null ? i.notice : null,
    signIn: signInOf(i),
    request: requestView(snapshot, i),
    agents: agentsView(snapshot, i.live, i.sessionMs),
    decision: decisionView(i),
    retries: openRetries(snapshot).map((item) => retryOf(snapshot, item, shown)),
    raise: raiseOf(snapshot),
    failed: failedOf(snapshot),
    decidedAlone: decidedAlone(snapshot),
    structure: structure(i),
    temporary: temporaryOf(shown, snapshot),
    version: version?.isOpen === true ? `The features and contracts are those of ${version.name}.` : null,
    features: featureRows(i, shown, shown.features.filter((f) => f.steps !== undefined || !shown.features.some((other) => other.parent === f.id))),
    contracts: shown.contracts.map((c) => contractRow(shown, c)),
    problems: i.problems,
    notChecked: shown.parts.filter((p) => snapshot.notChecked?.includes(p.id) === true).map((p) => p.title),
    guide: guideLine(shown),
    commands: { request: command("request", "request.md"), deleteRunData: command("delete-run-data") },
  };
};
