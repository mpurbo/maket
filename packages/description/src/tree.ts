import type { Description, PartPage } from "@maket/contracts";

/** The part and every part it is inside, the outermost first. */
export const partChain = (d: Description, part: PartPage): PartPage[] => {
  const up = (p: PartPage, seen: PartPage[]): PartPage[] => {
    const parent = d.parts.find((other) => other.id === p.parent);
    // Two parts with one id can make a circle. checkDescription reports them.
    return parent === undefined || seen.includes(parent) ? seen : up(parent, [parent, ...seen]);
  };
  return up(part, [part]);
};
