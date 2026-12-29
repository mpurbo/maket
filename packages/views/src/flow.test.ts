import assert from "node:assert/strict";
import { test } from "node:test";
import { FlowViewSchema } from "@maket/contracts";
import type { FlowStep, FlowView, Steps } from "@maket/contracts";
import { buildTask } from "./fixture.ts";
import { flow } from "./flow.ts";

type Flow = Extract<Steps, { diagram: "flow" }>;
const flowOf = (...list: FlowStep[]): Flow => ({ diagram: "flow", list });
const view = flow(buildTask, null);

test("the main way is one column, and what happens otherwise is beside it", () => {
  const at = Object.fromEntries(view.boxes.map((b) => [b.id, [b.x > 200 ? 1 : 0, b.y / 92]]));
  assert.deepEqual(at, { write: [0, 0], run: [0, 1], proven: [0, 2], risk: [0, 3], review: [0, 4], both: [0, 5], merge: [0, 6], green: [0, 7], done: [0, 8], third: [1, 5], failed: [1, 6] });
});

test("each way of a question has its word, and each end its look", () => {
  assert.deepEqual(view.lines.filter((l) => l.from === "third").map((l) => [l.to, l.label]), [["failed", "Yes"], ["write", "No"]]);
  assert.deepEqual(view.lines.filter((l) => l.from === "write").map((l) => [l.to, l.label]), [["run", null]]);
  assert.deepEqual(["write", "proven", "done", "failed"].map((id) => view.boxes.find((b) => b.id === id)!.look), ["step", "question", "complete", "failed"]);
  assert.deepEqual(FlowViewSchema.parse(view), view);
});

type Rect = { x: number; y: number; width: number; height: number };
const [WORD, LINE] = [34, 18];
const meet = (a: Rect, b: Rect, by = 0): boolean => a.x + by < b.x + b.width && b.x + by < a.x + a.width && a.y + by < b.y + b.height && b.y + by < a.y + a.height;

/** The straight pieces of a path with M, H and V. */
const piecesOf = (path: string): Rect[] => {
  let [x, y] = [0, 0];
  return [...path.matchAll(/([MHV]) (-?[\d.]+)(?: (-?[\d.]+))?/g)].flatMap(([, kind, first, second]) => {
    const [fromX, fromY] = [x, y];
    if (kind === "M") [x, y] = [Number(first), Number(second)];
    else if (kind === "H") x = Number(first);
    else y = Number(first);
    return kind === "M" ? [] : [{ x: Math.min(x, fromX), y: Math.min(y, fromY), width: Math.abs(x - fromX), height: Math.abs(y - fromY) }];
  });
};

/** What is wrong with the picture, in words. */
const faultsOf = (v: FlowView): string[] => {
  const labels = v.lines.flatMap((l) => (l.label === null ? [] : [{ name: `${l.label} of ${l.from}`, x: l.x, y: l.y, width: WORD, height: LINE }]));
  const pieces = v.lines.flatMap((l) => piecesOf(l.path).map((p) => ({ ...p, l })));
  const isInside = (r: Rect): boolean => r.x >= 0 && r.y >= 0 && r.x + r.width <= v.width && r.y + r.height <= v.height;
  return [
    ...v.boxes.flatMap((a, i) => v.boxes.slice(i + 1).filter((b) => meet(a, b)).map((b) => `${a.id} on ${b.id}`)),
    // A line touches the round side of a question a little further inside.
    ...pieces.flatMap((p) => v.boxes.filter((b) => meet({ ...p, width: p.width + 0.1, height: p.height + 0.1 }, { x: b.x + 7, y: b.y + 1, width: b.width - 14, height: b.height - 2 })).map((b) => `${p.l.from} to ${p.l.to} through ${b.id}`)),
    ...labels.flatMap((a, i) => [...v.boxes.filter((b) => meet(a, b)).map((b) => `${a.name} on ${b.id}`), ...labels.slice(i + 1).filter((b) => meet(a, b)).map((b) => `${a.name} on ${b.name}`)]),
    ...[...v.boxes, ...labels, ...pieces].filter((r) => !isInside(r)).map((r) => `outside: ${JSON.stringify(r)}`),
    // Lines to different targets may cross, but they never lie on each other.
    ...pieces.flatMap((a, i) => pieces.slice(i + 1).filter((b) => a.l.to !== b.l.to && (a.width === 0) === (b.width === 0)
      && Math.abs(a.width === 0 ? a.x - b.x : a.y - b.y) < 1
      && (a.width === 0 ? Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) : Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) > 1)
      .map((b) => `${a.l.from} to ${a.l.to} lies on ${b.l.from} to ${b.l.to}`)),
  ];
};

