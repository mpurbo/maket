import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";
import type { Files, PartPage } from "@maket/contracts";

// Test helper: a folder with files, and the parts that own them.

export const part = (id: string, paths: string[]): PartPage =>
  ({ id, title: id, parent: null, stack: "", paths, tests: [], uses: [], commands: { test: "true", check: null }, rules: [], body: "" });

export const folder = (t: TestContext, files: Files): string => {
  const dir = mkdtempSync(join(tmpdir(), "maket-scan-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
};
