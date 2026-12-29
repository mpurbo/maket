import type { Description, FeaturePage, PartPage } from "@maket/contracts";

/** The part and every part it is inside, the outermost first. */
export const partChain = (d: Description, part: PartPage): PartPage[] => {
  const up = (p: PartPage, seen: PartPage[]): PartPage[] => {
    const parent = d.parts.find((other) => other.id === p.parent);
    // Two parts with one id can make a circle. checkDescription reports them.
    return parent === undefined || seen.includes(parent) ? seen : up(parent, [parent, ...seen]);
  };
  return up(part, [part]);
};

/** The path of a page below maket/description. */
export const featurePath = (f: FeaturePage): string =>
  f.parent === null ? `features/${f.id}/feature.md` : `features/${f.parent}/${f.id.slice(f.parent.length + 1)}.md`;

export const partPath = (d: Description, p: PartPage): string => {
  const above = partChain(d, p).slice(0, -1);
  // The parent may have no page, so its name comes from the part itself.
  const folders = above.length === 0 && p.parent !== null ? [p.parent] : above.map((a) => a.id);
  return `parts/${[...folders, p.id].join("/")}/part.md`;
};
