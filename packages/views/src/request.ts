import { MAX_ATTEMPTS } from "@maket/contracts";
import type { Dashboard, Event, Item, OwnerDecision, Readiness, Snapshot, StandIn, Stopped } from "@maket/contracts";
import { inWork } from "./status.ts";
import { timeOf } from "./time.ts";

type Request = NonNullable<Dashboard["request"]>;
type Step = Request["steps"][number];

const STEPS: Step["name"][] = ["Proposal", "Your decision", "Plan", "Build", "Complete"];
const [PROPOSAL, DECISION, PLAN, BUILD, COMPLETE] = [0, 1, 2, 3, 4];

/** What the latest proposal asks the owner. */
export const asked = (s: Snapshot): Item[] => s.items.filter((i) => s.proposal?.items.includes(i.id));

/** Whether a proposal waits for the owner's decision. */
export const isWaiting = (s: Snapshot): boolean => asked(s).some((i) => i.answer === null);
/** An approval that milestone 1 stored alone still belongs to the decision, so it waits as long as the proposal does. */
export const isApprovalOpen = (s: Snapshot): boolean => isWaiting(s) && asked(s).some((i) => i.kind === "approval");

/** The proposal whose version is shown, and what happens with it now, or null when there is none. */
export const versionOf = (s: Snapshot): { name: string; isOpen: boolean } | null => {
  if (s.proposal === null) return null;
  const { number, step } = s.proposal;
  const name = (what: string): string => `proposal ${number}, which ${what}`;
  if (isWaiting(s)) return { name: name("waits for your decision"), isOpen: false };
  if (number < s.round) return { name: name("will be replaced"), isOpen: true };
  return step === "ready" ? { name: name("Maket saves now"), isOpen: false } : { name: name("is not ready yet"), isOpen: true };
};

/** The question whether Maket tries again to finish the request. */
export const refusedEnd = (s: Snapshot): Item | null => s.items.find((i) => i.id.startsWith("close:") && i.answer === null) ?? null;

/** What waits until the owner says "try again", in the order in which it was queued. */
export const openRetries = (s: Snapshot): Item[] => s.items.filter((i) => (i.kind === "retry" || i.id.startsWith("close:")) && i.answer === null);

export const titleOf = (s: StandIn): string => s.title ?? `Used instead of ${s.insteadOf}`;

export const firstLine = (text: string): string => text.trim().split(/\r?\n/)[0]!.trimEnd();

/** What the owner did, so that the agent writes another proposal. Only an answer that was not recommended is a reason. */
export const causeOf = (d: OwnerDecision): string => {
  if (d.verdict === "changes-requested") return d.text === null ? "you requested changes." : `you requested changes: “${d.text}”`;
  return `you answered ${d.answers.filter((a) => !a.isRecommended).map((a) => `“${a.choice}”`).join(" and ")}`;
};

const STOPPED: Record<Stopped["step"], string> = {
  proposal: `Stopped. The agent could not write a valid proposal in ${MAX_ATTEMPTS} attempts.`,
  description: `Stopped. Maket could not save the description in ${MAX_ATTEMPTS} attempts.`,
  plan: `Stopped. The agent could not write a valid plan in ${MAX_ATTEMPTS} attempts.`,
};

type Moment = { step: number; now: string; action: string };
const NO_ACTION = "No action is required.";
const ACTION = "Action is required.";
const SEE_FAILED = 'See "Failed tasks".';

const buildMoment = (s: Snapshot): Omit<Moment, "step"> => {
  const open = openRetries(s);
  const isStuck = ({ id, status }: Snapshot["tasks"][number]): boolean => status === "reviewing" && open.some((i) => i.id.startsWith(`review:${id}:`));
  const working = inWork(s);
  const action = open.length > 0 ? ACTION : NO_ACTION;
  if (working.every(isStuck)) {
    if (s.tasks.some((t) => t.status === "blocked")) return { now: "Maket waits, because an agent is missing something.", action };
    if (working.length > 0) return { now: "Maket waits, because a review could not be completed.", action };
    if (s.tasks.some((t) => t.status === "set-aside")) return { now: "The build stands still, because a task failed.", action: SEE_FAILED };
  }
  if (s.tasks.some((t) => t.status === "set-aside")) return { now: "A task failed. Agents continue with the tasks that do not need it.", action: open.length > 0 ? ACTION : SEE_FAILED };
  return { now: "Agents build the tasks. Maket runs the tests, and merges a task when all tests pass.", action };
};

