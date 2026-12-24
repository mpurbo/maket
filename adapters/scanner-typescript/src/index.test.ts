import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import type { Files, PartPage } from "@maket/contracts";
import { createTypeScriptScanner, importsOf } from "@maket/scanner-typescript";

const part = (id: string, paths: string[]): PartPage =>
  ({ id, title: id, parent: null, stack: "TypeScript", paths, tests: [], uses: [], commands: { test: "true", check: null }, rules: [], body: "" });

const parts = [part("service", ["service/**"]), part("cli", ["cli/**"]), part("docs", ["docs/**"])];

const folder = (t: TestContext, files: Files): string => {
  const dir = mkdtempSync(join(tmpdir(), "maket-scan-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
};

const base: Files = {
  "service/package.json": `{ "name": "@notes/service" }`,
  "service/src/store.ts": `export const store = 1;`,
  "docs/readme.md": "# Notes",
};
const cliToService = [{ file: "cli/src/main.ts", from: "cli", to: "service" }];

test("imports are read from TypeScript, and text that looks like an import is not", () => {
  const source = `import { a } from "@x/a";\nimport type { T } from "../b/t.ts";\nexport { z } from "./z.ts";\nconst m = await import("node:fs");\nconst s = "import q from 'no'"; // import r from "no"`;
  assert.deepEqual(importsOf(source), ["@x/a", "../b/t.ts", "./z.ts", "node:fs"]);
});

test("a dynamic import whose name is computed is left out", () => {
  assert.deepEqual(importsOf("import(name); import(`./x/${name}.ts`); import.meta.url;"), []);
});

test("a relative import into another part is reported, and a part without code is listed as not checked", async (t) => {
  const dir = folder(t, { ...base, "cli/src/main.ts": `import { store } from "../../service/src/store.ts";` });
  assert.deepEqual(await createTypeScriptScanner().scan(dir, parts), { imports: cliToService, notChecked: ["docs"] });
});

test("an import by the name of a workspace package gives the same result", async (t) => {
  for (const name of ["@notes/service", "@notes/service/src/store.ts"]) {
    const dir = folder(t, { ...base, "cli/src/main.ts": `import { store } from "${name}";` });
    assert.deepEqual(await createTypeScriptScanner().scan(dir, parts), { imports: cliToService, notChecked: ["docs"] });
  }
});

test("a workspace package is found when the part's paths do not include its package.json", async (t) => {
  const dir = folder(t, { ...base, "cli/src/main.ts": `import { store } from "@notes/service";` });
  const narrow = [part("service", ["service/src/**"]), part("cli", ["cli/**"])];
  assert.deepEqual((await createTypeScriptScanner().scan(dir, narrow)).imports, cliToService);
});

test("imports inside one part, of outside packages and from node_modules are not reported", async (t) => {
  const dir = folder(t, {
    ...base,
    "cli/src/main.ts": `import "./print.ts"; import "node:fs"; import "left-pad";`,
    "cli/src/print.ts": "",
    "cli/node_modules/x/index.js": `import "../../../service/src/store.ts";`,
  });
  assert.deepEqual((await createTypeScriptScanner().scan(dir, parts)).imports, []);
});

test("a file belongs to the part with the longest matching path, whatever way the import is written", async (t) => {
  const nested = [...parts, part("store", ["service/src/store.ts"])];
  for (const written of ["store.ts", "store.js", "store"]) {
    const dir = folder(t, { ...base, "cli/src/main.ts": `import "../../service/src/${written}";` });
    assert.deepEqual((await createTypeScriptScanner().scan(dir, nested)).imports, [{ file: "cli/src/main.ts", from: "cli", to: "store" }]);
  }
});

test("two imports from one file into one part are reported once", async (t) => {
  const dir = folder(t, { ...base, "service/src/api.ts": "", "cli/src/main.ts": `import "../../service/src/store.ts"; import "../../service/src/api.ts";` });
  assert.deepEqual((await createTypeScriptScanner().scan(dir, parts)).imports, cliToService);
});

test("a part with a file that can't be read as code is listed as not checked", async (t) => {
  const dir = folder(t, { ...base, "cli/src/main.ts": "const broken = `" });
  assert.deepEqual(await createTypeScriptScanner().scan(dir, parts), { imports: [], notChecked: ["cli", "docs"] });
});

test("a part whose files all belong to parts inside it counts as checked", async (t) => {
  const dir = folder(t, base);
  const nested = [part("service", ["service/**"]), part("store", ["service/src/**"])];
  assert.deepEqual((await createTypeScriptScanner().scan(dir, nested)).notChecked, []);
});
