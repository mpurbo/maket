import type { SequenceView, Steps } from "@maket/contracts";
import { compareSteps, numberOf } from "./steps.ts";
import { inline } from "./text.ts";

/** With more columns, there are too many orders to try them all. */
const MAX_COLUMNS = 7;

/** The order of the names in which the arrows together cross the fewest columns. With several, the one nearest to the first appearance. */
const orderOf = (names: string[], arrows: [string, string][]): string[] => {
  if (names.length > MAX_COLUMNS) return names;
  const weight = names.map((a) => names.map((b) => arrows.filter(([from, to]) => (from === a && to === b) || (from === b && to === a)).length));
  let best = { length: Infinity, swaps: Infinity, order: names.map((_, i) => i) };
  /** Adds one column after the other, and gives up as soon as an order can't be better. */
  const extend = (order: number[], length: number, swaps: number): void => {
    if (length > best.length || (length === best.length && swaps >= best.swaps)) return;
    if (order.length === names.length) {
      best = { length, swaps, order };
      return;
    }
    const rest = names.map((_, i) => i).filter((i) => !order.includes(i));
    for (const next of rest) {
      const placed = [...order, next];
      const others = rest.filter((i) => i !== next);
      // Each arrow between a placed name and one that is not placed yet crosses this border.
      const crossed = placed.reduce((sum, a) => sum + others.reduce((s, b) => s + weight[a]![b]!, 0), 0);
      extend(placed, length + crossed, swaps + others.filter((i) => i < next).length);
    }
  };
  extend([], 0, 0);
  return best.order.map((i) => names[i]!);
};

/** The columns and rows of a sequence. `page` is the path of its page, for the links in the texts. */
export const sequence = (now: Steps & { diagram: "sequence" }, before: Steps | null, titleOf: (part: string) => string, page: string): SequenceView => {
  const { list, outside } = now;
  const names = [...new Set(list.flatMap((s) => [s.from, s.to]).filter((name) => name !== undefined))];
  const order = orderOf(names, list.flatMap((s): [string, string][] => (s.from === undefined || s.to === undefined ? [] : [[s.from, s.to]])));
  const { marks, removed } = compareSteps(now, before, titleOf);
  const placeOf = (name: string | undefined): number | null => (name === undefined ? null : order.indexOf(name));
  return {
    kind: "sequence",
    lanes: order.map((name) => ({ title: outside.includes(name) ? name : titleOf(name), isOutside: outside.includes(name) })),
    rows: list.map((s) => {
      const { mark, before: old } = marks.get(s.id)!;
      return {
        number: numberOf(list, s.id), text: inline(s.text, page), from: placeOf(s.from), to: placeOf(s.to), back: s.back === undefined ? null : numberOf(list, s.back),
        mark, before: old === null ? null : inline(old, page),
      };
    }),
    removed: removed.map((text) => inline(text, page)),
  };
};
