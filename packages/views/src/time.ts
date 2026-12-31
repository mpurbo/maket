import type { Event, EventData } from "@maket/contracts";

type Span = [from: number, until: number];

/** What is carried out, what only the owner can solve, and the phase, at one moment of a request. A failed task stays open, because its request can't go on without the owner. */
type Moment = { pending: Map<string, "wait" | "work">; open: Set<string>; isWaiting: boolean };

const isOver = (d: EventData): boolean => d.kind === "phase-changed" && (d.phase === "closed" || d.phase === "stopped");

/** The events of each request, without the commands that Maket refused. A request that was refused never began. */
export const byRequest = (events: Event[]): Event[][] => {
  const refused = new Set(events.flatMap((e) => (e.data.kind === "command-refused" && e.cause !== null ? [e.cause] : [])));
  const accepted = events.filter((e) => !refused.has(e.seq));
  const starts = accepted.flatMap((e, i) => (e.data.kind === "change-requested" ? [i] : []));
  return starts.map((from, i) => accepted.slice(from, starts[i + 1]));
};

const without = <T>(set: Set<T>, value: T): Set<T> => new Set([...set].filter((v) => v !== value));

const after = (m: Moment, d: EventData): Moment => {
  switch (d.kind) {
    case "phase-changed": return { ...m, isWaiting: d.phase === "waiting-for-owner" };
    case "effect-requested":
      if (d.request.kind === "notify") return m;
      return { ...m, pending: new Map([...m.pending, [d.request.id, d.request.kind === "wait-for-harness" ? "wait" : "work"]]) };
    case "item-queued": return ["retry", "spending", "set-aside"].includes(d.item.kind) ? { ...m, open: new Set([...m.open, d.item.id]) } : m;
    case "item-answered": return { ...m, open: without(m.open, d.item) };
    case "limit-set": return { ...m, open: without(m.open, "spending") };
    // These say something about an effect that goes on.
    case "session-started":
    case "harness-waits": return m;
    default: return "effect" in d ? { ...m, pending: new Map([...m.pending].filter(([id]) => id !== d.effect)) } : m;
  }
};

const standsStill = ({ pending, open, isWaiting }: Moment): boolean =>
  isWaiting || (![...pending.values()].includes("work") && (pending.size > 0 || open.size > 0));

/** Whether only the owner can help: a decision waits, or nothing is carried out and something waits for "Try again" or a higher limit, or a task has failed. */
const needsOwner = ({ pending, open, isWaiting }: Moment): boolean => isWaiting || (pending.size === 0 && open.size > 0);

/** `still`: nothing went on, because of a wait, sleep, or a Maket that did not run. `owner`: only the owner could help. */
const spansOf = (events: Event[], end: number): { still: Span[]; owner: Span[] } => {
  let moment: Moment = { pending: new Map(), open: new Set(), isWaiting: false };
  const all = events.map(({ at, data }, i): { still: Span[]; owner: Span[] } => {
    moment = after(moment, data);
    const [here, next] = [Date.parse(at), i + 1 < events.length ? Date.parse(events[i + 1]!.at) : end];
    return {
      still: [
        ...(standsStill(moment) ? [[here, next] satisfies Span] : []),
        ...(data.kind === "slept" ? [[Date.parse(data.from), Date.parse(data.until)] satisfies Span] : []),
        ...(data.kind === "maket-started" && i > 0 ? [[Date.parse(events[i - 1]!.at), here] satisfies Span] : []),
      ],
      owner: needsOwner(moment) ? [[here, next]] : [],
    };
  });
  return { still: all.flatMap((s) => s.still), owner: all.flatMap((s) => s.owner) };
};

/** How long the spans are together, between two times. What overlaps counts once. */
const lengthOf = (spans: Span[], start: number, end: number): number =>
  [...spans].sort((a, b) => a[0] - b[0]).reduce(({ total, reached }, [from, until]) => {
    const [first, last] = [Math.max(from, reached), Math.min(until, end)];
    return last > first ? { total: total + last - first, reached: last } : { total, reached };
  }, { total: 0, reached: start }).total;

export type Times = { workedMs: number; stoodStillMs: number; waitedForOwnerMs: number };

const timesOfOne = (all: Event[], now: string): Times => {
  const last = all.findIndex((e) => isOver(e.data));
  const own = last < 0 ? all : all.slice(0, last + 1);
  const start = Date.parse(all[0]!.at);
  const end = Math.max(start, Date.parse(last < 0 ? now : all[last]!.at));
  const { still, owner } = spansOf(own, end);
  const stoodStillMs = lengthOf(still, start, end);
  return { workedMs: end - start - stoodStillMs, stoodStillMs, waitedForOwnerMs: lengthOf(owner, start, end) };
};

/** One entry for each request that was accepted, the oldest first. The time of a request ends when the request is over. */
export const timesOf = (events: Event[], now: string): Times[] => byRequest(events).map((own) => timesOfOne(own, now));

/** How long Maket worked on the last request, and how long the request stood still. */
export const timeOf = (events: Event[], now: string): Pick<Times, "workedMs" | "stoodStillMs"> | null => {
  const last = byRequest(events).at(-1);
  if (last === undefined) return null;
  const { workedMs, stoodStillMs } = timesOfOne(last, now);
  return { workedMs, stoodStillMs };
};
