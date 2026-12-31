import { ReviewResultSchema } from "@maket/contracts";
import type { Event, Health, Role } from "@maket/contracts";
import { SAYS } from "./origins.ts";
import { firstLine } from "./request.ts";
import { byRequest, timesOf } from "./time.ts";
import { isRepeated } from "./trace.ts";

/** So many findings of reviews are listed. */
const MAX_FINDINGS = 10;

const roleOf = (events: Event[]): Map<string, Role> => new Map(events.flatMap(({ data }): [string, Role][] =>
  (data.kind === "effect-requested" && data.request.kind === "run-session" ? [[data.request.id, data.request.role]] : [])));

const tokensByRole = (events: Event[]): Record<Role, number> => {
  const roles = roleOf(events);
  const sum = (role: Role): number => events.reduce((n, { data }) => (data.kind === "session-ended" && roles.get(data.effect) === role ? n + data.tokens : n), 0);
  return { shape: sum("shape"), read: sum("read"), plan: sum("plan"), build: sum("build"), review: sum("review"), answer: sum("answer"), guide: sum("guide") };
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

/** What the reviews said that gave a result. */
const reviewsOf = (events: Event[]): Health["reviews"] => {
  const roles = roleOf(events);
  const results = events.flatMap(({ data }) => {
    if (data.kind !== "session-ended" || data.outcome !== "finished" || roles.get(data.effect) !== "review") return [];
    const parsed = ReviewResultSchema.safeParse(data.result);
    return parsed.success ? [parsed.data] : [];
  });
  return {
    all: results.length,
    refused: results.filter((r) => !r.approved).length,
    findings: results.toReversed().flatMap((r) => r.findings).slice(0, MAX_FINDINGS).map((f) => `${f.where}: ${f.what}`),
  };
};

/** The extra answers that were not taken back, the newest first. The last one about something counts. */
const feedbackOf = (events: Event[]): Health["feedback"] => byRequest(events).flatMap((own) => {
  const [first] = own;
  const title = first?.data.kind === "change-requested" ? firstLine(first.data.text) : "";
  const sent = own.flatMap(({ data }) => (data.kind === "feedback-sent" ? [data] : []));
  return sent.filter((f, i) => f.isOn && !sent.slice(i + 1).some((later) => later.about === f.about)).map((f) => ({ says: SAYS[f.says], about: f.text, request: title }));
}).toReversed();

/** Measures over the whole log. The numbers for each merged task count everything, also the proposals, the questions, the plans, the reviews and the guides. */
export const health = (events: Event[], now: string): Health => {
  const attempts = attemptsOfMerged(events);
  const byRole = tokensByRole(events);
  const times = timesOf(events, now);
  const sum = (numbers: number[]): number => numbers.reduce((a, b) => a + b, 0);
  const perMergedTask = (total: number): number | null => (attempts.length === 0 ? null : Math.round(total / attempts.length));
  const workedMs = sum(times.map((t) => t.workedMs));
  return {
    requests: times.length,
    mergedTasks: attempts.length,
    firstTime: attempts.filter((n) => n === 1).length,
    tokensPerMergedTask: perMergedTask(sum(Object.values(byRole))),
    workedMsPerMergedTask: perMergedTask(workedMs),
    tokensByRole: byRole,
    workedMs,
    stoodStillMs: sum(times.map((t) => t.stoodStillMs)),
    waitingForOwnerMs: sum(times.map((t) => t.waitedForOwnerMs)),
    reviews: reviewsOf(events),
    feedback: feedbackOf(events),
  };
};
