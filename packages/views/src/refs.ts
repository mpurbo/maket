import type { ContractPage, ContractRow, Description, FeaturePage, FeatureRow, PartPage, Ref, Snapshot } from "@maket/contracts";
import { proofsOf, statusOf } from "./status.ts";
import { addressOf } from "./text.ts";

// The files, addresses and rows of the pages. The module that reads pages has the same rules for the files, but this one may not import it.

export const SYSTEM = "system.md";
export const featureFile = (f: FeaturePage): string => (f.parent === null ? `features/${f.id}/feature.md` : `features/${f.parent}/${f.id.slice(f.parent.length + 1)}.md`);
export const contractFile = (c: ContractPage): string => `contracts/${c.id}/contract.md`;
export const partFile = (d: Description, p: PartPage): string => {
  const above = (id: string | null, seen: string[]): string[] =>
    (id === null || seen.includes(id) ? seen : above(d.parts.find((o) => o.id === id)?.parent ?? null, [id, ...seen]));
  return `parts/${above(p.parent, [p.id]).join("/")}/part.md`;
};

export const partTitle = (d: Description, id: string): string => d.parts.find((p) => p.id === id)?.title ?? id;

const ref = (title: string, file: string): Ref => ({ title, to: addressOf(file)! });
export const featureRef = (f: FeaturePage): Ref => ref(f.title, featureFile(f));
export const contractRef = (c: ContractPage): Ref => ref(c.title, contractFile(c));
/** Null for a name that leads nowhere. */
export const partRef = (d: Description, id: string | null): Ref | null => {
  const page = d.parts.find((p) => p.id === id);
  return page === undefined ? null : ref(page.title, partFile(d, page));
};

export const contractRow = (d: Description, c: ContractPage): ContractRow =>
  ({ ...contractRef(c), provider: partRef(d, c.producer), users: c.consumers.flatMap((id) => partRef(d, id) ?? []) });

/** The page and its detail pages. */
export const withDetails = (d: Description, f: FeaturePage): FeaturePage[] => [f, ...d.features.filter((other) => other.parent === f.id)];

/** `required` names what the open request must build. */
export type Progress = { snapshot: Snapshot; required: string[] };

/** A feature has the status of all behaviours on its page and below it. */
export const featureRows = ({ snapshot, required }: Progress, d: Description, list: FeaturePage[]): FeatureRow[] => list.map((f) => {
  const behaviours = withDetails(d, f).flatMap((page) => page.behaviours);
  return {
    ...featureRef(f),
    parts: d.parts.filter((p) => behaviours.some((b) => b.parts.includes(p.id))).map((p) => partRef(d, p.id)!),
    status: behaviours.length === 0 ? null : statusOf(behaviours.flatMap(proofsOf), snapshot, required),
  };
});
