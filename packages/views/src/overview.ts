import type { Behaviour, CellStatus, Description, FeaturePage, Overview, Snapshot, TaskStatus } from "@maket/contracts";

const OUTSIDE = "an outside system";
const NOT_ACTIVE: readonly TaskStatus[] = ["waiting", "merged", "set-aside"];

type Cell = Overview["parts"][number]["features"][number];

/** The top-level part that a part is inside. */
const topOf = (d: Description, id: string, seen: string[] = []): string => {
  const parent = d.parts.find((p) => p.id === id)?.parent ?? null;
  return parent === null || seen.includes(id) ? id : topOf(d, parent, [...seen, id]);
};

const statusOf = (ids: string[], s: Snapshot): { status: CellStatus; note: string | null } => {
  const isProven = (id: string): boolean => s.proven.includes(id);
  const isActive = (id: string): boolean => s.tasks.some((t) => !NOT_ACTIVE.includes(t.status) && t.behaviours.includes(id));
  if (!ids.some(isProven) && !ids.some(isActive)) return { status: "planned", note: null };
  if (!ids.every(isProven)) return { status: "building", note: null };
  const standIns = s.standIns.filter((i) => i.behaviours.some((b) => ids.includes(b)));
  return standIns.length === 0
    ? { status: "done", note: null }
    : { status: "works with a stand-in", note: standIns.map((i) => i.insteadOf).join(", ") };
};

/** One feature page in one part. The end-to-end behaviours of the page count in each of its parts. */
const cellOf = (d: Description, s: Snapshot, part: string) => (f: FeaturePage): Cell[] => {
  const isHere = (b: Behaviour): boolean => b.part !== null && topOf(d, b.part) === part;
  if (!f.behaviours.some(isHere)) return [];
  const ids = f.behaviours.filter((b) => b.part === null || isHere(b)).map((b) => b.id);
  return [{ id: f.id, title: f.title, ...statusOf(ids, s) }];
};

/** The contracts between top-level parts, one link for each pair of parts. */
const linksOf = (d: Description): Overview["links"] => d.contracts.flatMap((c) => {
  const from = c.producer === null ? OUTSIDE : topOf(d, c.producer);
  const to = c.consumers.length === 0 ? [OUTSIDE] : [...new Set(c.consumers.map((id) => topOf(d, id)))];
  return to.filter((id) => id !== from).map((id) => ({ contract: c.id, title: c.title, from, to: id }));
});

/** The first page: the top-level parts with the status of their features, and what needs the owner. */
export const overview = (d: Description, s: Snapshot): Overview => ({
  title: d.system.title,
  purpose: d.system.purpose,
  phase: s.change?.phase ?? null,
  needsYou: s.items.filter((i) => i.answer === null),
  parts: d.parts.filter((p) => p.parent === null).map((p) => ({ id: p.id, title: p.title, features: d.features.flatMap(cellOf(d, s, p.id)) })),
  links: linksOf(d),
  changed: s.structure.filter((c) => c.seq > s.lookedAt).flatMap((c) => c.changes),
});
