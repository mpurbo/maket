import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";

const ROOT = join(import.meta.dirname, "../../..");
const ADAPTER = "adapters/harness-claude-code/";
/** The start code connects the adapter, and the test helper holds the path of its test program. */
const ALLOWED = ["packages/cli/src/serve.ts", "packages/cli/src/project.ts", "packages/cli/package.json", relative(ROOT, import.meta.filename)];

/** The files of a folder and of the folders in it, without installed packages. */
const filesIn = (folder: string): string[] => readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) => {
  const path = `${folder}/${entry.name}`;
  if (entry.isDirectory()) return entry.name === "node_modules" ? [] : filesIn(path);
  return [path];
});

// This is test S7 of the design: with another harness, nothing outside its adapter changes.
test("only the adapter and the start code name the harness", () => {
  const files = ["packages", "adapters", "examples"].flatMap(filesIn).filter((file) => /\.(ts|js|html|css)$|\/package\.json$/.test(file));
  assert.ok(files.length > 100 && files.some((file) => file.startsWith(ADAPTER)));
  const found = files.filter((file) => !file.startsWith(ADAPTER) && !ALLOWED.includes(file)).flatMap((file) =>
    readFileSync(join(ROOT, file), "utf8").split("\n").flatMap((line, i) => (/claude|anthropic/i.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [])));
  assert.deepEqual(found, []);
});
