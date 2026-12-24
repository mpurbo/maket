import assert from "node:assert/strict";
import { test } from "node:test";
import { failuresIn, parseJUnit } from "./junit.ts";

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
  assert.deepEqual(failuresIn(xml), [{ name: "b", reason: "1 !== 2 <here> &amp;" }, { name: "c", reason: `gone "x"` }]);
});
