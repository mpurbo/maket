import { MAX_ATTEMPTS } from "@maket/contracts";
import type { Effect, Event, Fact, NewItem, Problem, StandIn, TraceLine } from "@maket/contracts";
import { titleOf } from "./request.ts";

const list = (problems: Problem[]): string => problems.map((p) => `\n- ${p.where}: ${p.what}`).join("");
const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? "" : "s"}`;
const because = (reason: string | null): string => (reason === null ? "" : `: ${reason}`);

/** The id of a step that is carried out again ends with ":r" and a number. */
export const isRepeated = (id: string): boolean => /:r\d+$/.test(id);

const requestText = (e: Effect, attempt: number): string => {
  switch (e.kind) {
    case "prepare-task": return isRepeated(e.id) ? "Prepare a clean folder again, for the same attempt" : `Attempt ${attempt}: prepare a clean folder`;
    case "run-session":
      if (e.resume !== undefined) return "The agent continues where it stopped";
      return e.role === "review" ? `Review ${e.id.split(":")[3] ?? ""} starts` : "The agent builds the task";
    case "verify-task": return "Run the checks";
    case "merge-task": return "Merge into the branch of the request";
    case "wait-for-harness": return "Wait until the agent is available";
    default: return e.id;
  }
};

/** What a session that can't start yet will do. */
const heldText = (e: Extract<Effect, { kind: "run-session" }>): string => {
  const what = e.resume !== undefined ? "The agent continues" : e.role === "review" ? `Review ${e.id.split(":")[3] ?? ""} starts` : "The agent starts";
  return `${what} later, because no agent can start now`;
};

const factText = (f: Fact): string => {
  switch (f.kind) {
    case "task-prepared": return "The folder is ready";
    case "session-ended": return `The agent ${f.outcome === "failed" || f.outcome === "finished" ? f.outcome : `was ${f.outcome}`} after ${count(f.tokens, "token")}${because(f.reason)}`;
    case "task-verified": return f.report.ok
      ? `All checks passed${f.risks.length === 0 ? "" : `. A review is needed for: ${f.risks.join(", ")}`}`
      : `The checks found ${count(f.report.problems.length, "problem")}${list(f.report.problems)}`;
    case "task-merged": return `Merged as ${f.commit.slice(0, 7)}`;
    case "merge-refused": return `The merge was refused${list(f.problems)}`;
    case "harness-ready": return "The agent is available";
    case "effect-failed": return `This could not be carried out: ${f.reason}`;
    default: return f.kind;
  }
};

/** The words come from the kind of the item and not from its text, because an old log has old words. */
const itemText = (i: NewItem, standIns: StandIn[]): string => {
  if (i.kind === "set-aside") return `The task failed ${MAX_ATTEMPTS} times`;
  if (i.kind === "retry") return "Maket waits until you try again";
  if (i.kind === "spending") return "Maket waits for a new spending limit";
  if (i.kind !== "stand-in") return "Maket waits for your decision";
  const standIn = standIns.findLast((s) => i.id === `stand-in:${s.id}`);
  return standIn === undefined ? "Temporary solution" : `Temporary solution: ${titleOf(standIn)}`;
};

/** Everything that happened to one task. Each line is indented below its cause, and each attempt starts at the left. */
export const trace = (events: Event[], task: string): TraceLine[] => {
  type Seen = { lines: TraceLine[]; depths: Map<number, number>; attempts: number };
  const start: Seen = { lines: [], depths: new Map(), attempts: 0 };
  const standIns = events.flatMap(({ data }) => (data.kind === "task-verified" ? data.standIns : []));

  return events.reduce<Seen>((seen, { seq, at, cause, data }) => {
    const above = cause === null ? undefined : seen.depths.get(cause);
    const add = (text: string, depth: number, attempts = seen.attempts): Seen =>
      ({ lines: [...seen.lines, { seq, at, depth, text }], depths: new Map([...seen.depths, [seq, depth]]), attempts });
    const depth = above === undefined ? 0 : above + 1;

    if (data.kind === "tasks-accepted") return { ...seen, attempts: 0 };
    if (data.kind === "effect-requested") {
      const { request } = data;
      // The wait for the harness names no task, but its cause is the session of one.
      const isOurs = "task" in request ? request.task === task : request.kind === "wait-for-harness" && above !== undefined;
      if (!isOurs) return seen;
      return request.kind === "prepare-task" && !isRepeated(request.id)
        ? add(requestText(request, seen.attempts + 1), 0, seen.attempts + 1)
        : add(requestText(request, seen.attempts), depth);
    }
    if (data.kind === "session-held") return data.request.task === task ? add(heldText(data.request), depth) : seen;
    if (data.kind === "harness-waits") return above === undefined ? seen : add(`The agent is not available${data.until === null ? "" : ` until ${data.until}`}: ${data.reason}`, depth);
    if (data.kind === "session-started") return above === undefined || data.command === undefined ? seen : add(`To open the conversation: ${data.command}`, depth);
    // The cause of a fact is the request of its effect.
    if ("effect" in data) {
      if (above === undefined) return seen;
      const added = add(factText(data), depth);
      const packages = data.kind === "task-verified" ? data.packages ?? [] : [];
      return { ...added, lines: [...added.lines, ...packages.map((p) => ({ seq, at, depth: depth + 1, text: `New package: ${p.name} ${p.version}` }))] };
    }
    if (data.kind === "item-queued") return above === undefined ? seen : add(itemText(data.item, standIns), depth);
    return seen;
  }, start).lines;
};
