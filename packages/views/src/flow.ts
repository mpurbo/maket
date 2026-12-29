import type { FlowStep, FlowView, Steps } from "@maket/contracts";
import { compareSteps, nextOf } from "./steps.ts";

const WIDTH = 330, HEIGHT = 58, ROW = 92, LANE = 18, HEAD = 8;
/** The space of a word beside a line. */
const WORD = 34, WORD_HEIGHT = 18;
/** The space between a box and the first lane: with a word on the way, and without. */
const [WIDE, NARROW] = [48, 24];
const [MIN_GAP, MIN_GAP_WITH_WORD] = [60, 100];
/** With more lanes, not every order of them is tried. */
const MAX_LANES = 6;

type Column = 0 | 1;
type Place = { column: Column; row: number };
type Line = { from: string; to: string; label: "Yes" | "No" | null };
/** The space where a line runs up or down: left of the main column, between the columns, or right of the side column. */
type Space = "left" | "gap" | "right";
/** A line that runs through a lane, and how far its two ends are from the middle of their boxes. */
type Routed = Line & { space: Space; start: Place; end: Place; out: number; into: number };

/** The steps from `first` on, along the usual way, until an end or a step that has a place. */
const chainFrom = (list: FlowStep[], first: string, isTaken: (id: string) => boolean): string[] => {
  const chain: string[] = [];
  for (let id: string | undefined = first; id !== undefined && !isTaken(id) && !chain.includes(id);) {
    const i = list.findIndex((s) => s.id === id);
    if (i < 0) break;
    chain.push(id);
    id = nextOf(list, i);
  }
  return chain;
};

/** The main way in the first column, and every other chain beside the step that leads to it. */
const placesOf = (list: FlowStep[], lines: Line[]): Map<string, Place> => {
  const places = new Map<string, Place>();
  const isTaken = (id: string): boolean => places.has(id);
  chainFrom(list, list[0]!.id, isTaken).forEach((id, row) => places.set(id, { column: 0, row }));
  for (const { id: first } of list) {
    if (isTaken(first)) continue;
    const chain = chainFrom(list, first, isTaken);
    // Usually a step leads to the first one of the chain. Otherwise the chain stands so that a later one is beside its step.
    const rows = chain.map((id, i) => lines.flatMap((l) => (l.to === id && isTaken(l.from) ? [places.get(l.from)!.row - i] : [])).sort((a, b) => a - b))
      .find((found) => found.length > 0) ?? [0];
    const taken = new Set([...places.values()].flatMap((p) => (p.column === 1 ? [p.row] : [])));
    let row = Math.max(0, rows[Math.floor((rows.length - 1) / 2)]!);
    while (chain.some((_, i) => taken.has(row + i))) row += 1;
    chain.forEach((id, i) => places.set(id, { column: 1, row: row + i }));
  }
  return places;
};

const spaceOf = (from: Place, to: Place): Space => (from.column !== to.column ? "gap" : from.column === 0 ? "left" : "right");

/** The distances from the middle for so many lines on one side of a box, from top to bottom. */
const SLOTS = [[], [0], [-12, 12], [-18, 0, 18]];

/** Gives each line its two ends. On one side of a box, the lines that enter share the upper place. */
const withEnds = (lines: (Omit<Routed, "out" | "into">)[]): Routed[] => {
  const slot = (id: string, space: Space, mine: Line | null): number => {
    const leaving = lines.filter((l) => l.space === space && l.from === id);
    const isEntered = lines.some((l) => l.space === space && l.to === id);
    const slots = SLOTS[leaving.length + (isEntered ? 1 : 0)]!;
    return slots[mine === null ? 0 : leaving.findIndex((l) => l.label === mine.label) + (isEntered ? 1 : 0)]!;
  };
  return lines.map((l) => ({ ...l, out: slot(l.from, l.space, l), into: slot(l.to, l.space, null) }));
};

const heightOf = (p: Place, off: number): number => p.row * ROW + HEIGHT / 2 + off;
/** From where to where a line runs in its lane. */
const spanOf = (l: Routed): [number, number] => [heightOf(l.start, l.out), heightOf(l.end, l.into)];
const lengthOf = (l: Routed): number => Math.abs(spanOf(l)[0] - spanOf(l)[1]);

const targetsIn = (lines: Routed[], space: Space): string[] => {
  const here = lines.filter((l) => l.space === space);
  const far = (to: string): number => Math.max(...here.filter((l) => l.to === to).map(lengthOf));
  // The nearest target has the inner lane.
  return [...new Set(here.map((l) => l.to))].sort((a, b) => far(a) - far(b));
};

