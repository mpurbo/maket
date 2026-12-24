import type { Effect, Event, Fact, Problem, TraceLine } from "@maket/contracts";

const list = (problems: Problem[]): string => problems.map((p) => `\n- ${p.where}: ${p.what}`).join("");
const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? "" : "s"}`;
const because = (reason: string | null): string => (reason === null ? "" : `: ${reason}`);

const requestText = (e: Effect, attempt: number): string => {
  switch (e.kind) {
    case "prepare-task": return `Attempt ${attempt}: prepare a clean folder`;
    case "run-session": return e.role === "review" ? `Start review ${e.id.split(":")[3] ?? ""}`.trimEnd() : `Start the ${e.role} session`;
    case "verify-task": return "Run the checks";
    case "merge-task": return "Merge into the change";
    case "wait-for-harness": return "Wait until the harness is ready";
    default: return e.id;
  }
};

const factText = (f: Fact): string => {
  switch (f.kind) {
    case "task-prepared": return "The folder is ready";
    case "session-ended": return `The session ${f.outcome === "failed" || f.outcome === "finished" ? f.outcome : `was ${f.outcome}`} after ${count(f.tokens, "token")}${because(f.reason)}`;
    case "task-verified": return f.report.ok
      ? `All checks passed${f.risks.length === 0 ? "" : `. A review is needed for: ${f.risks.join(", ")}`}`
      : `The checks found ${count(f.report.problems.length, "problem")}${list(f.report.problems)}`;
    case "task-merged": return `Merged as ${f.commit.slice(0, 7)}`;
    case "merge-refused": return `The merge was refused${list(f.problems)}`;
    case "harness-ready": return "The harness is ready";
    case "effect-failed": return `This could not be carried out: ${f.reason}`;
    default: return f.kind;
  }
};

/** Everything that happened to one task. Each line is indented below its cause, and each attempt starts at the left. */
export const trace = (events: Event[], task: string): TraceLine[] => {
  type Seen = { lines: TraceLine[]; depths: Map<number, number>; attempts: number };
  const start: Seen = { lines: [], depths: new Map(), attempts: 0 };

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
      return request.kind === "prepare-task"
        ? add(requestText(request, seen.attempts + 1), 0, seen.attempts + 1)
        : add(requestText(request, seen.attempts), depth);
    }
    // The cause of a fact is the request of its effect.
    if ("effect" in data) return above === undefined ? seen : add(factText(data), depth);
    if (data.kind === "item-queued") return above === undefined ? seen : add(data.item.text.split("\n")[0]!, depth);
    return seen;
  }, start).lines;
};
