import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseJUnit, testsIn } from "./junit.ts";

const report = (inside: string): string => `<?xml version="1.0" encoding="utf-8"?>\n<testsuites>\n${inside}\n</testsuites>\n`;

test("a passing and a failing test are read", () => {
  const xml = report(`
    <testcase name="[notes.add/1] saves &quot;a&quot; &lt;b>" time="0.1" classname="test"/>
    <testcase name="2" classname="test"><failure type="x" message="no">1 !== 2</failure></testcase>
    <testcase name="breaks" classname="test"><error>gone</error></testcase>`);
  assert.deepEqual(parseJUnit(xml), [
    { name: `[notes.add/1] saves "a" <b>`, passed: true },
    { name: "2", passed: false },
    { name: "breaks", passed: false },
  ]);
});

test("tests inside a testsuite are read, at every depth", () => {
  const xml = report(`<testcase name="a"/><testsuite name="outer"><testcase name="b"/><testsuite name="inner"><testcase name="c"/></testsuite></testsuite>`);
  assert.deepEqual(parseJUnit(xml).map((t) => t.name).sort(), ["a", "b", "c"]);
});

test("a report whose root is one testsuite is read", () => {
  assert.deepEqual(parseJUnit(`<testsuite name="s"><testcase name="a"/></testsuite>`), [{ name: "a", passed: true }]);
});

test("a skipped test is left out", () => {
  assert.deepEqual(parseJUnit(report(`<testcase name="a"><skipped type="skipped" message="true"/></testcase>`)), []);
});

test("a report with one test is read", () => {
  assert.deepEqual(parseJUnit(report(`<testcase name="a"/>`)), [{ name: "a", passed: true }]);
});

test("an empty or cut-off report gives no tests", () => {
  assert.deepEqual(["", "  \n", report(""), report(`<testcase name="a"/>`).slice(0, -15), "not xml"].map(parseJUnit), [[], [], [], [], []]);
});

test("a long failure text with many entities does not stop the reading", () => {
  const xml = report(`<testcase name="a"><failure>${"&lt;x> &amp; ".repeat(20_000)}</failure></testcase><testcase name="b"/>`);
  assert.deepEqual(parseJUnit(xml), [{ name: "a", passed: false }, { name: "b", passed: true }]);
});

test("the reason of each failed test is read as text", () => {
  const xml = report(`<testcase name="a"/><testsuite name="s"><testcase name="b"><failure message="short">\n1 !== 2 &lt;here> &amp;amp;\n</failure></testcase></testsuite><testcase name="c"><error message="gone &quot;x&quot;"/></testcase>`);
  assert.deepEqual(testsIn(xml).filter((t) => !t.passed).map(({ name, reason }) => ({ name, reason })), [{ name: "b", reason: "1 !== 2 <here> &amp;" }, { name: "c", reason: `gone "x"` }]);
});

// Recorded with pytest 8.4.2 and the conftest.py that an agent gets.
test("the report of pytest holds the ids of the marker, and a file that can't be imported is a failed test", () => {
  assert.deepEqual(testsIn(readFileSync(new URL("./recorded/pytest.xml", import.meta.url), "utf8")).map((t) => [t.name, t.passed, t.reason.split("\n").at(-1)]), [
    ["tests.test_broken", false, "E   ModuleNotFoundError: No module named 'missing_module'"],
    ["[shop.prices/1] test_doubles", true, ""],
    ["[shop.prices/2, shop.prices/3] test_is_wrong_on_purpose", false, "tests/test_prices.py:11: AssertionError"],
    ["test_old", true, ""],
  ]);
});
