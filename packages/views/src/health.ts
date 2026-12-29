import type { Event, Health, Role } from "@maket/contracts";
import { isRepeated } from "./trace.ts";

const roleOf = (events: Event[]): Map<string, Role> => new Map(events.flatMap(({ data }): [string, Role][] =>
  (data.kind === "effect-requested" && data.request.kind === "run-session" ? [[data.request.id, data.request.role]] : [])));

const tokensByRole = (events: Event[]): Record<Role, number> => {
  const roles = roleOf(events);
  const sum = (role: Role): number => events.reduce((n, { data }) => (data.kind === "session-ended" && roles.get(data.effect) === role ? n + data.tokens : n), 0);
  return { shape: sum("shape"), read: sum("read"), plan: sum("plan"), build: sum("build"), review: sum("review") };
};

/** For each merged task, how often it was prepared. Another change can use the same task id again. */
const attemptsOfMerged = (events: Event[]): number[] => {
  type Seen = { attempts: Map<string, number>; tasks: Map<string, string>; merged: number[] };
  const start: Seen = { attempts: new Map(), tasks: new Map(), merged: [] };
  return events.reduce<Seen>((seen, { data }) => {
    if (data.kind === "tasks-accepted") return { ...seen, attempts: new Map() };
    if (data.kind === "effect-requested" && data.request.kind === "prepare-task" && !isRepeated(data.request.id)) {
      const { task } = data.request;
      return { ...seen, attempts: new Map([...seen.attempts, [task, (seen.attempts.get(task) ?? 0) + 1]]) };
    }
    if (data.kind === "effect-requested" && data.request.kind === "merge-task") return { ...seen, tasks: new Map([...seen.tasks, [data.request.id, data.request.task]]) };
    if (data.kind === "task-merged") return { ...seen, merged: [...seen.merged, seen.attempts.get(seen.tasks.get(data.effect) ?? "") ?? 0] };
    return seen;
  }, start).merged;
};

/** The wait starts with the phase and ends when anything else than a notification starts. */
const waitingForOwner = (events: Event[]): number => {
  type Seen = { since: number | null; total: number };
  const end = ({ since, total }: Seen, at: string): number => (since === null ? total : total + Date.parse(at) - since);
  const seen = events.reduce<Seen>((s, { at, data }) => {
    if (data.kind === "phase-changed" && data.phase === "waiting-for-owner") return { since: s.since ?? Date.parse(at), total: s.total };
    const works = data.kind === "phase-changed" || (data.kind === "effect-requested" && data.request.kind !== "notify");
    return works ? { since: null, total: end(s, at) } : s;
  }, { since: null, total: 0 });
  const last = events.at(-1);
  return last === undefined ? 0 : end(seen, last.at);
};

/** Measures over the whole log. `tokensPerMergedTask` counts all sessions, also those for shaping and planning. */
export const health = (events: Event[]): Health => {
  const attempts = attemptsOfMerged(events);
  const byRole = tokensByRole(events);
  const total = Object.values(byRole).reduce((a, b) => a + b, 0);
  return {
    mergedTasks: attempts.length,
    firstTime: attempts.filter((n) => n === 1).length,
    tokensPerMergedTask: attempts.length === 0 ? null : Math.round(total / attempts.length),
    tokensByRole: byRole,
    waitingForOwnerMs: waitingForOwner(events),
  };
};
