import assert from "node:assert/strict";
import { test } from "node:test";
import type { Files } from "@maket/contracts";
import { folder, part } from "./fixture.ts";
import { createScanner } from "./index.ts";

const parts = [part("app", ["ios/Sources/App/**", "ios/Tests/AppTests/**"]), part("store", ["ios/Sources/Store/**"])];
const manifest = (...targets: string[]): string => `// swift-tools-version: 6.0\nimport PackageDescription\nlet package = Package(name: "Shop", targets: [${targets.join(", ")}])\n`;
const base: Files = {
  "ios/Package.swift": manifest(`.target(name: "Store")`, `.target(name: "App", dependencies: ["Store"])`),
  "ios/Sources/Store/Store.swift": "public struct Store {}\n",
};
const MAIN = "ios/Sources/App/Main.swift";

test("the imports of Swift are read, and text that looks like one is not", async (t) => {
  const swift: [string, string[]][] = [
    ["import Store", ["store"]], ["@testable import Store", ["store"]], ["public import struct Store.Note", ["store"]],
    ["@preconcurrency\nimport Store", ["store"]], ["@_spi(Internal) @testable import Store", ["store"]], ["import Foundation; import Store", ["store"]],
    ["#if canImport(Store)\n  import Store\n#endif", ["store"]], ["import class Store.Shelf", ["store"]], ["import `Store`", ["store"]],
    ["// import Store", []], ["/* a /* b */ import Store */", []], [`let t = """\nimport Store\n"""`, []], ["import Foundation", []],
    [`let t = #"""\n"""\nimport Store\n"""#`, []], [`let t = #"a " /* "#\nimport Store`, ["store"]], [`let t = "\\("/*")"\nimport Store`, ["store"]],
    [`let t = "\\(names.map { "\\($0) /*" })"\nimport Store`, ["store"]], [`let t = "it is \\" /* not open"\nimport Store`, ["store"]],
    ["let important = Store()", []], ["func f(import Store: Int) {}", []], ["import StoreKit", []],
  ];
  for (const [source, expected] of swift) {
    const { imports, notChecked } = await createScanner().scan(folder(t, { ...base, [MAIN]: `${source}\n` }), parts);
    assert.deepEqual([imports.map((i) => i.to), notChecked], [expected, []], source);
  }
});

test("a target with its own path belongs to the part that owns this path", async (t) => {
  const files: Files = {
    "ios/Package.swift": manifest(`.target(name: "Store", dependencies: [.target(name: "Other"), .product(name: "X", package: "x")], path: "Libraries/Shelves" /* "Sources/Store" */)`, `.target(name: "App")`),
    "ios/Libraries/Shelves/Store.swift": "", [MAIN]: "import Store\n",
  };
  const owners = [part("app", ["ios/Sources/**"]), part("shelves", ["ios/Libraries/**"])];
  assert.deepEqual((await createScanner().scan(folder(t, files), owners)).imports, [{ file: MAIN, from: "app", to: "shelves" }]);
});

test("a package in a folder of its own is found by the name of its module", async (t) => {
  const files: Files = {
    "packages/store/Package.swift": manifest(`.target(name: "Store")`), "packages/store/Sources/Store/Store.swift": "",
    "ios/Package.swift": manifest(`.target(name: "App")`), "ios/Tests/AppTests/AppTests.swift": "@testable import App\nimport Store\n", [MAIN]: "",
  };
  const owners = [part("app", ["ios/**"]), part("store", ["packages/store/**"])];
  assert.deepEqual((await createScanner().scan(folder(t, files), owners)).imports, [{ file: "ios/Tests/AppTests/AppTests.swift", from: "app", to: "store" }]);
});

test("two parts in one module are not checked", async (t) => {
  const files: Files = { ...base, [MAIN]: "", "ios/Sources/App/Cart/Cart.swift": "" };
  const owners = [...parts, part("cart", ["ios/Sources/App/Cart/**"])];
  assert.deepEqual((await createScanner().scan(folder(t, files), owners)).notChecked, ["app", "cart"]);
});

test("a module inside the folder of another one is a module of its own", async (t) => {
  const files: Files = {
    "ios/Package.swift": manifest(`.target(name: "App", path: ".", exclude: ["Shelf"])`, `.target(name: "Shelf", path: "Shelf")`),
    "ios/Main.swift": "import Shelf\n", "ios/Shelf/Shelf.swift": "",
  };
  const owners = [part("app", ["ios/**"]), part("shelf", ["ios/Shelf/**"])];
  assert.deepEqual(await createScanner().scan(folder(t, files), owners), { imports: [{ file: "ios/Main.swift", from: "app", to: "shelf" }], notChecked: [] });
});
