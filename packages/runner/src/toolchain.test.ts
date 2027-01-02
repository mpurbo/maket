import assert from "node:assert/strict";
import { test } from "node:test";
import type { Toolchain } from "@maket/contracts";
import { toolchainsOf } from "./toolchain.ts";

test("the commands of a part say which toolchains it needs", () => {
  const rows: [(string | null)[], Toolchain[]][] = [
    [["pnpm test", null], []],
    [["swift test --parallel", null], ["swift"]],
    [["swift test", "xcodebuild build -scheme A"], ["swift", "simulator"]],
    [["cd ios && xcodebuild test"], ["simulator"]],
    [["node swift.js"], []],
    [["swift build", "swift run lint"], ["swift"]],
    [["node my-xcodebuild-report.ts"], []],
    [["swift package resolve", "./tools/no-swift test"], []],
  ];
  for (const [commands, expected] of rows) assert.deepEqual(toolchainsOf(commands), expected, commands.join("; "));
});
