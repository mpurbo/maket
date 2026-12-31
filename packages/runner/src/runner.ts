import { isDeepStrictEqual } from "node:util";
import { setTimeout as sleep } from "node:timers/promises";
import { checkForm, parseDescription, readSource } from "@maket/description";
import type { Command, Description, Effect, Event, EventData, Fact, LiveWork, Problem, Progress, Readiness, Result, Role, RunNote, Snapshot } from "@maket/contracts";
import { apply, decide, initial, pending, sessionOf, snapshot } from "@maket/engine";
import type { State } from "@maket/engine";
import { createAwake } from "./awake.ts";
import { buildFolder } from "./build-folder.ts";
import { carryOut } from "./effects.ts";
import type { Limits, Ports, Shell } from "./effects.ts";
import { createLive } from "./live.ts";
import { newBehaviours, withProposal } from "./pages.ts";
import { inTurns } from "./turns.ts";

export type Options = { ports: Ports; repo: string; now: () => Date; limits?: Partial<Limits>;
  /** Without power, no agent starts when the battery is below this level. It is read before each session. */
  batteryPercent?: () => Promise<number>;
  /** Null when a plan covers the use, otherwise the spending limit for a request that has none. It is read before each session, and during a wait. */
  paidByUse?: () => Promise<{ limitUsd: number | null } | null>;
  /** Where a copy of main goes when a request is complete, or null. It is read each time. */
  sharedFolder?: () => Promise<string | null>;
  /** Whether a guide says at its top that it is only for trying the product. It does when this is left out. */
  hasWarning?: boolean;
  /** The span of the event with the number `seq`, when somebody collects traces. */
  traceParent?: (change: string, seq: number) => string;
};

/** `warnings` name the pages of a proposal that are too long. Without a proposal there are none. */
export type Views = { main: Result<Description>; shown: Result<Description>; required: string[]; warnings: Problem[] };

export interface Runner {
  /** Reads the log and continues where it ends. */
  start(): Promise<void>;
  /** Stops all sessions and checks. Nothing more is recorded, so the next start continues from the last stored event. */
  stop(): Promise<void>;
  /** Waits until nothing runs. The run is then complete, or it waits for the owner. */
  idle(): Promise<void>;
  send(c: Command): Promise<{ ok: true } | { ok: false; reason: string }>;
  /** Sends a new request. Its source document is divided into entries first, and a document that can't be read is refused. */
  request(r: { change: string; text: string; by: string; limitUsd: number | null; source?: { name: string; text: string } }): ReturnType<Runner["send"]>;
  snapshot(): Snapshot;
  /** What the agent last said about itself: at the start, every hour, and in each wait for it. Null before the first answer. */
  readiness(): Readiness | null;
  /** The events whose `seq` is greater than `after`. */
  events(after: number): Event[];
  /**
   * The description in main, the one to show, and the behaviours that the open change must build.
   * The one to show is that of the proposal until it is committed, then that of the change until it is complete or has stopped, and otherwise main.
   */
  views(): Promise<Views>;
  subscribe(f: (e: Event) => void): () => void;
  /** What runs now, with the last reports of each agent. This is in no event, and a restart begins it again. */
  live(): LiveWork[];
  /** Calls `f` when what `live` gives has changed. */
  onLive(f: () => void): () => void;
  /** How long an agent may work before Maket stops it. */
  sessionMs: number;
}

const defaults: Limits = { sessionMs: 45 * 60_000, commandMs: 10 * 60_000, readyDelaysMs: [5_000, 15_000, 60_000, 300_000], limitDelayMs: 15 * 60_000, afterResetMs: 60_000, clockMs: 60_000, tickMs: 1000, gapMs: 30_000, readinessMs: 60 * 60_000 };
const BATTERY_PERCENT = 20;

/** How long stopping waits for the sessions to end. */
const STOP_MS = 5_000;

const DECISIONS: readonly EventData["kind"][] = ["effect-requested", "command-refused", "phase-changed", "item-queued", "tasks-accepted", "task-changed", "structure-changed", "session-held"];
const isDecision = (e: Event): boolean => DECISIONS.includes(e.data.kind);

