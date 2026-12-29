import type { Description, ModulesView } from "@maket/contracts";
import { layout } from "./layout.ts";
import { addressOf } from "./text.ts";

/** With fewer modules, all are drawn. */
const MANY = 5;

/** The module of `part` that is `id`, or that `id` is inside. Null for everything else. */
const moduleOf = (d: Description, part: string, id: string, seen: string[] = []): string | null => {
  const parent = d.parts.find((p) => p.id === id)?.parent ?? null;
  return parent === null || seen.includes(id) ? null : parent === part ? id : moduleOf(d, part, parent, [...seen, id]);
};

/** The modules of a part, and what they use. Null for a part without modules. */
export const modules = (d: Description, part: string): ModulesView | null => {
  const inside = d.parts.filter((p) => p.parent === part);
  if (inside.length === 0) return null;
  const pairs = [
    ...d.parts.flatMap((p) => p.uses.map((used) => [p.id, used])),
    ...d.contracts.flatMap((c) => (c.producer === null ? [] : c.consumers.map((user) => [user, c.producer!]))),
  ].map(([user, used]) => [moduleOf(d, part, user!), moduleOf(d, part, used!)]);
  const usersOf = (id: string): string[] => [...new Set(pairs.flatMap(([user, used]) => (used === id && user !== null && user !== id ? [user!] : [])))];

  const common = inside.length < MANY ? [] : inside.filter((p) => usersOf(p.id).length >= (3 / 4) * (inside.length - 1));
  const drawn = inside.filter((p) => !common.includes(p));
  const placed = layout({
    boxes: drawn.map((p) => ({ id: p.id, rows: [] })),
    arrows: drawn.flatMap((p) => usersOf(p.id).filter((user) => drawn.some((other) => other.id === user)).map((user) => ({ user, provider: p.id, row: null }))),
  });
  return {
    width: placed.width,
    height: placed.height,
    boxes: placed.boxes.map(({ x, y, width, height }, i) => ({ title: drawn[i]!.title, to: addressOf(`parts/${drawn[i]!.id}/part.md`)!, x, y, width, height })),
    lines: placed.lines.map(({ path, head }) => ({ path, head })),
    note: common.length === 0 ? null : `Nearly every module also uses: ${common.map((p) => p.title).join(", ")}.`,
  };
};