const permutations = <T>(list: T[]): T[][] => (list.length < 2 ? [list] : list.flatMap((x, i) => permutations(list.toSpliced(i, 1)).map((rest) => [x, ...rest])));

type Level = { y: number; from: number; to: number; target: string };
/** The level pieces of the lines between the columns, for an order of the lanes. The main column is at -1, and the side column behind the last lane. */
const levelsIn = (gap: Routed[], lanes: string[]): Level[] => gap.flatMap((l) => {
  const lane = lanes.indexOf(l.to);
  const piece = (p: Place, y: number): Level => ({ y, target: l.to, from: p.column === 0 ? -1 : lane, to: p.column === 0 ? lane : lanes.length });
  return [piece(l.start, spanOf(l)[0]), piece(l.end, spanOf(l)[1])];
});

/** How bad an order of the lanes between the columns is: lines that lie on each other count most, then crossings. */
const costOf = (gap: Routed[], lanes: string[]): number => {
  const levels = levelsIn(gap, lanes);
  const on = levels.reduce((n, a, i) => n + levels.slice(i + 1).filter((b) => a.target !== b.target && a.y === b.y && a.from < b.to && b.from < a.to).length, 0);
  const crossed = lanes.reduce((n, to, lane) => {
    const ys = gap.filter((l) => l.to === to).flatMap(spanOf);
    const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
    return n + levels.filter((v) => v.target !== to && v.from < lane && lane < v.to && top <= v.y && v.y <= bottom).length;
  }, 0);
  return on * 100 + crossed;
};

const bestOrder = (gap: Routed[], lanes: string[]): string[] => (lanes.length > MAX_LANES ? lanes
  : permutations(lanes).reduce((best, order) => {
    const cost = costOf(gap, order);
    return cost < best.cost ? { cost, order } : best;
  }, { cost: Infinity, order: lanes }).order);

/** When two lines still lie on each other between the columns, those of the main column move down a little, and the others up. */
const apart = (lines: Routed[], lanes: string[]): Routed[] => {
  const levels = levelsIn(lines.filter((l) => l.space === "gap"), lanes);
  const isDouble = (row: number): boolean => {
    const here = levels.filter((v) => Math.floor(v.y / ROW) === row);
    return here.some((a, i) => here.slice(i + 1).some((b) => a.target !== b.target && a.y === b.y && a.from < b.to && b.from < a.to));
  };
  const move = (p: Place): number => (!isDouble(p.row) ? 0 : p.column === 0 ? 5 : -5);
  return lines.map((l) => (l.space === "gap" ? { ...l, out: l.out + move(l.start), into: l.into + move(l.end) } : l));
};

/** How far the round side of a question is inside its box, at a distance from the middle. */
const insetOf = (isQuestion: boolean, off: number): number => (isQuestion ? HEIGHT / 2 - Math.sqrt((HEIGHT / 2) ** 2 - off ** 2) : 0);

const HEADS = { right: "l -9 -5 v 10 z", left: "l 9 -5 v 10 z", down: "l -5 -9 h 10 z" };

const round = (n: number): number => Math.round(n * 10) / 10;

