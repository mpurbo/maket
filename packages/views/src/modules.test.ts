import assert from "node:assert/strict";
import { test } from "node:test";
import { ModulesViewSchema } from "@maket/contracts";
import type { Description, PartPage } from "@maket/contracts";
import { contract, notes, part } from "./fixture.ts";
import { modules } from "./modules.ts";

const module = (id: string, uses: string[], parent = "app"): PartPage => ({ ...part(id, parent), uses });
const system = (...parts: PartPage[]): Description => ({ ...notes, parts: [part("app"), ...parts], contracts: [] });

test("a module that nearly all others use is named, and not drawn", () => {
  const view = modules(system(module("contracts", []), module("a", ["contracts", "b"]), module("b", ["contracts"]), module("c", ["contracts", "b"]), module("d", ["contracts"]), module("e", ["contracts", "a"])), "app")!;
  assert.deepEqual(view.boxes.map((b) => [b.title, b.to]), ["a", "b", "c", "d", "e"].map((id) => [`The ${id}`, `#/part/${id}`]));
  assert.deepEqual([view.note, view.lines.length], ["Nearly every module also uses: The contracts.", 3]);
  assert.deepEqual(ModulesViewSchema.parse(view), view);
});

test("with few modules, all are drawn", () => {
  const view = modules(system(module("contracts", []), module("a", ["contracts"]), module("b", ["contracts"])), "app")!;
  assert.deepEqual([view.boxes.length, view.lines.length, view.note], [3, 2, null]);
});

test("a use of something inside a module, and a contract between modules, count for the modules", () => {
  const d = system(module("a", ["deep"]), module("b", []), module("deep", ["a"], "b"));
  const uses = modules(d, "app")!;
  assert.deepEqual([uses.boxes.length, uses.lines.length], [2, 2]);
  const joined = modules({ ...system(module("a", []), module("b", [])), contracts: [contract({ producer: "b", consumers: ["a"] })] }, "app")!;
  assert.equal(joined.lines.length, 1);
});

test("a part without modules has no picture", () => {
  assert.deepEqual([modules(notes, "cli"), modules(notes, "nothing")], [null, null]);
});
