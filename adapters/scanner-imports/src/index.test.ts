import assert from "node:assert/strict";
import { test } from "node:test";
import { folder, part } from "./fixture.ts";
import { createScanner } from "./index.ts";

const parts = [part("app", ["app/**"]), part("store", ["store/**"])];

test("a part with Swift and Kotlin code is not checked, and its Swift imports are still listed", async (t) => {
  const dir = folder(t, {
    "store/Package.swift": "", "store/Sources/Store/Store.swift": "", "app/Package.swift": "", "app/Sources/App/Main.swift": "import Store\n", "app/android/Main.kt": "import store.Store\n",
  });
  assert.deepEqual(await createScanner().scan(dir, parts), { imports: [{ file: "app/Sources/App/Main.swift", from: "app", to: "store" }], notChecked: ["app"] });
});

test("files that Maket can't read as code, such as texts and pictures, change nothing", async (t) => {
  const dir = folder(t, { "app/main.py": "", "app/readme.md": "", "app/logo.png": "", "store/Dockerfile": "" });
  assert.deepEqual(await createScanner().scan(dir, parts), { imports: [], notChecked: ["store"] });
});

test("one part can use two languages", async (t) => {
  const dir = folder(t, { "store/index.ts": "", "store/notes.py": "", "app/a.ts": `import "../store/index.ts";`, "app/b.py": "import store.notes\n" });
  assert.deepEqual((await createScanner().scan(dir, parts)).imports.map((i) => i.file), ["app/a.ts", "app/b.py"]);
});

test("folders with built code and installed packages are left out", async (t) => {
  const built = [".build", ".derived", ".swiftpm", "DerivedData", "Pods", ".venv", "venv", "__pycache__", "node_modules"];
  const dir = folder(t, {
    "store/notes.py": "", "app/main.py": "", ...Object.fromEntries(built.flatMap((name) => [[`app/${name}/x.py`, "import store.notes\n"], [`app/${name}/y.kt`, ""]])),
  });
  assert.deepEqual(await createScanner().scan(dir, parts), { imports: [], notChecked: [] });
});

test("a reader that is given replaces those of Maket", async (t) => {
  const dir = folder(t, { "app/a.txt": "store", "store/b.txt": "" });
  const scanner = createScanner([{ extensions: [".txt"], prepare: async () => (_file, source) => (source === "" ? [] : [source]) }]);
  assert.deepEqual(await scanner.scan(dir, parts), { imports: [{ file: "app/a.txt", from: "app", to: "store" }], notChecked: [] });
});
