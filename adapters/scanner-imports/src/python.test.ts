import assert from "node:assert/strict";
import { test } from "node:test";
import type { Files } from "@maket/contracts";
import { folder, part } from "./fixture.ts";
import { createScanner } from "./index.ts";

const parts = [part("store", ["store/**"]), part("cli", ["cli/**"])];
const base: Files = { "store/__init__.py": "", "store/notes.py": "", "store/shelves/high.py": "" };
const importsIn = async (t: Parameters<typeof folder>[0], files: Files, owners = parts): Promise<string[]> =>
  (await createScanner().scan(folder(t, files), owners)).imports.map((i) => i.to);

test("the imports of Python are read, and text that looks like one is not", async (t) => {
  const python: [string, string[]][] = [
    ["import store.notes", ["store"]], ["import os, store as s", ["store"]], ["from store import (\n  notes,\n  add,\n)", ["store"]],
    ["from ..store import notes", ["store"]], ["def f():\n    from store import notes", ["store"]], ['"""\nimport store\n"""', []], ["# import store", []], ["import requests", []],
    ["import os; import store", ["store"]], ["if TYPE_CHECKING: from store import notes", ["store"]], ["import os, \\\n  store", ["store"]],
    ["from store import (  # the notes\n  notes  # )\n)", ["store"]], ["from store.shelves.high import top", ["store"]], ["import store.shelves", ["store"]],
    ["from .. import store", ["store"]], ["from store import *", ["store"]], ["t = 'it is \\' # \"\"\" '\nimport store", ["store"]], ["t = r'''\nimport store\n'''", []],
    ["t = f'{a}' \"#\"\nimport store", ["store"]], ["from . import store", []], ["from ...store import notes", []], ["import storehouse", []], ["important = 1\nreimport = store", []],
  ];
  for (const [source, expected] of python) {
    const { imports, notChecked } = await createScanner().scan(folder(t, { ...base, "cli/main.py": `${source}\n` }), parts);
    assert.deepEqual([imports.map((i) => i.to), notChecked], [expected, []], source);
  }
});

test("a package below src is found", async (t) => {
  const owners = [part("store", ["backend/src/store/**"]), part("api", ["backend/src/api/**", "backend/tests/**"])];
  const files: Files = { "backend/src/store/notes.py": "", "backend/src/api/main.py": "from store.notes import add\n", "backend/tests/test_api.py": "import store\n" };
  assert.deepEqual(await importsIn(t, files, owners), ["store", "store"]);
});

test("the nearest folder counts, and a folder without code does not", async (t) => {
  const files: Files = { ...base, "cli/main.py": "import store\nimport store.notes\n" };
  assert.deepEqual(await importsIn(t, { ...files, "cli/store/notes.py": "", "cli/store/__init__.py": "" }), []);
  assert.deepEqual(await importsIn(t, { ...files, "cli/store/data.json": "{}" }), ["store"]);
});

test("a name that is a module of its own counts, and not the package around it", async (t) => {
  const owners = [...parts, part("notes", ["store/notes.py"])];
  assert.deepEqual(await importsIn(t, { ...base, "cli/main.py": "from store import notes\n" }, owners), ["notes"]);
  assert.deepEqual(await importsIn(t, { ...base, "cli/main.py": "from store import add\n" }, owners), ["store"]);
});