const replay = (events: Event[]): State => events.reduce((s, e) => apply(s, e.seq, e.data), initial);

/** What follows from an event, given the state that the event led to. */
const consequences = (s: State, data: EventData): EventData[] => {
  const { events, effects } = decide(s, data);
  return [...events, ...effects.map((request): EventData => ({ kind: "effect-requested", request }))];
};

/** The effects that these events request. */
const requestsIn = (events: Event[]): Effect[] => events.flatMap((e) => (e.data.kind === "effect-requested" ? [e.data.request] : []));

/**
 * A crash can store an event without everything that follows from it. This gives the missing events.
 * When the stored ones are not what this version of Maket decides, the log is left as it is.
 */
const missingAfter = (events: Event[]): { cause: number; data: EventData[] } | null => {
  const at = events.findLastIndex((e) => !isDecision(e));
  if (at < 0) return null;
  const incoming = events[at]!;
  const expected = consequences(replay(events.slice(0, at + 1)), incoming.data);
  const stored = events.slice(at + 1).map((e) => e.data);
  return stored.length < expected.length && isDeepStrictEqual(stored, expected.slice(0, stored.length))
    ? { cause: incoming.seq, data: expected.slice(stored.length) }
    : null;
};

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export const createRunner = (o: Options): Runner => {
  const { repo } = o;
  const ports: Ports = { ...o.ports, checks: inTurns(o.ports.checks) };
  let events: Event[] = [];
  let state: State = initial;
  /** Why the runner accepts nothing more. */
  let halted: string | null = "Maket has not started yet.";
  let broken: Error | null = null;
  let queue: Promise<unknown> = Promise.resolve();
  const active = new Set<Promise<void>>();
  const subscribers = new Set<(e: Event) => void>();
  const stopping = new AbortController();
  const liveSubscribers = new Set<() => void>();
  const live = createLive(() => {
    for (const f of liveSubscribers) {
      try {
        f();
      } catch {
        // A client that can't show the agents must not stop them.
      }
    }
  });

  /** The last event that opened or closed the change, or started a new one. */
  const lastTurn = (): EventData | undefined => events.findLast(({ data: d }) =>
    d.kind === "proposal-committed" || (d.kind === "phase-changed" && (d.phase === "shaping" || d.phase === "closed")))?.data;
  /** What was committed when the change was opened. Null when no change is open. */
  const committed = (): Extract<EventData, { kind: "proposal-committed" }> | null => {
    const last = lastTurn();
    return last?.kind === "proposal-committed" ? last : null;
  };

  const isOpen = (): boolean => state.change !== null && state.phase !== "closed" && state.phase !== "stopped";

  const limits = { ...defaults, ...o.limits };
  const awake = createAwake({
    now: () => o.now().getTime(), tickMs: limits.tickMs, gapMs: limits.gapMs,
    onSleep: (from, until) => note({ kind: "slept", from: new Date(from).toISOString(), until: new Date(until).toISOString() }),
  });

  let readiness: Readiness | null = null;
  const check = async (role: Role): Promise<Readiness> => {
    // A check that can't be made means that the harness is not ready.
    readiness = await ports.harness[role].check().catch((e: unknown): Readiness => ({ ready: false, reason: messageOf(e), until: null }));
    return readiness;
  };
  /** The agents that build do most of the work, so they are the ones that are asked. */
  const askNowAndThen = async (): Promise<void> => {
    while (!stopping.signal.aborted) {
      await check("build");
      await sleep(limits.readinessMs, undefined, { signal: stopping.signal, ref: false });
    }
  };

  const shell: Shell = {
    ports, repo, limits, now: o.now, awake, check, batteryPercent: o.batteryPercent ?? (async () => BATTERY_PERCENT), hasWarning: o.hasWarning ?? true, sharedFolder: o.sharedFolder ?? (async () => null), paidByUse: o.paidByUse ?? (async () => null), running: new Set(), signal: stopping.signal,
    report: (effect, text) => live.report(effect, text, o.now().toISOString()),
    state: () => state,
    traceParent: (effect) => {
      const seq = requestOf(effect);
      return o.traceParent === undefined || state.change === null || seq === null ? {} : { traceParent: o.traceParent(state.change.id, seq) };
    },
    tell: async (p) => void await record(p),
    setLimit: async (usd) => void await record({ kind: "limit-set", usd, by: "settings" }),
    isOpen: () => committed() !== null,
    required: () => committed()?.behaviours ?? [],
    described: () => committed()?.commit ?? null,
  };

  /** Runs one job after the other. */
  const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
    const done = queue.then(job);
    queue = done.catch(() => {});
    return done;
  };

  let mayRest: (() => void) | null = null;
  /** Keeps the computer awake while something is carried out. When nothing is, the request waits for the owner or is over. */
  const updateAwake = (): void => {
    const isWorking = halted === null && pending(state).some((e) => e.kind !== "notify");
    if (isWorking && mayRest === null) mayRest = ports.computer.keepAwake();
    if (!isWorking) {
      mayRest?.();
      mayRest = null;
    }
  };

  const halt = (e: Error): void => {
    broken = e;
    halted = e.message;
    updateAwake();
  };

  /** Stores the events, and only then lets them count. */
  const store = async (added: Event[]): Promise<void> => {
    try {
      await ports.store.append(added);
    } catch (e) {
      halt(new Error(`The log can't be written, so the run has stopped: ${messageOf(e)}`));
      throw broken;
    }
    events = [...events, ...added];
    state = added.reduce((s, e) => apply(s, e.seq, e.data), state);
    updateAwake();
    for (const e of added) {
      for (const f of subscribers) {
        try {
          f(e);
        } catch {
          // A client that can't show an event must not stop the run.
        }
      }
    }
    if (added.some((e) => e.data.kind === "tasks-accepted" || e.data.kind === "task-changed")) {
      // The file is only for debugging.
      await buildFolder(repo).tasks(state.tasks).catch(() => {});
    }
  };

  const numbered = (data: EventData[], cause: number | null): Event[] => {
    const at = o.now().toISOString();
    return data.map((d, i) => ({ seq: events.length + 1 + i, at, cause, data: d }));
  };

  /** The number of the event that requested this effect. */
  const requestOf = (effect: string): number | null => events.findLast((e) => e.data.kind === "effect-requested" && e.data.request.id === effect)?.seq ?? null;
  const causeOf = (data: EventData): number | null => ("effect" in data ? requestOf(data.effect) : null);

  /** Handles one incoming event: apply, decide, store, start the effects. */
  const handle = async (data: EventData): Promise<Event[]> => {
    const incoming = numbered([data], causeOf(data))[0]!;
    const next = consequences(apply(state, incoming.seq, data), data);
    const added = [incoming, ...next.map((d, i): Event => ({ seq: incoming.seq + 1 + i, at: incoming.at, cause: incoming.seq, data: d }))];
    await store(added);
    for (const effect of requestsIn(added)) launch(effect);
    return added;
  };

  /** Follows a job until it and everything that it leads to have started. `idle` waits for these. */
  const track = (job: Promise<unknown>): void => {
    const followed: Promise<void> = job.then(() => {}, (e: unknown) => {
      if (broken === null) halt(e instanceof Error ? e : new Error(String(e)));
    }).finally(() => active.delete(followed));
    active.add(followed);
  };

  const record = (fact: Fact | Progress | RunNote | Command): Promise<unknown> => inTurn(async () => (halted === null ? handle(fact) : null));

  /** Without an open request, nobody asks how long something took. */
  const note = (n: RunNote): void => {
    if (halted === null && isOpen()) track(record(n));
  };

  const launch = (effect: Effect): void => {
    live.begin(effect, o.now().toISOString());
    track(carryOut(shell, effect).finally(() => live.end(effect.id)).then(record));
  };

  const start = async (): Promise<void> => {
    const stored = await ports.store.read();
    const gap = stored.findIndex((e, i) => e.seq !== i + 1);
    if (gap >= 0) throw new Error(`The log is damaged: event ${gap + 1} is missing.`);
    events = stored;
    state = replay(events);
    const missing = missingAfter(events);
    if (missing !== null) await store(numbered(missing.data, missing.cause));
    // An agent of a killed engine can still run. Two agents must never write in the same folder.
    await Promise.all(pending(state).map(async (e) => {
      const session = e.kind === "run-session" ? sessionOf(state, e) : null;
      if (e.kind === "run-session" && session !== null) await ports.harness[e.role].stop(session).catch(() => {});
    }));
    halted = null;
    updateAwake();
    note({ kind: "maket-started" });
    // Stopping ends the wait between two questions.
    void askNowAndThen().catch(() => {});
    // The process of a session is gone. Every other effect can be carried out again.
    for (const effect of pending(state)) {
      if (effect.kind !== "run-session") launch(effect);
      else track(record({ effect: effect.id, kind: "session-ended", outcome: "interrupted", result: null, reason: "The engine was restarted.", tokens: 0, cause: "restart" }));
    }
  };

  const stop = async (): Promise<void> => {
    halted = "Maket is stopping.";
    stopping.abort();
    awake.stop();
    updateAwake();
    await queue;
    await ports.checks.stopAll().catch(() => {});
    // A session that has not said yet that it started is stopped when it does.
    await Promise.allSettled([...shell.running].map(async ({ session, harness }) => (session === null ? undefined : harness.stop(session))));
    const ended = async (): Promise<void> => {
      while (shell.running.size > 0) await sleep(10);
    };
    await Promise.race([ended(), sleep(STOP_MS, undefined, { ref: false })]);
  };

  const send: Runner["send"] = async (c) => {
    try {
      return await inTurn(async () => {
        if (halted !== null) return { ok: false, reason: halted };
        const refused = (await handle(c)).map((e) => e.data).find((d) => d.kind === "command-refused");
        return refused === undefined ? { ok: true } : { ok: false, reason: refused.reason };
      });
    } catch (e) {
      return { ok: false, reason: messageOf(e) };
    }
  };

  return {
    start, stop, send,
    live: live.all,
    sessionMs: limits.sessionMs,
    onLive: (f) => {
      const entry = (): void => f();
      liveSubscribers.add(entry);
      return () => void liveSubscribers.delete(entry);
    },
    request: async ({ source, ...r }) => {
      if (source === undefined) return send({ kind: "change-requested", ...r });
      const read = readSource(source.name, source.text);
      return read.ok ? send({ kind: "change-requested", ...r, source: read.value }) : { ok: false, reason: read.problems.map((p) => p.what).join("\n") };
    },
    idle: async () => {
      while (active.size > 0) await Promise.all(active);
      if (broken !== null) throw broken;
    },
    snapshot: () => snapshot(state),
    readiness: () => readiness,
    events: (after) => events.slice(Math.max(0, after)),
    views: async () => {
      // The state of this moment, also when it changes while the files are read.
      const { proposal, phase } = state;
      const [isOpen, required] = [shell.isOpen() && phase !== "stopped", shell.required()];
      const files = await ports.workspace.description("main");
      const main = parseDescription(files);
      if (proposal !== null && phase !== "stopped") {
        const next = withProposal(files, proposal.result);
        const shown = parseDescription(next);
        return shown.ok
          ? { main, shown, required: newBehaviours(main.ok ? main.value : null, shown.value), warnings: checkForm(next, shown.value).warnings }
          : { main, shown, required: [], warnings: [] };
      }
      return isOpen ? { main, shown: parseDescription(await ports.workspace.description("change")), required, warnings: [] } : { main, shown: main, required: [], warnings: [] };
    },
    subscribe: (f) => {
      // Each call gets its own entry, also when the same function subscribes twice.
      const entry = (e: Event): void => f(e);
      subscribers.add(entry);
      return () => void subscribers.delete(entry);
    },
  };
};
