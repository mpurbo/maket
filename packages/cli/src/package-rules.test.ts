import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { PACKAGE_RULES } from "@maket/contracts";

const root = mkdtempSync(join(tmpdir(), "maket-packages-"));
after(() => rmSync(root, { recursive: true, force: true }));

/** Installs a project whose own script writes a file, and says whether the script ran. Nothing is downloaded. */
const scriptRuns = (program: string, rules: Record<string, string>): boolean => {
  const dir = mkdtempSync(join(root, "p-"));
  mkdirSync(join(dir, "home"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "p", version: "1.0.0", scripts: { postinstall: "echo ran > ran.txt" } }));
  const env = { PATH: process.env["PATH"], HOME: join(dir, "home"), ...rules };
  execFileSync(program, ["install", "--offline"], { cwd: dir, env, stdio: "ignore" });
  return existsSync(join(dir, "ran.txt"));
};

// Newer versions of pnpm no longer read the variables of npm.
for (const program of ["npm", "pnpm"]) {
  test(`${program} runs no script of a package with the rules`, () => {
    assert.deepEqual([scriptRuns(program, {}), scriptRuns(program, PACKAGE_RULES)], [true, false]);
  });
}
