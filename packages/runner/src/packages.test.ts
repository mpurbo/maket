import assert from "node:assert/strict";
import { test } from "node:test";
import { fromElsewhere, newPackages } from "./packages.ts";

const FILE = "cli/package.json";
const page = (o: object): string => JSON.stringify(o);
const before = page({ dependencies: { zod: "^4.0.0" } });

test("a package is new when its name was in no list before", () => {
  const after = page({ dependencies: { zod: "^4.0.0", yaml: "2.8.0" }, devDependencies: { "fast-check": "^4" }, optionalDependencies: { fsevents: "2" } });
  assert.deepEqual(newPackages(before, after, FILE), [
    { name: "yaml", version: "2.8.0", file: FILE }, { name: "fast-check", version: "^4", file: FILE }, { name: "fsevents", version: "2", file: FILE },
  ]);
});

// what changed -> the names of the new packages
const rows: [string, string | null, string, string[]][] = [
  ["another version", before, page({ dependencies: { zod: "^4.1.0" } }), []],
  ["another list", before, page({ devDependencies: { zod: "^4.0.0" } }), []],
  ["no file before", null, before, ["zod"]],
  ["two lists at once", null, page({ dependencies: { zod: "4" }, devDependencies: { zod: "4" } }), ["zod"]],
  ["packages of the project itself", null, page({ dependencies: { a: "workspace:*", b: "file:../b", c: "link:../c" } }), []],
  ["a broken file", null, "{ no", []],
  ["a broken file before", "{ no", before, ["zod"]],
  ["a file without an object", null, "null", []],
  ["lists of another form", null, page({ dependencies: ["zod"], devDependencies: "zod", optionalDependencies: { zod: 4 } }), []],
];
for (const [what, first, second, names] of rows) {
  test(`new packages: ${what}`, () => assert.deepEqual(newPackages(first, second, FILE).map((p) => p.name), names));
}

test("a version that is an address or a git repository is a problem, also for a package that was there before", () => {
  const elsewhere = ["https://example.com/a.tgz", "http://example.com/a.tgz", "git+ssh://git@example.com/a.git", "git://example.com/a.git", "github:owner/a", "owner/a", "owner/a#main", "git@example.com:owner/a.git"];
  for (const version of elsewhere) {
    assert.deepEqual(fromElsewhere(before, page({ dependencies: { zod: version } }), FILE), [{ where: FILE, what: "The package zod does not come from the registry." }], version);
  }
  const fromRegistry = ["^4", "4.0.0 - 5", ">=1 <2 || 3", "latest", "*", "", "npm:other@4", "npm:@scope/other@4", "workspace:*", "file:../a", "link:../a", "catalog:"];
  for (const version of fromRegistry) assert.deepEqual(fromElsewhere(null, page({ dependencies: { zod: version } }), FILE), [], version);
});

test("an address that was there before the task is not a problem of the task", () => {
  const old = page({ dependencies: { zod: "github:owner/zod" } });
  assert.deepEqual(fromElsewhere(old, old, FILE), []);
});
