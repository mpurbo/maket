import type { Event, EventData } from "@maket/contracts";

type Span = [from: number, until: number];

/** What is carried out, what only the owner can solve, and the phase, at one moment of a request. */
type Moment = { pending: Map<string, "wait" | "work">; open: Set<string>; isWaiting: boolean };

const isOver = (d: EventData): boolean => d.kind === "phase-changed" && (d.phase === "closed" || d.phase === "stopped");

/** The events of the last request, without the commands that Maket refused. A request that was refused never began. */
const lastRequest = (events: Event[]): Event[] => {
  const refused = new Set(events.flatMap((e) => (e.data.kind === "command-refused" && e.cause !== null ? [e.cause] : [])));
  const accepted = events.filter((e) => !refused.has(e.seq));
  const from = accepted.findLastIndex((e) => e.data.kind === "change-requested");
  return from < 0 ? [] : accepted.slice(from);
};

const without = <T>(set: Set<T>, value: T): Set<T> => new Set([...set].filter((v) => v !== value));

const after = (m: Moment, d: EventData): Moment => {
  switch (d.kind) {
    case "phase-changed": return { ...m, isWaiting: d.phase === "waiting-for-owner" };
    case "effect-requested":
      if (d.request.kind === "notify") return m;
      return { ...m, pending: new Map([...m.pending, [d.request.id, d.request.kind === "wait-for-harness" ? "wait" : "work"]]) };
    case "item-queued": return d.item.kind === "retry" || d.item.kind === "spending" ? { ...m, open: new Set([...m.open, d.item.id]) } : m;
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

/** The spans in which nothing went on: a wait, sleep, or a Maket that did not run. */
const stillSpans = (events: Event[], end: number): Span[] => {
  let moment: Moment = { pending: new Map(), open: new Set(), isWaiting: false };
  return events.flatMap(({ at, data }, i): Span[] => {
    moment = after(moment, data);
    const [here, next] = [Date.parse(at), i + 1 < events.length ? Date.parse(events[i + 1]!.at) : end];
    return [
      ...(standsStill(moment) ? [[here, next] satisfies Span] : []),
      ...(data.kind === "slept" ? [[Date.parse(data.from), Date.parse(data.until)] satisfies Span] : []),
      ...(data.kind === "maket-started" && i > 0 ? [[Date.parse(events[i - 1]!.at), here] satisfies Span] : []),
    ];
  });
};

/** How long the spans are together, between two times. What overlaps counts once. */
const lengthOf = (spans: Span[], start: number, end: number): number =>
  [...spans].sort((a, b) => a[0] - b[0]).reduce(({ total, reached }, [from, until]) => {
    const [first, last] = [Math.max(from, reached), Math.min(until, end)];
    return last > first ? { total: total + last - first, reached: last } : { total, reached };
  }, { total: 0, reached: start }).total;

/** How long Maket worked on the last request, and how long the request stood still. The time ends when the request is over. */
export const timeOf = (events: Event[], now: string): { workedMs: number; stoodStillMs: number } | null => {
  const all = lastRequest(events);
  const first = all[0];
  if (first === undefined) return null;
  const last = all.findIndex((e) => isOver(e.data));
  const own = last < 0 ? all : all.slice(0, last + 1);
  const start = Date.parse(first.at);
  const end = Math.max(start, Date.parse(last < 0 ? now : all[last]!.at));
  const stoodStillMs = lengthOf(stillSpans(own, end), start, end);
  return { workedMs: end - start - stoodStillMs, stoodStillMs };
};