/** A generator of numbers from 0 to 1 that always gives the same ones for a seed. */
const numbersFrom = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

const randomFlow = (seed: number): Flow => {
  const next = numbersFrom(seed);
  for (let i = 0; i < 5; i += 1) next();
  const size = 2 + Math.floor(next() * 12);
  const any = (): string => `s${Math.floor(next() * size)}`;
  return flowOf(...Array.from({ length: size }, (_, i): FlowStep => {
    const step = { id: `s${i}`, text: `Step ${i}` };
    const kind = next();
    if (i === size - 1 || kind < 0.12) return { ...step, end: next() < 0.5 ? "complete" : "failed" };
    if (kind < 0.55) return { ...step, no: any(), ...(next() < 0.3 ? { yes: any() } : {}) };
    return kind < 0.7 ? { ...step, next: any() } : step;
  }));
};

test("no line runs through a box, no label stands on a box, and everything is inside the picture", () => {
  assert.deepEqual(faultsOf(view), []);
  const twoSides = flowOf(
    { id: "a", text: "A?", no: "x" }, { id: "b", text: "B?", no: "y" }, { id: "end", text: "End", end: "complete" },
    { id: "x", text: "X" }, { id: "x2", text: "X2", next: "a" }, { id: "y", text: "Y" }, { id: "y2", text: "Y2", end: "failed" },
  );
  const two = flow(twoSides, null);
  assert.deepEqual(faultsOf(two), []);
  assert.deepEqual(["x", "x2", "y", "y2"].map((id) => two.boxes.find((b) => b.id === id)!.y / 92), [0, 1, 2, 3]);
  for (let seed = 1; seed <= 200; seed += 1) {
    const steps = randomFlow(seed);
    const drawn = flow(steps, null);
    assert.deepEqual(faultsOf(drawn), [], `seed ${seed}: ${JSON.stringify(steps.list)}`);
    assert.equal(drawn.boxes.length, steps.list.length);
  }
});

test("a flow of two steps has one column", () => {
  const { width, height, boxes, lines } = flow(flowOf({ id: "a", text: "A" }, { id: "b", text: "B", end: "complete" }), null);
  assert.deepEqual([width, height, boxes.map((b) => [b.x, b.y, b.width, b.height]), lines.length], [330, 150, [[0, 0, 330, 58], [0, 92, 330, 58]], 1]);
});

test("the old text of a changed step and the removed steps stand below the picture", () => {
  const before = flowOf({ id: "a", text: "A" }, { id: "b", text: "B" }, { id: "c", text: "C", end: "complete" });
  const now = flowOf({ id: "a", text: "Better" }, { id: "n", text: "New" }, { id: "c", text: "C", end: "complete" });
  const v = flow(now, before);
  assert.deepEqual(v.boxes.map((b) => [b.id, b.mark]), [["a", "Changed"], ["n", "New"], ["c", null]]);
  assert.deepEqual(v.earlier, [{ mark: "Changed", text: "Better", before: "A" }, { mark: "Removed", text: "B", before: "" }]);
});

test("steps that can't be drawn give no error", () => {
  assert.deepEqual(flow(flowOf(), null).boxes, []);
  const v = flow(flowOf({ id: "a", text: "A", no: "nothing" }, { id: "a", text: "A again" }, { id: "c", text: "C" }), null);
  assert.deepEqual([v.boxes.map((b) => b.id), v.lines.map((l) => [l.from, l.to])], [["a", "c"], [["a", "c"]]]);
});
