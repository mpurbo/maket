import { XMLParser, XMLValidator } from "fast-xml-parser";
import type { TestRun } from "@maket/contracts";

const TEXT = "#text";

// With preserveOrder, each element is an object with its name as the key and its content as a list.
type Element = Record<string, unknown> & { ":@"?: Record<string, unknown> };
type Case = { name: string; passed: boolean; reason: string };

const parser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: (name) => name !== "name" && name !== "message",
  attributeNamePrefix: "@",
  parseAttributeValue: false,
  parseTagValue: false,
  // These hold long texts, which are kept as they are.
  stopNodes: ["*.failure", "*.error", "*.system-out", "*.system-err"],
});

const childrenOf = (e: Element): [string, Element[]] => {
  const tag = Object.keys(e).find((k) => k !== ":@") ?? "";
  const content = e[tag];
  return [tag, Array.isArray(content) ? (content as Element[]) : []];
};

const attribute = (e: Element, name: string): string => String(e[":@"]?.[`@${name}`] ?? "");

const entities: Record<string, string> = { lt: "<", gt: ">", quot: `"`, apos: "'", amp: "&" };
const decode = (text: string): string => text.replace(/&(lt|gt|quot|apos|amp);/g, (_, name: string) => entities[name]!);

const reasonOf = (e: Element): string => {
  const text = childrenOf(e)[1].map((c) => String(c[TEXT] ?? "")).join("").trim();
  return text === "" ? attribute(e, "message") : decode(text);
};

const casesBelow = (elements: Element[]): Case[] =>
  elements.flatMap((e) => {
    const [tag, children] = childrenOf(e);
    if (tag !== "testcase") return casesBelow(children);
    if (children.some((c) => childrenOf(c)[0] === "skipped")) return [];
    const failures = children.filter((c) => ["failure", "error"].includes(childrenOf(c)[0]));
    return [{ name: attribute(e, "name"), passed: failures.length === 0, reason: failures.map(reasonOf).join("\n") }];
  });

const casesIn = (xml: string): Case[] =>
  xml.trim() === "" || XMLValidator.validate(xml) !== true ? [] : casesBelow(parser.parse(xml) as Element[]);

/** The tests of a JUnit report. A skipped test is left out. A report that is not complete gives none. */
export const parseJUnit = (xml: string): TestRun["tests"] => casesIn(xml).map(({ name, passed }) => ({ name, passed }));

/** Why each failed test of a JUnit report failed. */
export const failuresIn = (xml: string): { name: string; reason: string }[] =>
  casesIn(xml).filter((c) => !c.passed).map(({ name, reason }) => ({ name, reason }));
