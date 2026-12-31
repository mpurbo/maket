import { MAX_ATTEMPTS } from "@maket/contracts";
import type { AgentRow, AgentsView, Effect, LiveWork, Snapshot } from "@maket/contracts";

type Session = Extract<Effect, { kind: "run-session" }>;
type About = Pick<AgentRow, "title" | "detail" | "isAgent" | "reasons">;

const taskOf = (s: Snapshot, id: string | null): Snapshot["tasks"][number] | undefined => s.tasks.find((t) => t.id === id);
const named = (s: Snapshot, id: string | null): string => `“${taskOf(s, id)?.title ?? id}”`;

const sessionTitle = (s: Snapshot, e: Session): string => {
  switch (e.role) {
    case "shape": return `Writes proposal ${s.round}`;
    case "read": return "Reads the changed pages";
    case "answer": return "Answers your question";
    case "plan": return "Plans the tasks";
    case "guide": return "Writes the guide";
    case "build": return `Builds ${named(s, e.task)}`;
    case "review": return `Reviews ${named(s, e.task)}`;
  }
};

/** The id of a review is review:<task>:<attempt>:<1 or 2>, and more can follow. */
const reviewNumber = (id: string): string => id.split(":")[3] ?? "1";

/** The guide has new attempts after each "try again", and its number goes on. */
const numberOf = ({ role, attempt }: Session): number => (role === "guide" ? ((attempt - 1) % MAX_ATTEMPTS) + 1 : attempt);

/** Why the last attempt failed. The notes of the agent also hold other things, such as the decisions of the owner. */
const reasonsOf = (s: Snapshot, e: Session): string[] => {
  if (e.attempt < 2) return [];
  if (e.role === "build") return taskOf(s, e.task)?.notes ?? [];
  if (e.role === "guide") return s.guide?.reasons.slice(-1) ?? [];
  return e.role === "shape" || e.role === "plan" ? s.failures : [];
};

/** What the owner reads about an effect, or null for one that takes less than a second, or that only waits. */
const about = (s: Snapshot, e: Effect): About | null => {
  const maket = (title: string): About => ({ title: `Maket ${title}`, detail: null, isAgent: false, reasons: [] });
  switch (e.kind) {
    case "run-session": return {
      title: sessionTitle(s, e), detail: e.role === "review" ? `Review ${reviewNumber(e.id)} of 2` : `Attempt ${numberOf(e)} of ${MAX_ATTEMPTS}`, isAgent: true, reasons: reasonsOf(s, e),
    };
    case "verify-task": return maket(`checks ${named(s, e.task)}`);
    case "merge-task": return maket(`merges ${named(s, e.task)}`);
    case "check-guide": return maket("runs the steps of the guide");
    case "close-change": return maket("runs the tests across all parts");
    default: return null;
  }
};

/** What each agent does now, and what Maket itself does. `sessionMs` is how long an agent may work. */
export const agentsView = (s: Snapshot, live: LiveWork[], sessionMs: number): AgentsView => ({
  rows: live.flatMap(({ effect, since, reports }) => {
    const row = about(s, effect);
    return row === null ? [] : [{ id: effect.id, ...row, since, reports }];
  }),
  limitMinutes: Math.round(sessionMs / 60_000),
});
