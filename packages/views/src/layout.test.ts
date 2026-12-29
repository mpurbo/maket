import assert from "node:assert/strict";
import { test } from "node:test";
import { layout } from "./layout.ts";
import type { Layout, LayoutInput } from "./layout.ts";

/** Each contract is [id, provider, users]. A provider without a box in `parts` is an external system. */
const system = (parts: string[], contracts: [string, string, string[]][]): LayoutInput => ({
  boxes: [
    ...parts.map((id) => ({ id, rows: contracts.filter((c) => c[1] === id).map((c) => c[0]) })),
    ...contracts.filter((c) => !parts.includes(c[1])).map((c) => ({ id: c[1], rows: [] })),
  ],
  arrows: contracts.flatMap(([id, provider, users]) => users.map((user) => ({ user, provider, row: parts.includes(provider) ? id : null }))),
});

const notes = system(["cli", "service"], [["notes-api", "service", ["cli"]]]);

const rental = system(["rider", "staff", "reports", "rental", "billing", "station", "messages", "locks"], [
  ["rental-api", "rental", ["rider", "staff"]],
  ["rental-events", "rental", ["reports"]],
  ["report-api", "reports", ["staff"]],
  ["station-api", "station", ["rental", "staff"]],
  ["lock-api", "locks", ["station"]],
  ["billing-api", "billing", ["rental"]],
  ["invoice-events", "billing", ["reports"]],
  ["message-api", "messages", ["rental"]],
  ["payment-api", "external payment", ["billing"]],
  ["sms-api", "external sms", ["messages"]],
]);

const sizes = [3, 6, 12, 6, 3];
const large = system(
  sizes.flatMap((n, c) => Array.from({ length: n }, (_, k) => `p${c}-${k}`)),
  sizes.slice(1).flatMap((n, i) => Array.from({ length: n }, (_, k): [string, string, string[]] => {
    const before = sizes[i]!;
    const users = [(7 * k) % before, ...(k % 3 === 0 ? [(5 * k + 1) % before] : [])];
    return [`c${i + 1}-${k}`, `p${i + 1}-${k}`, [...new Set(users)].map((u) => `p${i}-${u}`)];
  })),
);

const circle = system(["a", "b", "c"], [["b-api", "b", ["a"]], ["c-api", "c", ["b"]], ["a-api", "a", ["c"]]]);

const overlaps = (l: Layout): string[] => l.boxes.flatMap((a, i) => l.boxes.slice(i + 1)
  .filter((b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height)
  .map((b) => `${a.id} and ${b.id}`));

test("no two boxes overlap, and every arrow ends at its row", () => {
  for (const [name, i] of Object.entries({ notes, rental, large, circle })) {
    const l = layout(i);
    assert.deepEqual(overlaps(l), [], name);
    for (const line of l.lines) {
      const box = l.boxes.find((b) => b.id === line.provider)!;
      const y = line.row === null ? box.y + box.height / 2 : box.rows.find((r) => r.id === line.row)!.y;
      assert.ok(Math.abs(line.end[0] - box.x) <= 2 && Math.abs(line.end[1] - y) < 0.01, `${name}: ${line.user} to ${line.provider}`);
    }
    assert.equal(l.lines.length, i.arrows.length);
  }
});

test("every box and every row is inside the picture, and in the order of the input", () => {
  for (const i of [notes, rental, large, circle]) {
    const l = layout(i);
    assert.deepEqual(l.boxes.map((b) => [b.id, b.rows.map((r) => r.id)]), i.boxes.map((b) => [b.id, b.rows]));
    for (const b of l.boxes) {
      assert.ok(b.x >= 0 && b.y >= -0.01 && b.x + b.width <= l.width && b.y + b.height <= l.height + 0.01, b.id);
      assert.ok(b.rows.every((r) => r.y > b.y && r.y < b.y + b.height), b.id);
    }
  }
});

test("users stand to the left of what they use", () => {
  for (const i of [notes, rental]) {
    const l = layout(i);
    const x = (id: string): number => l.boxes.find((b) => b.id === id)!.x;
    for (const line of l.lines) assert.ok(x(line.user) < x(line.provider), `${line.user} to ${line.provider}`);
  }
});

test("8 parts with 10 contracts have at most one crossing", () => assert.ok(layout(rental).crossings <= 1));

test("30 parts, 12 of them in one column, are placed in less than half a second", () => {
  const from = performance.now();
  layout(large);
  assert.ok(performance.now() - from < 500);
});

test("the same input gives the same picture, and an empty system gives an empty one", () => {
  assert.deepEqual(layout(rental), layout(rental));
  assert.deepEqual(layout({ boxes: [], arrows: [] }), { width: 0, height: 0, crossings: 0, boxes: [], lines: [] });
});

test("a box is high enough for the lines that leave it", () => {
  const providers = Array.from({ length: 11 }, (_, i) => `p${i}`);
  const l = layout(system(["a", ...providers], providers.map((p): [string, string, string[]] => [`${p}-api`, p, ["a"]])));
  const box = l.boxes.find((b) => b.id === "a")!;
  assert.equal(box.height, 142);
  const starts = l.lines.map((line) => Number(/^M \S+ (\S+)/.exec(line.path)![1])).sort((a, b) => a - b);
  assert.ok(starts[0]! >= box.y + 8 && starts.at(-1)! <= box.y + box.height - 8, `${starts} in ${box.y} to ${box.y + box.height}`);
  assert.ok(starts.every((y, i) => i === 0 || Math.abs(y - starts[i - 1]! - 12) < 0.01));
  assert.deepEqual(overlaps(l), []);
});

test("a box with 4 lines keeps its height of 58", () => {
  const providers = ["p", "q", "r", "s"];
  const l = layout(system(["a", ...providers], providers.map((p): [string, string, string[]] => [`${p}-api`, p, ["a"]])));
  assert.equal(l.boxes.find((b) => b.id === "a")!.height, 58);
});
