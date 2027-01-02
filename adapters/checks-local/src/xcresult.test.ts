import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readTestResults } from "./xcresult.ts";

// Recorded with Xcode 27.3: two tests of Swift Testing that ran, one that is turned off, and one of XCTest in a class.
const recorded = readFileSync(new URL("./recorded/tests.json", import.meta.url), "utf8");
const withCases = (...cases: object[]): string => JSON.stringify({ testNodes: [{ name: "Plan", nodeType: "Test Plan", children: cases }] });

test("each test case is read at any depth, and a skipped one is left out", () => {
  assert.deepEqual(readTestResults(recorded)!.map((t) => [t.name, t.passed]), [["[shop.prices/1] doubles", true], ["[shop.prices/2] is wrong on purpose", false], ["test_old()", false]]);
});

test("the reason of a failed test is its failure messages", () => {
  assert.deepEqual(readTestResults(recorded)!.map((t) => t.reason), ["", "Expectation failed: double(2) == 5\ndouble(2) → 4", `XCTAssertEqual failed: ("6") is not equal to ("7")`]);
  // A test with arguments has its messages one level lower.
  const message = (name: string): object => ({ name, nodeType: "Failure Message" });
  assert.equal(readTestResults(withCases({ name: "a", nodeType: "Test Case", result: "Failed", children: [message("first"), { name: "2", nodeType: "Arguments", children: [message("second")] }] }))![0]!.reason, "first\nsecond");
});

test("an expected failure passed, and every result that Maket does not know failed", () => {
  const of = (result?: string) => readTestResults(withCases({ name: "a", nodeType: "Test Case", ...(result === undefined ? {} : { result }) }))!.map((t) => t.passed);
  assert.deepEqual(["Passed", "Expected Failure", "Skipped", "Failed", "unknown", undefined].map(of), [[true], [true], [], [false], [false], [false]]);
});

test("text that is not the expected JSON gives null", () => {
  for (const text of ["", "Error: no such folder", "{}", "null", `{"testNodes":1}`, `{"testNodes":[1]}`, recorded.slice(0, -20)]) assert.equal(readTestResults(text), null, text.slice(0, 30));
  assert.deepEqual(readTestResults(`{"testNodes":[]}`), []);
});
