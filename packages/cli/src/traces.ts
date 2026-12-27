import { setTimeout as sleep } from "node:timers/promises";
import type { Event } from "@maket/contracts";
import type { Runner } from "@maket/runner";
import { spans } from "@maket/views";
import type { Span } from "@maket/views";

/** How long a receiver may take to answer, and how long stopping waits for the last answers. */
const ANSWER_MS = 10_000;
const STOP_MS = 2_000;

const attributesOf = (values: Record<string, string | number>): object[] => Object.entries(values).map(([key, value]) => ({
  key, value: typeof value === "string" ? { stringValue: value } : Number.isInteger(value) ? { intValue: String(value) } : { doubleValue: value },
}));
const nanoseconds = (at: string): string => `${Date.parse(at)}000000`;

/** The spans as the JSON of OTLP. The kind 1 is work inside a program, and the status 2 is an error. */
const otlp = (ended: Span[]): object => ({
  resourceSpans: [{
    resource: { attributes: attributesOf({ "service.name": "maket" }) },
    scopeSpans: [{
      scope: { name: "maket" },
      spans: ended.map((s) => ({
        traceId: s.traceId, spanId: s.spanId, ...(s.parentSpanId === null ? {} : { parentSpanId: s.parentSpanId }), name: s.name, kind: 1,
        startTimeUnixNano: nanoseconds(s.start), endTimeUnixNano: nanoseconds(s.end), attributes: attributesOf(s.attributes), status: { code: s.isError ? 2 : 0 },
      })),
    }],
  }],
});

/** `fetch` says only "fetch failed". The reason is in the cause. */
const reasonOf = (e: unknown): string => {
  const cause = e instanceof Error && e.cause instanceof Error ? e.cause : e;
  if (!(cause instanceof Error)) return String(cause);
  return "code" in cause && typeof cause.code === "string" ? cause.code : cause.message;
};

/** Only these events can end a span. */
const canEnd = ({ data }: Event): boolean => "effect" in data || data.kind === "task-changed" || data.kind === "phase-changed";

/**
 * Sends each span to `<url>/v1/traces` when it has ended. Call it before the runner starts. What ended before that was sent by the process before.
 * A failure is told once, and never disturbs the run.
 */
export const startTraces = (o: { url: string; project: string; runner: Pick<Runner, "events" | "subscribe">; print(text: string): void }): { stop(): Promise<void> } => {
  const sending = new Set<Promise<void>>();
  let sent: Set<string> | null = null;
  let hasFailed = false;

  const send = async (ended: Span[]): Promise<void> => {
    try {
      const response = await fetch(`${o.url.replace(/\/+$/, "")}/v1/traces`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(otlp(ended)), signal: AbortSignal.timeout(ANSWER_MS),
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error(`it answered ${response.status}`);
    } catch (e) {
      if (hasFailed) return;
      hasFailed = true;
      o.print(`The traces can't be sent to ${o.url}: ${reasonOf(e)}. The work goes on without them.`);
    }
  };

  const leave = o.runner.subscribe((e) => {
    const events = o.runner.events(0);
    sent ??= new Set(spans(events.filter((other) => other.seq < e.seq), o.project).map((s) => s.spanId));
    if (!canEnd(e)) return;
    const known = sent;
    const ended = spans(events, o.project).filter((s) => !known.has(s.spanId));
    if (ended.length === 0) return;
    for (const s of ended) known.add(s.spanId);
    const job: Promise<void> = send(ended).finally(() => sending.delete(job));
    sending.add(job);
  });

  return {
    stop: async () => {
      leave();
      await Promise.race([Promise.all(sending), sleep(STOP_MS, undefined, { ref: false })]);
    },
  };
};
