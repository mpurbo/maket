/** `row: null` is an arrow to the middle of a box without rows. */
export type LayoutInput = { boxes: { id: string; rows: string[] }[]; arrows: { user: string; provider: string; row: string | null }[] };

export type Layout = {
  width: number;
  height: number;
  /** How many pairs of lines cross. */
  crossings: number;
  /** `y` of a row is its middle, in the picture. */
  boxes: { id: string; x: number; y: number; width: number; height: number; rows: { id: string; y: number }[] }[];
  lines: { user: string; provider: string; row: string | null; path: string; head: string; end: [number, number] }[];
};

/** How many orders of the boxes are tried. More tries give a slightly better picture, and take longer. */
export const MAX_TRIES = 600;

const WIDTH = 184, GAP = 62, HEAD = 58, ROW = 26, SPACE = 26, LANE = 16, BETWEEN = 12;

type Box = { id: string; rows: string[]; isLane: false; x: number; y: number; height: number; out: number };
/** Free space in a column for a line that passes through it. */
type Lane = { isLane: true; x: number; y: number; height: number };
type Node = Box | Lane;
type Point = [number, number];
type Arrow = LayoutInput["arrows"][number] & { via: Lane[]; start: Point };
/** A piece of a line between two neighbouring columns. */
type Segment = [Node, Node, string | null];

/** Where a line ends at a node, from its top. */
const rowOf = (n: Node, row: string | null): number => (n.isLane || row === null ? n.height / 2 : HEAD + (n.rows.indexOf(row) + 0.5) * ROW);
/** The height that so many leaving lines need. Up to 4 fit beside the title. */
const spaceFor = (leaving: number): number => (leaving > 4 ? (leaving - 1) * BETWEEN + 22 : HEAD);
/** Where the lines leave a node, from its top. With several lines it is the middle one. */
const outOf = (n: Node): number => (n.isLane ? n.height / 2 : n.out);

const permutations = <T>(list: T[]): T[][] =>
  (list.length < 2 ? [list] : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest])));

/** Every list in which two entries have changed places. */
const swaps = <T>(list: T[]): T[][] => list.flatMap((a, i) => list.slice(i + 1).map((b, k) => list.map((x, n) => (n === i ? b : n === i + 1 + k ? a : x))));

/** The column of each box. A box stands left of everything it uses. Arrows that close a circle are ignored for this. */
const columnsOf = ({ boxes, arrows }: LayoutInput): Map<string, number> => {
  const column = new Map<string, number>();
  const visit = (id: string, path: string[]): number => {
    const known = column.get(id);
    if (known !== undefined) return known;
    const users = arrows.filter((a) => a.provider === id && a.user !== id && !path.includes(a.user)).map((a) => visit(a.user, [...path, id]));
    const c = users.length === 0 ? 0 : Math.max(...users) + 1;
    column.set(id, c);
    return c;
  };
  for (const b of boxes) visit(b.id, []);
  // A box that nobody uses stands directly beside what it uses.
  for (const { id } of boxes) {
    const uses = arrows.filter((a) => a.user === id);
    if (uses.length > 0 && !arrows.some((a) => a.provider === id)) column.set(id, Math.max(0, Math.min(...uses.map((a) => column.get(a.provider)!)) - 1));
  }
  return column;
};

const bend = ([x1, y1]: Point, [x2, y2]: Point): string => `C ${(x1 + x2) / 2} ${y1}, ${(x1 + x2) / 2} ${y2}, ${x2} ${y2}`;