/** The boxes and lines of a flow. */
export const flow = (now: Steps & { diagram: "flow" }, before: Steps | null): FlowView => {
  // An id that is used twice can't be drawn twice. The check of the description reports it.
  const list = now.list.filter((s, i) => now.list.findIndex((o) => o.id === s.id) === i);
  const { marks, removed } = compareSteps({ ...now, list }, before, (id) => id);
  const earlier: FlowView["earlier"] = [
    ...list.flatMap((s) => {
      const { mark, before: old } = marks.get(s.id)!;
      return mark === null || old === null ? [] : [{ mark, text: s.text, before: old }];
    }),
    ...removed.map((text) => ({ mark: "Removed" as const, text, before: "" })),
  ];
  if (list.length === 0) return { kind: "flow", width: 0, height: 0, boxes: [], lines: [], earlier };

  const known = (id: string | undefined): id is string => list.some((s) => s.id === id);
  const lines = list.flatMap((s, i): Line[] => {
    const next = nextOf(list, i);
    const isQuestion = s.no !== undefined && s.end === undefined;
    return [
      ...(known(next) ? [{ from: s.id, to: next, label: isQuestion ? "Yes" as const : null }] : []),
      ...(isQuestion && known(s.no) ? [{ from: s.id, to: s.no, label: "No" as const }] : []),
    ];
  });
  const places = placesOf(list, lines);
  const placeOf = (id: string): Place => places.get(id)!;
  const isDown = (l: Line): boolean => placeOf(l.from).column === placeOf(l.to).column && placeOf(l.to).row === placeOf(l.from).row + 1;
  // Only one line can go straight down from a box.
  const down = new Set(lines.filter((l) => isDown(l) && lines.find((o) => o.from === l.from && isDown(o)) === l));

  const routed = withEnds(lines.filter((l) => !down.has(l)).map((l) => ({ ...l, space: spaceOf(placeOf(l.from), placeOf(l.to)), start: placeOf(l.from), end: placeOf(l.to) })));
  const [left, right] = [targetsIn(routed, "left"), targetsIn(routed, "right")];
  const gap = bestOrder(routed.filter((l) => l.space === "gap"), targetsIn(routed, "gap"));
  const through = new Map(apart(routed, gap).map((l) => [lines.find((o) => o.from === l.from && o.label === l.label)!, l]));

  const hasWord = (space: Space, column: Column): boolean => routed.some((l) => l.space === space && l.label !== null && l.start.column === column);
  const beside = (space: Space, column: Column): number => (hasWord(space, column) ? WIDE : NARROW);
  const widthOf = (lanes: string[], first: number): number => (lanes.length === 0 ? 0 : first + (lanes.length - 1) * LANE);
  const mainX = left.length === 0 ? 0 : widthOf(left, beside("left", 0)) + 6;
  const isTwo = [...places.values()].some((p) => p.column === 1);
  const between = Math.max(hasWord("gap", 0) || hasWord("gap", 1) ? MIN_GAP_WITH_WORD : MIN_GAP, widthOf(gap, beside("gap", 0)) + beside("gap", 1));
  const sideX = mainX + WIDTH + between;
  const laneOf = (l: Routed): number => (l.space === "left" ? mainX - beside("left", 0) - left.indexOf(l.to) * LANE
    : l.space === "right" ? sideX + WIDTH + beside("right", 1) + right.indexOf(l.to) * LANE
      : mainX + WIDTH + beside("gap", 0) + gap.indexOf(l.to) * LANE);
  const xOf = (p: Place): number => (p.column === 0 ? mainX : sideX);
  const isQuestion = (id: string): boolean => lines.some((l) => l.from === id && l.label !== null);

  const draw = (line: Line): FlowView["lines"][number] => {
    const [start, end] = [placeOf(line.from), placeOf(line.to)];
    const l = through.get(line);
    if (l === undefined) {
      const x = xOf(start) + WIDTH / 2;
      const [top, bottom] = [start.row * ROW + HEIGHT, end.row * ROW];
      return { ...line, path: `M ${x} ${top} V ${bottom - HEAD}`, head: `M ${x} ${bottom} ${HEADS.down}`, x: x + 7, y: top + 5 };
    }
    /** Where the line touches a box, and in which direction the lane is. */
    const touch = (id: string, p: Place, off: number): { x: number; y: number; side: 1 | -1 } => {
      const side = l.space === "right" || (l.space === "gap" && p.column === 0) ? 1 : -1;
      return { x: round(xOf(p) + (side === 1 ? WIDTH : 0) - side * insetOf(isQuestion(id), off)), y: heightOf(p, off), side };
    };
    const [from, to] = [touch(line.from, start, l.out), touch(line.to, end, l.into)];
    // The word stands above its line, or on it when another line or the edge of the picture is just above.
    const isFree = l.out > -10 && !routed.some((o) => o.from === l.from && o.space === l.space && o !== l && o.label === "Yes") && !(l.out === 0 && routed.some((o) => o.to === l.from && o.space === l.space));
    return {
      ...line,
      path: `M ${from.x} ${from.y} H ${laneOf(l)} V ${to.y} H ${to.x + to.side * HEAD}`,
      head: `M ${to.x} ${to.y} ${to.side === 1 ? HEADS.left : HEADS.right}`,
      x: from.side === 1 ? xOf(start) + WIDTH + 5 : xOf(start) - 5 - WORD,
      y: isFree ? from.y - WORD_HEIGHT - 2 : from.y - WORD_HEIGHT / 2,
    };
  };

  const rows = Math.max(...[...places.values()].map((p) => p.row)) + 1;
  return {
    kind: "flow",
    width: (isTwo ? sideX : mainX) + WIDTH + (right.length === 0 ? 0 : widthOf(right, beside("right", 1)) + 6),
    height: rows * ROW - (ROW - HEIGHT),
    boxes: list.map((s) => {
      const p = placeOf(s.id);
      return { id: s.id, text: s.text, look: s.end ?? (isQuestion(s.id) ? "question" : "step"), x: xOf(p), y: p.row * ROW, width: WIDTH, height: HEIGHT, mark: marks.get(s.id)!.mark };
    }),
    lines: lines.map(draw),
    earlier,
  };
};
