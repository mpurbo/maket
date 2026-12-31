import assert from "node:assert/strict";
import { test } from "node:test";
import type { Effect } from "@maket/contracts";
import { createLive } from "./live.ts";

const effect = (id: string): Effect => ({ id, kind: "merge-task", task: "a" });
const at = (second: number): string => new Date(Date.UTC(2026, 11, 27, 10, 0, second)).toISOString();

test("the last 10 reports are kept", () => {
  const live = createLive(() => {});
  live.begin(effect("a"), at(0));
  for (let i = 1; i <= 12; i += 1) live.report("a", `Report ${i}`, at(i));
  const [work] = live.all();
  assert.deepEqual([work?.effect.id, work?.since, work?.reports.length, work?.reports[0], work?.reports.at(-1)], ["a", at(0), 10, { at: at(3), text: "Report 3" }, { at: at(12), text: "Report 12" }]);
});

test("a report for work that has ended is ignored", () => {
  let changes = 0;
  const live = createLive(() => { changes += 1; });
  live.begin(effect("a"), at(0));
  live.begin(effect("b"), at(1));
  live.end("a");
  live.report("a", "Late", at(2));
  live.end("a");
  assert.deepEqual(live.all(), [{ effect: effect("b"), since: at(1), reports: [] }]);
  assert.equal(changes, 3);
});

test("what was given out does not change afterwards", () => {
  const live = createLive(() => {});
  live.begin(effect("a"), at(0));
  const before = live.all();
  live.report("a", "Later", at(1));
  assert.deepEqual(before, [{ effect: effect("a"), since: at(0), reports: [] }]);
});