/** Places boxes in columns, and draws a line for each arrow. The same input always gives the same picture. */
export const layout = (input: LayoutInput): Layout => {
  if (input.boxes.length === 0) return { width: 0, height: 0, crossings: 0, boxes: [], lines: [] };

  const boxes = input.boxes.map(({ id, rows }): Box => {
    const space = spaceFor(input.arrows.filter((a) => a.user === id).length);
    return { id, rows, isLane: false, x: 0, y: 0, height: Math.max(HEAD + rows.length * ROW, space), out: space / 2 };
  });
  const box = new Map(boxes.map((b) => [b.id, b]));
  const column = columnsOf(input);
  const columns: Node[][] = Array.from({ length: Math.max(...column.values()) + 1 }, () => []);
  for (const b of boxes) columns[column.get(b.id)!]!.push(b);

  // A long line gets a free lane in each column that it crosses.
  const segments: Segment[] = [];
  const arrows = input.arrows.map((a): Arrow => {
    const via: Lane[] = [];
    let from: Node = box.get(a.user)!;
    for (let c = column.get(a.user)! + 1; c < column.get(a.provider)!; c += 1) {
      const lane: Lane = { isLane: true, x: 0, y: 0, height: LANE };
      columns[c]!.push(lane);
      via.push(lane);
      segments.push([from, lane, null]);
      from = lane;
    }
    segments.push([from, box.get(a.provider)!, a.row]);
    return { ...a, via, start: [0, 0] };
  });

  // No node ever changes its column.
  const columnOf = new Map(columns.flatMap((c, i) => c.map((n): [Node, number] => [n, i])));
  const segmentColumns = segments.map(([a]) => columnOf.get(a)!);
  const into = new Map([...columnOf.keys()].map((n): [Node, Segment[]] => [n, segments.filter((s) => s[1] === n)]));
  const out = new Map([...columnOf.keys()].map((n): [Node, Segment[]] => [n, segments.filter((s) => s[0] === n)]));

  const crossings = (): number => {
    const place = new Map(columns.flatMap((c) => c.map((n, i): [Node, number] => [n, i])));
    const ends = segments.map(([a, b, row], i) => ({ c: segmentColumns[i]!, a: place.get(a)!, b: place.get(b)! + rowOf(b, row) / (b.height + 1) }));
    let count = 0;
    for (let i = 0; i < ends.length; i += 1) {
      for (let j = i + 1; j < ends.length; j += 1) {
        const [one, two] = [ends[i]!, ends[j]!];
        if (one.c === two.c && (one.a - two.a) * (one.b - two.b) < 0) count += 1;
      }
    }
    return count;
  };

  type Wish = { y: number; weight: number };
  /** Moves the nodes of a column as near as possible to their wishes, and keeps the order and the space between them. */
  const settle = (nodes: Node[], wish: (n: Node) => Wish): void => {
    const blocks: { sum: number; weight: number; items: [Node, number][] }[] = [];
    const mean = (b: { sum: number; weight: number }): number => b.sum / b.weight;
    let offset = 0;
    for (const n of nodes) {
      const { y, weight } = wish(n);
      blocks.push({ sum: (y - offset) * weight, weight, items: [[n, offset]] });
      offset += n.height + SPACE;
      while (blocks.length > 1 && mean(blocks.at(-2)!) > mean(blocks.at(-1)!)) {
        const last = blocks.pop()!;
        const before = blocks.at(-1)!;
        before.sum += last.sum;
        before.weight += last.weight;
        before.items.push(...last.items);
      }
    }
    for (const b of blocks) for (const [n, o] of b.items) n.y = mean(b) + o;
  };
  const wishOf = (n: Node, pulls: number[]): Wish =>
    (pulls.length === 0 ? { y: n.y, weight: 0.1 } : { y: pulls.reduce((s, p) => s + p, 0) / pulls.length, weight: n.isLane ? 3 : pulls.length });

  /** Gives each node its height in the picture, for the order of the columns now. */
  const place = (): void => {
    for (const c of columns) {
      let y = 0;
      for (const n of c) {
        n.y = y;
        y += n.height + SPACE;
      }
    }
    for (let round = 0; round < 14; round += 1) {
      for (const c of columns) settle(c, (n) => wishOf(n, into.get(n)!.map(([a, , row]) => a.y + outOf(a) - rowOf(n, row))));
      for (const c of [...columns].reverse()) settle(c, (n) => wishOf(n, out.get(n)!.map(([, b, row]) => b.y + rowOf(b, row) - outOf(n))));
    }
  };
  const length = (): number => segments.reduce((s, [a, b, row]) => s + Math.abs(a.y + outOf(a) - b.y - rowOf(b, row)), 0);
  /** Fewer crossings are better, then shorter lines. */
  const score = (): number => {
    place();
    return crossings() * 400 + length();
  };

  let tries = 0;
  const attempt = (): number => { tries += 1; return score(); };
  const neighbours = (n: Node, side: 0 | 1): Node[] => (side === 0 ? into : out).get(n)!.map((s) => s[side]);
  /** Sorts a column by the mean place of its neighbours on one side. */
  const sortBy = (i: number, side: 0 | 1): void => {
    const at = new Map(columns.flatMap((c) => c.map((n, k): [Node, number] => [n, k])));
    const wish = new Map(columns[i]!.map((n): [Node, number] => {
      const near = neighbours(n, side).map((m) => at.get(m)!);
      return [n, near.length === 0 ? at.get(n)! : near.reduce((a, b) => a + b, 0) / near.length];
    }));
    columns[i] = [...columns[i]!].sort((a, b) => wish.get(a)! - wish.get(b)!);
  };
  let best = attempt();
  let kept = columns.map((c) => [...c]);
  const keepIfBetter = (): boolean => {
    const s = attempt();
    if (s >= best - 0.5) return false;
    [best, kept] = [s, columns.map((c) => [...c])];
    return true;
  };
  const restore = (): void => kept.forEach((c, i) => { columns[i] = [...c]; });

  for (let sweep = 0; sweep < 6; sweep += 1) {
    for (let i = 1; i < columns.length; i += 1) sortBy(i, 0);
    for (let i = columns.length - 2; i >= 0; i -= 1) sortBy(i, 1);
    keepIfBetter();
  }
  restore();
  // Tries other orders of each column until none is better, or until the tries are used up.
  for (let better = true; better && tries < MAX_TRIES;) {
    better = false;
    for (let i = 0; i < columns.length; i += 1) {
      for (const order of columns[i]!.length <= 4 ? permutations(columns[i]!) : swaps(columns[i]!)) {
        if (tries >= MAX_TRIES) break;
        columns[i] = order;
        if (keepIfBetter()) better = true;
      }
      restore();
    }
  }
  place();

  const top = Math.min(...columns.flat().map((n) => n.y));
  columns.forEach((c, i) => {
    for (const n of c) {
      n.x = i * (WIDTH + GAP);
      n.y -= top;
    }
  });

  // The lines that leave a box start one below the other, in the order of where they go.
  for (const b of boxes) {
    const leaving = arrows.filter((a) => a.user === b.id).map((a) => {
      const next = a.via[0] ?? box.get(a.provider)!;
      return { a, y: next.y + rowOf(next, a.row) };
    }).sort((one, two) => one.y - two.y);
    leaving.forEach(({ a }, i) => { a.start = [b.x + WIDTH, b.y + b.out + (i - (leaving.length - 1) / 2) * BETWEEN]; });
  }

  return {
    width: columns.length * (WIDTH + GAP) - GAP,
    height: Math.max(...columns.flat().map((n) => n.y + n.height)),
    crossings: crossings(),
    boxes: boxes.map((b) => ({ id: b.id, x: b.x, y: b.y, width: WIDTH, height: b.height, rows: b.rows.map((id) => ({ id, y: b.y + rowOf(b, id) })) })),
    lines: arrows.map(({ user, provider, row, via, start }) => {
      const target = box.get(provider)!;
      const end: Point = [target.x - 1, target.y + rowOf(target, row)];
      let at = start;
      let path = `M ${at[0]} ${at[1]}`;
      for (const lane of via) {
        const y = lane.y + lane.height / 2;
        path += ` ${bend(at, [lane.x, y])} L ${lane.x + WIDTH} ${y}`;
        at = [lane.x + WIDTH, y];
      }
      return { user, provider, row, path: `${path} ${bend(at, [end[0] - 8, end[1]])}`, head: `M ${end[0]} ${end[1]} l -9 -5 v 10 z`, end };
    }),
  };
};
