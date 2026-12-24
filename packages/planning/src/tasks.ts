import type { Description, Problem, Task, TaskStatus } from "@maket/contracts";
import { isInside, matches } from "./paths.ts";

export const MAX_STEPS = 8;

const partName = (part: string | null): string => part ?? "end to end";

const checkIds = (tasks: Task[]): Problem[] => {
  const ids = tasks.map((t) => t.id);
  return [
    ...[...new Set(ids)].filter((id) => ids.indexOf(id) !== ids.lastIndexOf(id))
      .map((id) => ({ where: id, what: `Two tasks have the id ${id}` })),
    // The id becomes the name of a branch and of a folder.
    ...ids.filter((id) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id))
      .map((id) => ({ where: id, what: `The task id ${id} may hold only small letters, digits and single hyphens` })),
  ];
};

const checkBehaviours = (tasks: Task[], d: Description, required: string[]): Problem[] => {
  const known = new Map(d.features.flatMap((f) => f.behaviours).map((b) => [b.id, b]));
  const covered = [...new Set(tasks.flatMap((t) => t.behaviours))];
  const tasksOf = (behaviour: string): string[] => tasks.filter((t) => t.behaviours.includes(behaviour)).map((t) => t.id);
  return [
    ...required.filter((b) => !covered.includes(b))
      .map((b) => ({ where: b, what: `No task builds the behaviour ${b}` })),
    ...covered.filter((b) => tasksOf(b).length > 1)
      .map((b) => ({ where: b, what: `The behaviour ${b} is in more than one task: ${tasksOf(b).join(", ")}` })),
    ...tasks.flatMap((t) => t.behaviours.flatMap((id) => {
      const behaviour = known.get(id);
      if (behaviour === undefined) return [{ where: t.id, what: `The behaviour ${id} does not exist` }];
      return behaviour.part === t.part ? [] : [{ where: t.id, what: `The behaviour ${id} belongs to ${partName(behaviour.part)}, but the task belongs to ${partName(t.part)}` }];
    })),
  ];
};

/** The paths a task may choose from, or what is missing. */
const allowedPaths = (t: Task, d: Description): string[] | string => {
  if (t.part === null) return d.system.endToEnd?.paths ?? "The task is end to end, but system.md has no end_to_end field";
  return d.parts.find((p) => p.id === t.part)?.paths ?? `The part ${t.part} does not exist`;
};

const checkPaths = (t: Task, d: Description): Problem[] => {
  const allowed = allowedPaths(t, d);
  if (typeof allowed === "string") return [{ where: t.id, what: allowed }];
  if (t.paths.length === 0) return [{ where: t.id, what: "The task lists no path that it may change" }];
  return t.paths.filter((p) => !isInside(p, allowed))
    .map((p) => ({ where: t.id, what: `The path ${p} is outside ${partName(t.part)}, which allows ${allowed.join(", ")}` }));
};

const checkNeeds = (tasks: Task[]): Problem[] => {
  const needs = new Map(tasks.map((t) => [t.id, t.needs]));
  const reachable = (from: string): Set<string> => {
    const visit = (seen: Set<string>, id: string): Set<string> => (seen.has(id) ? seen : (needs.get(id) ?? []).reduce(visit, new Set([...seen, id])));
    return (needs.get(from) ?? []).reduce(visit, new Set<string>());
  };
  const reach = new Map([...needs.keys()].map((id) => [id, reachable(id)]));
  const circleOf = (id: string): string[] => [...needs.keys()].filter((other) => reach.get(id)!.has(other) && reach.get(other)!.has(id));
  const circles = new Map([...needs.keys()].map(circleOf).filter((c) => c.length > 0).map((c) => [c.join(", "), c]));
  return [
    ...tasks.flatMap((t) => t.needs.filter((n) => !needs.has(n)).map((n) => ({ where: t.id, what: `The task needs ${n}, which does not exist` }))),
    ...[...circles].map(([names, circle]) => ({
      where: circle[0]!,
      what: circle.length === 1 ? `The task ${names} needs itself` : `These tasks need each other, so none of them can start: ${names}`,
    })),
  ];
};

/** `required` holds the ids of the new or changed behaviours. Each of them needs exactly one task. */
export const checkTasks = (tasks: Task[], d: Description, required: string[]): Problem[] => [
  ...checkIds(tasks),
  ...checkBehaviours(tasks, d, required),
  ...tasks.flatMap((t) => checkPaths(t, d)),
  ...tasks.filter((t) => t.steps > MAX_STEPS).map((t) => ({ where: t.id, what: `The task has ${t.steps} steps, and the limit is ${MAX_STEPS}` })),
  ...checkNeeds(tasks),
];

/** The tasks that can start now, so that no more than `limit` tasks are in work. */
export const readyTasks = (tasks: { id: string; needs: string[]; status: TaskStatus }[], limit: number): string[] => {
  const merged = new Set(tasks.filter((t) => t.status === "merged").map((t) => t.id));
  const inWork = tasks.filter((t) => !["waiting", "merged", "set-aside"].includes(t.status)).length;
  return tasks
    .filter((t) => t.status === "waiting" && t.needs.every((n) => merged.has(n)))
    .slice(0, Math.max(0, limit - inWork))
    .map((t) => t.id);
};

/** The changed files that the task may not change. */
export const outsidePaths = (task: Task, changed: string[]): string[] =>
  changed.filter((file) => !task.paths.some((pattern) => matches(file, pattern)));
