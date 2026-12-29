import assert from "node:assert/strict";
import { test } from "node:test";
import type { FlowStep, SequenceStep, Steps } from "@maket/contracts";
import { compareSteps } from "./steps.ts";

const sequence = (...list: SequenceStep[]): Steps => ({ diagram: "sequence", outside: ["You"], list });
const flow = (...list: FlowStep[]): Steps => ({ diagram: "flow", list });
const titles: Record<string, string> = { cli: "Command line tool", service: "Notes service" };
const titleOf = (id: string): string => titles[id] ?? id;

const a = { id: "a", from: "You", to: "cli", text: "A" };
const b = { id: "b", from: "cli", to: "service", text: "B" };
const c = { id: "c", from: "service", to: "cli", text: "C" };
const again = { id: "again", back: "a", text: "Again" };
const [one, two, three, end] = [{ id: "one", text: "One" }, { id: "two", text: "Two" }, { id: "three", text: "Three" }, { id: "end", text: "End", end: "complete" as const }];
const changed = (before: string) => ({ mark: "Changed", before });
const isNew = { mark: "New", before: null };

const rows: [string, Steps | null, Steps, Record<string, object>, string[]][] = [
  ["nothing changes", sequence(a, b, c), sequence(a, b, c), {}, []],
  ["a new step in the middle", sequence(a, c), sequence(a, b, c), { b: isNew }, []],
  ["a new text", sequence(a, b), sequence(a, { ...b, text: "Better" }), { b: changed("B") }, []],
  ["another arrow", sequence(a, b), sequence(a, { ...b, to: "You" }), { b: changed("The arrow led from Command line tool to Notes service.") }, []],
  ["another text and another arrow", sequence(a, b), sequence(a, { ...b, to: "cli", text: "Better" }), { b: changed("B The arrow led from Command line tool to Notes service.") }, []],
  ["an arrow becomes a way back", sequence(a, b, c), sequence(a, b, { id: "c", back: "a", text: "C" }), { c: changed("The arrow led from Notes service to Command line tool.") }, []],
  ["back to another step", sequence(a, b, again), sequence(a, b, { ...again, back: "b" }), { again: changed("It went back to step 1.") }, []],
  ["two steps that changed places", sequence(a, b, c), sequence(b, a, c), { b: changed("This was step 2.") }, []],
  ["the last step comes first", sequence(a, b, c), sequence(c, a, b), { c: changed("This was step 3.") }, []],
  ["a way back changed its place", sequence(a, b, again, c), sequence(a, again, b, c), { again: changed("This came after step 2.") }, []],
  ["a removed step does not move the others", sequence(a, b, c), sequence(a, c), {}, ["B"]],
  ["a flow gets another target", flow(one, two, three, end), flow(one, { ...two, next: "end" }, three, end), { two: changed("It led to: Three") }, []],
  ["a question gets another no", flow({ ...one, no: "three" }, two, three, end), flow({ ...one, no: "end" }, two, three, end), { one: changed("“No” led to: Three") }, []],
  ["a step becomes a question", flow(one, two, three, end), flow({ ...one, no: "end" }, two, three, end), { one: changed("There was no “No”.") }, []],
  ["a question becomes a step", flow({ ...one, no: "end" }, two, end), flow(one, two, end), { one: changed("“No” led to: End") }, []],
  ["an end that goes on", flow(one, end), flow(one, { id: "end", text: "End", next: "one" }), { end: changed("It ended as complete.") }, []],
  ["a step that ends", flow(one, two, end), flow({ ...one, no: "two" }, end, { id: "two", text: "Two", end: "failed" }), { one: changed("There was no “No”."), two: changed("It led to: End"), end: changed("This was step 3.") }, []],
  ["the same target, now written down", flow(one, two, end), flow({ ...one, next: "two" }, two, end), {}, []],
  ["another kind of diagram", sequence(a, b), flow(one, end), {}, []],
  ["no earlier steps", null, sequence(a, b), {}, []],
];

for (const [name, before, now, marks, removed] of rows) {
  test(`steps: ${name}`, () => {
    const found = compareSteps(now, before, titleOf);
    assert.deepEqual(Object.fromEntries([...found.marks].filter(([, m]) => m.mark !== null)), marks);
    assert.deepEqual(found.removed, removed);
    assert.deepEqual([...found.marks.keys()], now.list.map((s) => s.id));
  });
}