/** All tasks are merged. The guide comes before the last tests. A log of an earlier version has none. */
const closingMoment = (s: Snapshot): Omit<Moment, "step"> => {
  const { guide } = s;
  if (openRetries(s).some((i) => i.id === "guide")) return { now: "Maket waits, because the guide does not work.", action: `${ACTION} All tasks are built and tested.` };
  if (guide === null || guide.isDone) return { now: "Maket runs the tests across all parts, and updates the main branch.", action: NO_ACTION };
  // Each attempt that has ended without a guide that works has a reason.
  return { now: guide.attempt !== null && guide.attempt > guide.reasons.length ? "Maket runs the steps of the guide on a clean copy of the project." : "An agent writes the guide for operating the product.", action: NO_ACTION };
};

/** Where the copy of main is, or why there is none. Without a shared folder there is nothing to say. */
const copyText = (events: Event[]): string => {
  const closed = events.findLast((e) => e.data.kind === "change-closed")?.data;
  if (closed?.kind !== "change-closed" || closed.copy === undefined) return "";
  return "folder" in closed.copy ? ` A copy is in ${closed.copy.folder}.` : ` It was not copied to the shared folder. ${closed.copy.problem}`;
};

const momentInPhase = (s: Snapshot, events: Event[]): Moment => {
  const phase = s.change!.phase;
  switch (phase) {
    case "shaping":
    case "waiting-for-owner": {
      if (refusedEnd(s) !== null) return { step: COMPLETE, now: "Maket waits, because it could not finish the request.", action: ACTION };
      if (isWaiting(s)) return { step: DECISION, now: "Maket waits for your decision.", action: s.ownerQuestions.some((q) => q.state === "open" && q.proposal === s.proposal!.number)
        ? `${ACTION} An agent answers your question, and proposal ${s.proposal!.number} stays the same.` : `${ACTION} Nothing is built before you decide.` };
      // The run has no phase of its own for these moments.
      const step = s.proposal?.number === s.round ? s.proposal.step : null;
      if (step === "ready") return { step: PLAN, now: "Maket saves the proposal in the description.", action: NO_ACTION };
      const last = s.decisions.at(-1);
      const cause = last === undefined ? "" : ` Reason for the new proposal: ${causeOf(last)}${last.verdict === null ? "." : ""}`;
      const now = step === "reading" ? `Another agent checks if proposal ${s.round} is clear.`
        : step === "rewriting" ? `The agent rewrites what was not clear in proposal ${s.round}.` : `The agent writes proposal ${s.round}.`;
      return { step: PROPOSAL, now, action: `${NO_ACTION} Maket asks for your decision when the proposal is ready.${cause}` };
    }
    case "planning": return { step: PLAN, now: "The agent divides the proposal into tasks.", action: NO_ACTION };
    case "building": return { step: BUILD, ...buildMoment(s) };
    case "closing": return { step: COMPLETE, ...closingMoment(s) };
    case "closed": return {
      step: COMPLETE, action: NO_ACTION,
      now: `${s.tasks.length === 0
        ? "Complete. The proposal added no new behaviour, so nothing was built."
        : "Complete. All tasks are built and tested, and the result is in the main branch."}${copyText(events)}`,
    };
    case "stopped": {
      // A log of milestone 1 does not say where the request stopped. A plan that was written shows how far it came.
      const step = s.stopped === null ? (s.tokens.some((t) => t.role === "plan") ? PLAN : PROPOSAL) : s.stopped.step === "proposal" ? PROPOSAL : PLAN;
      return { step, now: s.stopped === null ? `Stopped after ${MAX_ATTEMPTS} failed attempts.` : STOPPED[s.stopped.step], action: "To try again, send a new request." };
    }
  }
};

