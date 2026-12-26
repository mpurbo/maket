import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { commandLine } from "@maket/contracts";

test("a shell reads back every word unchanged", () => {
  const words = ["a b", "it's", "$HOME", "`x`", '"q"', "*", "", "two\nlines", "back\\slash", "plain", "-n", "~", "#", "é"];
  for (const list of [words, ...words.map((w) => [w])]) {
    const printed = execFileSync("sh", ["-c", `printf '%s\\0' ${commandLine(...list)}`], { encoding: "utf8" });
    assert.deepEqual(printed.split("\0").slice(0, -1), list);
  }
});

test("a word that needs no quotes gets none", () => {
  assert.equal(commandLine("node", "/opt/maket/main.ts", "--port=4317", "a@b:c,d+e%f"), "node /opt/maket/main.ts --port=4317 a@b:c,d+e%f");
  assert.equal(commandLine("/tmp/my notes"), "'/tmp/my notes'");
});
