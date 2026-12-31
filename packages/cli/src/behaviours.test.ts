import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parseDescription } from "@maket/description";

const ROOT = join(import.meta.dirname, "../../..");

const filesIn = (folder: string, pattern: RegExp): string[] =>
  readdirSync(join(ROOT, folder), { recursive: true, encoding: "utf8" })
    .filter((file) => pattern.test(file) && !file.split("/").includes("node_modules"))
    .map((file) => join(folder, file));

const read = (file: string): string => readFileSync(join(ROOT, file), "utf8");

const idsOfMaket = (): string[] => {
  const folder = "maket/description/";
  const files = Object.fromEntries(filesIn(folder, /\.(md|json|yaml)$/).map((file) => [file.slice(folder.length), read(file)]));
  const d = parseDescription(files);
  assert.ok(d.ok, JSON.stringify(d));
  return d.value.features.flatMap((f) => f.behaviours.map((b) => b.id));
};

/** The first text of each call of `test`, which is its name. */
const namesOfTests = (): string[] =>
  ["packages", "adapters"].flatMap((folder) => filesIn(folder, /\.test\.(ts|js)$/))
    .flatMap((file) => [...read(file).matchAll(/^\s*(?:for .*)?\btest\((["'`])(.*?)\1/gm)].map((m) => m[2]!));

test("each behaviour of Maket names a test that exists", () => {
  const [ids, names] = [idsOfMaket(), namesOfTests()];
  assert.ok(ids.length >= 15, `${ids.length} behaviours`);
  assert.deepEqual(ids.filter((id) => !names.some((name) => name.includes(`[${id}]`))), []);
});

test("each test that names a behaviour of Maket names one that exists", () => {
  const ids = idsOfMaket();
  const named = namesOfTests().flatMap((name) => [...name.matchAll(/\[((?:request\.|guide\/)[^\]]+)\]/g)].map((m) => m[1]!));
  assert.deepEqual(named.filter((id) => !ids.includes(id)), []);
});
