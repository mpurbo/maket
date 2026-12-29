import type { Behaviour, Description, FeaturePage, FeatureStatus, PartStatus, Snapshot, TaskStatus } from "@maket/contracts";

/** A feature page in one part. Its end-to-end behaviours count in each of its parts. */
export type Cell = { id: string; title: string; behaviours: Behaviour[] };

const NOT_ACTIVE: readonly TaskStatus[] = ["waiting", "merged", "set-aside", "blocked"];

/** The tasks that something works on now. */
export const inWork = (s: Snapshot): Snapshot["tasks"] => s.tasks.filter((t) => !NOT_ACTIVE.includes(t.status));

/** The top-level part that a part is inside. */
export const topOf = (d: Description, id: string, seen: string[] = []): string => {
  const parent = d.parts.find((p) => p.id === id)?.parent ?? null;
  return parent === null || seen.includes(id) ? id : topOf(d, parent, [...seen, id]);
};

/** Whether a part is `part`, or is inside it. */
export const isInside = (d: Description, id: string | null, part: string, seen: string[] = []): boolean =>
  id !== null && (id === part || (!seen.includes(id) && isInside(d, d.parts.find((p) => p.id === id)?.parent ?? null, part, [...seen, id])));

/** The features that have a behaviour in a part, or in a part inside it. */
export const cellsOf = (d: Description, part: string): Cell[] => d.features.flatMap((f: FeaturePage): Cell[] => {
  const isHere = (b: Behaviour): boolean => isInside(d, b.part, part);
  return f.behaviours.some(isHere) ? [{ id: f.id, title: f.title, behaviours: f.behaviours.filter((b) => b.part === null || isHere(b)) }] : [];
});

const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? "" : "s"}`;
export const features = (n: number): string => count(n, "feature");

/** `required` holds the behaviours that the open request must build. */
export const statusOf = (ids: string[], s: Snapshot, required: string[]): FeatureStatus => {
  // The tests proved the behaviour in main, and not the one that the proposal describes.
  const isProven = (id: string): boolean => s.proven.includes(id) && !(s.proposal !== null && required.includes(id));
  if (ids.every(isProven)) return s.standIns.some((i) => i.behaviours.some((b) => ids.includes(b))) ? "Temporary solution" : "Complete";
  if (!ids.some((id) => !isProven(id) && required.includes(id))) return "No record";
  const hasStarted = ids.some((id) => isProven(id) || s.tasks.some((t) => (t.status === "blocked" || inWork(s).includes(t)) && t.behaviours.includes(id)));
  return hasStarted ? "Building" : "Planned";
};

type PartView = { kind: PartStatus; words: string; features: { id: string; title: string; status: FeatureStatus }[] };

/** The status of a part. The first rule that fits counts. */
export const partStatus = (d: Description, part: string, s: Snapshot, required: string[]): PartView => {
  const own = cellsOf(d, part).map((c) => ({ id: c.id, title: c.title, status: statusOf(c.behaviours.map((b) => b.id), s, required) }));
  const number = (...wanted: FeatureStatus[]): number => own.filter((f) => wanted.includes(f.status)).length;
  const is = (kind: PartStatus, words: string = kind): PartView => ({ kind, words, features: own });
  if (own.length === 0) return is("No features");
  if (number("Planned") === own.length) return is("Planned");
  if (number("Planned", "Building") > 0) return is("Building", `Building, ${number("Complete", "Temporary solution")} of ${features(own.length - number("No record"))}`);
  if (number("No record") > 0) return is("No record");
  return is(number("Temporary solution") > 0 ? "Temporary solution" : "Complete");
};