/** How a request ended, without the word "Complete" or "Stopped" before it. */
export const endText = (s: Snapshot, events: Event[]): string => momentInPhase(s, events).now.replace(/^(Complete|Stopped)\. /, "");

/** Whether the spending limit is reached, and the owner has not set another one yet. */
export const isLimitReached = (s: Snapshot): boolean => s.items.some((i) => i.kind === "spending" && i.answer === null);

const WAITS: Partial<Record<NonNullable<Snapshot["wait"]>["cause"], string>> = {
  limit: "Maket waits, because the usage limit of your plan is reached. It continues by itself.",
  network: "Maket waits, because the service of the agent can't be reached. It continues by itself.",
  battery: "Maket waits, because the battery is low. It continues when the Mac has power.",
};

const waitOf = ({ wait }: Snapshot): Request["wait"] =>
  (wait === null ? null : { text: WAITS[wait.cause] ?? `Maket waits, because the agent can't be started. Reason: ${wait.reason}`, until: wait.until });

const momentOf = (s: Snapshot, events: Event[]): Moment => {
  const moment = momentInPhase(s, events);
  if (isLimitReached(s)) return { ...moment, now: "Maket waits, because the spending limit of the request is reached.", action: ACTION };
  // The other causes end without the owner.
  if (s.wait !== null) return { ...moment, now: s.isWorking ? moment.now : "No agent works now.", action: WAITS[s.wait.cause] === undefined ? ACTION : moment.action };
  return openRetries(s).some((i) => i.id === "harness") ? { ...moment, now: "Maket waits, because the agent can't be started.", action: ACTION } : moment;
};

const stepsOf = (s: Snapshot, current: number): Step[] => {
  const { phase } = s.change!;
  // A step that the request never needed is not "done".
  const isLeftOut = (i: number): boolean =>
    (i === DECISION && current > DECISION && s.decisions.length === 0) || ((i === PLAN || i === BUILD) && current === COMPLETE && s.tasks.length === 0);
  const hasFailed = phase === "building" && s.tasks.some((t) => t.status === "set-aside");
  const stateOf = (i: number): Step["state"] => {
    if (isLeftOut(i)) return "not needed";
    if (i !== current) return i < current ? "done" : "next";
    return phase === "stopped" ? "stopped" : phase === "closed" ? "done" : hasFailed ? "failed" : "current";
  };
  return STEPS.map((name, i) => ({ name, state: stateOf(i) }));
};

const VERDICTS = { "approved": "Approved", "changes-requested": "Changes requested" };

const minutes = (ms: number): number => Math.floor(ms / 60_000) * 60_000;

const timeView = (events: Event[], now: string): Request["time"] => {
  const time = timeOf(events, now);
  return time === null ? null : { workedMs: minutes(time.workedMs), stoodStillMs: minutes(time.stoodStillMs) };
};

/** `readiness` is what the agent last said about itself, or null when it has not been asked yet. */
export type Around = { now: string; events: Event[]; readiness: Readiness | null };

/** The request: its step, who acts now, the progress of the build and what was decided. */
export const requestView = (s: Snapshot, { now: at, events, readiness }: Around): Dashboard["request"] => {
  if (s.change === null) return null;
  const { step, now, action } = momentOf(s, events);
  return {
    id: s.change.id, title: firstLine(s.change.text), text: s.change.text, source: s.source?.name ?? null,
    steps: stepsOf(s, step), now, action,
    tasks: s.tasks.length === 0 ? null : {
      complete: s.tasks.filter((t) => t.status === "merged").length,
      all: s.tasks.length,
      current: inWork(s).map((t) => ({ title: t.title, attempt: t.attempts, attempts: MAX_ATTEMPTS, reasons: t.notes })),
    },
    decided: s.decisions.map((d) => ({
      proposal: d.proposal, answers: d.answers.map((a) => ({ question: a.text, choice: a.choice })), verdict: d.verdict === null ? null : VERDICTS[d.verdict], text: d.text,
    })),
    cost: s.cost.usd === 0 ? null : { ...s.cost, isPlan: readiness?.ready === true && readiness.isPlan === true },
    wait: waitOf(s),
    time: timeView(events, at),
    problems: s.stopped?.problems ?? [],
  };
};
