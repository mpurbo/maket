import { isNamed, proofOf } from "@maket/contracts";
import type { Behaviour, Description, FeaturePage, FeatureStatus, PartStatus, Snapshot, TaskStatus } from "@maket/contracts";

/** A feature page in one part. Its end-to-end behaviours count in each of its parts. A behaviour holds only the parts that are here. */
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
  const here = f.behaviours.map((b) => ({ ...b, parts: b.parts.filter((id) => isInside(d, id, part)) }));
  const behaviours = here.filter((b, i) => b.parts.length > 0 || f.behaviours[i]!.parts.length === 0);
  return behaviours.some((b) => b.parts.length > 0) ? [{ id: f.id, title: f.title, behaviours }] : [];
});

/** Where a behaviour must be proven: in each of its parts, or end to end. */
export const proofsOf = (b: Behaviour): { id: string; part: string | null }[] => (b.parts.length === 0 ? [null] : b.parts).map((part) => ({ id: b.id, part }));

const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? "" : "s"}`;
export const features = (n: number): string => count(n, "feature");

/** `required` names what the open request must build. */
export const statusOf = (proofs: { id: string; part: string | null }[], s: Snapshot, required: string[]): FeatureStatus => {
  const isRequired = (name: string): boolean => isNamed(required, name);
  // The tests proved the behaviour in main, and not the one that the proposal describes.
  const isProven = (name: string): boolean => s.proven.includes(name) && !(s.proposal !== null && isRequired(name));
  const names = proofs.map((p) => proofOf(p.id, p.part));
  if (names.every(isProven)) return s.standIns.some((i) => names.some((name) => isNamed(i.behaviours, name))) ? "Temporary solution" : "Complete";
  if (!names.some((name) => !isProven(name) && isRequired(name))) return "No record";
  const isInWork = ({ id, part }: { id: string; part: string | null }): boolean =>
    s.tasks.some((t) => (t.status === "blocked" || inWork(s).includes(t)) && t.part === part && t.behaviours.includes(id));
  return names.some(isProven) || proofs.some(isInWork) ? "Building" : "Planned";
};

type PartView = { kind: PartStatus; words: string; features: { id: string; title: string; status: FeatureStatus }[] };

/** The status of a part. The first rule that fits counts. */
export const partStatus = (d: Description, part: string, s: Snapshot, required: string[]): PartView => {
  const own = cellsOf(d, part).map((c) => ({ id: c.id, title: c.title, status: statusOf(c.behaviours.flatMap(proofsOf), s, required) }));
  const number = (...wanted: FeatureStatus[]): number => own.filter((f) => wanted.includes(f.status)).length;
  const is = (kind: PartStatus, words: string = kind): PartView => ({ kind, words, features: own });
  if (own.length === 0) return is("No features");
  if (number("Planned") === own.length) return is("Planned");
  if (number("Planned", "Building") > 0) return is("Building", `Building, ${number("Complete", "Temporary solution")} of ${features(own.length - number("No record"))}`);
  if (number("No record") > 0) return is("No record");
  return is(number("Temporary solution") > 0 ? "Temporary solution" : "Complete");
};
