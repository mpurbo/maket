import type { Description, FeaturePage, Problem, Rule, ScanReport } from "@maket/contracts";
import { partChain } from "./tree.ts";

/** Every import from one part into another must be listed under `uses` on the page of the importing part. */
export const compareWithCode = (d: Description, scan: ScanReport): Problem[] =>
  scan.imports
    .filter(({ from, to }) => !(d.parts.find((p) => p.id === from)?.uses.includes(to) ?? false))
    .map(({ file, from, to }) => ({ where: file, what: `${from} imports from ${to}, but its page does not list ${to} under uses` }));

/** The rules of the system, of the feature pages above the behaviours, and of the part and the parts it is inside. */
export const rulesFor = (d: Description, target: { part: string | null; behaviours: string[] }): Rule[] => {
  const pages = d.features.filter((f) => f.behaviours.some((b) => target.behaviours.includes(b.id)));
  const above = (f: FeaturePage): FeaturePage[] => d.features.filter((parent) => parent.id === f.parent);
  const features = new Set(pages.flatMap((f) => [...above(f), f]));
  const part = d.parts.find((p) => p.id === target.part);
  return [...d.system.rules, ...[...features].flatMap((f) => f.rules), ...(part === undefined ? [] : partChain(d, part)).flatMap((p) => p.rules)];
};
