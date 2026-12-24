import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { TestRun } from "@maket/contracts";

const NAME = "@name";

// With preserveOrder, each element is an object with its name as the key and its content as a list.
type Element = Record<string, unknown> & { ":@"?: Record<string, unknown> };

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: (name) => name !== "name",
  attributeNamePrefix: "@",
  parseAttributeValue: false,
  parseTagValue: false,
  // The text of a failure is not read here, and it can be long.
  stopNodes: ["*.failure", "*.error", "*.system-out", "*.system-err"],
});

const childrenOf = (e: Element): [string, Element[]] => {
  const tag = Object.keys(e).find((k) => k !== ":@") ?? "";
  const content = e[tag];
  return [tag, Array.isArray(content) ? (content as Element[]) : []];
};

const testsIn = (elements: Element[]): TestRun["tests"] =>
  elements.flatMap((e) => {
    const [tag, children] = childrenOf(e);
    if (tag !== "testcase") return testsIn(children);
    const inside = children.map((c) => childrenOf(c)[0]);
    return inside.includes("skipped") ? [] : [{ name: String(e[":@"]?.[NAME] ?? ""), passed: !inside.includes("failure") && !inside.includes("error") }];
  });

/** The tests of a JUnit report. A skipped test is left out. A report that is not complete gives none. */
export const parseJUnit = (xml: string): TestRun["tests"] =>
  xml.trim() === "" || XMLValidator.validate(xml) !== true ? [] : testsIn(parser.parse(xml) as Element[]);
