import type { Effect, Event, EventData, Fact } from "@maket/contracts";

/** One piece of work with a beginning and an end. `spanId` and `parentSpanId` have 16 hex digits, and `traceId` has 32. */
export type Span = {
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  name: string;
  start: string;
  end: string;
  isError: boolean;
  attributes: Record<string, string | number>;
};

/** The project fills the first half, and the id of the request, which holds its time and a number, the second one. */
const traceIdOf = (project: string, change: string): string =>
  `${project.toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 16).padEnd(16, "0")}${change.replace(/\D/g, "").slice(-16).padStart(16, "0")}`;

/** An event begins at most one span, so its number is the id of the span. */
const spanIdOf = (seq: number): string => seq.toString(16).padStart(16, "0");

/** The span that begins with this event, in the form of the header `traceparent`. It is known before the span has ended. */
export const traceParent = (project: string, change: string, seq: number): string => `00-${traceIdOf(project, change)}-${spanIdOf(seq)}-01`;

/** The checks. The other effects are short, and say nothing about the time that a request takes. */
const CHECKS: Partial<Record<Effect["kind"], string>> = {
  "check-proposal": "check proposal", "check-plan": "check plan", "verify-task": "verify task", "merge-task": "merge task", "check-guide": "check guide", "close-change": "finish request",
};

const taskOf = (e: Effect): string | null => ("task" in e ? e.task : null);
const attemptOf = (e: Effect): number => ("attempt" in e ? e.attempt : Number(e.id.replace(/:r\d+$/, "").split(":").at(-1)));

const hasPassed = (f: Fact): boolean => {
  switch (f.kind) {
    case "effect-failed":
    case "merge-refused":
    case "close-refused": return false;
    case "guide-checked":
    case "proposal-checked":
    case "plan-checked": return f.problems.length === 0;
    case "task-verified": return f.report.ok;
    default: return true;
  }
};

/** How an effect ended. A reason is a text that can hold anything, so it is left out. */
const endOf = (f: Fact): Pick<Span, "isError" | "attributes"> => {
  if (f.kind !== "session-ended") return { isError: !hasPassed(f), attributes: { outcome: hasPassed(f) ? "finished" : "failed" } };
  const { outcome, cause, tokens, costUsd } = f;
  return {
    // Nobody is at fault when a session was interrupted.
    isError: outcome === "failed" || outcome === "stopped",
    attributes: { outcome, ...(cause === undefined ? {} : { cause }), tokens, ...(costUsd === undefined ? {} : { cost: costUsd }) },
  };
};

type Begun = Pick<Span, "spanId" | "start">;
type Request = Begun & { traceId: string; tasks: Map<string, Begun & { attempts: number }>; effects: Map<number, Begun & { effect: Effect }> };

const isFact = (d: EventData): d is Fact => "effect" in d && d.kind !== "session-started" && d.kind !== "harness-waits";

/**
 * The spans that have ended, in the order of their ends: a request, its tasks, and in them the sessions and the checks.
 * They hold names and numbers, and no text of a person or an agent. `project` is the id of the project.
 */
export const spans = (events: Event[], project: string): Span[] => {
  const refused = new Set(events.flatMap((e) => (e.data.kind === "command-refused" && e.cause !== null ? [e.cause] : [])));
  let request: Request | null = null;

  return events.flatMap(({ seq, at, cause, data: d }): Span[] => {
    const begun: Begun = { spanId: spanIdOf(seq), start: at };
    if (d.kind === "change-requested" && !refused.has(seq)) request = { ...begun, traceId: traceIdOf(project, d.change), tasks: new Map(), effects: new Map() };
    if (request === null) return [];
    const { traceId, tasks, effects, spanId: root } = request;

    if (d.kind === "effect-requested") {
      const { request: effect } = d;
      const known = effect.kind === "prepare-task" ? tasks.get(effect.task) : undefined;
      if (effect.kind === "prepare-task") tasks.set(effect.task, { ...(known ?? begun), attempts: attemptOf(effect) });
      if (effect.kind === "run-session" || CHECKS[effect.kind] !== undefined) effects.set(seq, { ...begun, effect });
      return [];
    }
    if (isFact(d)) {
      const from = cause === null ? undefined : effects.get(cause);
      if (from === undefined) return [];
      effects.delete(cause!);
      const { effect, ...begin } = from;
      const [task, end] = [taskOf(effect), endOf(d)];
      return [{
        traceId, ...begin, parentSpanId: (task === null ? undefined : tasks.get(task)?.spanId) ?? root,
        name: effect.kind === "run-session" ? `session ${effect.role}` : CHECKS[effect.kind]!, end: at, isError: end.isError,
        attributes: { ...(effect.kind === "run-session" ? { role: effect.role } : {}), ...(task === null ? {} : { task }), attempt: attemptOf(effect), ...end.attributes },
      }];
    }
    if (d.kind === "task-changed" && (d.status === "merged" || d.status === "set-aside")) {
      const task = tasks.get(d.task);
      if (task === undefined) return [];
      tasks.delete(d.task);
      const { attempts, ...begin } = task;
      const isError = d.status === "set-aside";
      return [{ traceId, ...begin, parentSpanId: root, name: "task", end: at, isError, attributes: { task: d.task, attempt: attempts, outcome: isError ? "failed" : "merged" } }];
    }
    if (d.kind === "phase-changed" && (d.phase === "closed" || d.phase === "stopped")) {
      const { start } = request;
      request = null;
      const isError = d.phase === "stopped";
      return [{ traceId, spanId: root, parentSpanId: null, name: "request", start, end: at, isError, attributes: { outcome: isError ? "stopped" : "complete" } }];
    }
    return [];
  });
};
