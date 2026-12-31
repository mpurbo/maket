import type { Covered, Description, Problem, Rule, Source } from "@maket/contracts";
import { featurePath, partPath } from "./tree.ts";

// The coverage list says what a proposal does with each entry of a source document. @maket/views finds the same places for the Build Dashboard.

/** A behaviour or a rule, and its number on its page. */
type Place = { path: string; title: string; kind: "behaviour" | "rule"; number: number };

/** Every place that a list can name: the id of a behaviour, or the path of a page and the id of a rule. */
const placesOf = (d: Description): Map<string, Place> => {
  const rules = (path: string, title: string, list: Rule[]): [string, Place][] => list.map((r, i) => [`${path}#${r.id}`, { path, title, kind: "rule", number: i + 1 }]);
  return new Map([
    ...rules("system.md", "Overview", d.system.rules),
    ...d.features.flatMap((f): [string, Place][] => [
      ...f.behaviours.map((b): [string, Place] => [b.id, { path: featurePath(f), title: f.title, kind: "behaviour", number: Number(b.id.split("/").at(-1)) }]),
      ...rules(featurePath(f), f.title, f.rules),
    ]),
    ...d.parts.flatMap((p) => rules(partPath(d, p), p.title, p.rules)),
  ]);
};

const isEmpty = (text: string | undefined): boolean => text === undefined || text.trim() === "";

/** What is wrong with a coverage list. `d` is the whole description with the proposal, so an entry can lead to what existed before. */
export const checkCoverage = (s: Source, coverage: Covered[] = [], d: Description): Problem[] => {
  const known = placesOf(d);
  const wrongIn = ({ entry, status, where = [], why }: Covered): string[] => {
    if (status !== "included") return isEmpty(why) ? [`Entry ${entry} needs a reason under why`] : [];
    return where.length === 0
      ? [`Entry ${entry} is included, but says nothing under where`]
      : where.filter((w) => !known.has(w)).map((w) => `Entry ${entry} names ${w}, which is neither a behaviour nor a rule`);
  };
  const numbers = s.entries.map((e) => e.number);
  return [
    ...s.entries.filter((e) => !coverage.some((c) => c.entry === e.number)).map((e) => `Entry ${e.number} is missing: "${e.text.slice(0, 80)}"`),
    ...numbers.filter((n) => coverage.filter((c) => c.entry === n).length > 1).map((n) => `Entry ${n} is listed twice`),
    ...coverage.flatMap((c, i) => {
      if (!numbers.includes(c.entry)) return [`Entry ${c.entry} does not exist`];
      return coverage.findIndex((other) => other.entry === c.entry) < i ? [] : wrongIn(c);
    }),
  ].map((what) => ({ where: "coverage", what }));
};

const listed = (words: (string | number)[]): string => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** The places of an entry, one text for each page, such as "[Add a note](…), behaviours 1 and 3". */
const whereText = (known: Map<string, Place>, names: string[]): string => {
  const places = [...new Set(names)].flatMap((name) => known.get(name) ?? []);
  const groups = Map.groupBy(places, (p) => `${p.path} ${p.kind}`);
  return [...groups.values()].map((group) => {
    const { path, title, kind } = group[0]!;
    return `[${title}](../../description/${path}), ${kind}${group.length === 1 ? "" : "s"} ${listed(group.map((p) => p.number).sort((a, b) => a - b))}`;
  }).join(". ");
};

const WORDS: Record<Covered["status"], string> = { "included": "In the description", "later": "Later", "dropped": "Dropped", "not-a-requirement": "Not a requirement" };

/** One cell of a table. A line that divides cells would end it. */
export const cell = (text: string): string => text.replace(/\s+/g, " ").trim().replace(/(?<!\\)\|/g, "\\|");

/** The text of maket/sources/<request>/coverage.md. */
export const coverageText = (s: Source, coverage: Covered[], d: Description): string => {
  const known = placesOf(d);
  const row = ({ number, text }: Source["entries"][number]): string => {
    const c = coverage.find((other) => other.entry === number);
    const about = c === undefined ? "" : c.status === "included" ? whereText(known, c.where ?? []) : c.why ?? "";
    return `| ${number} | ${cell(text)} | ${c === undefined ? "" : WORDS[c.status]} | ${cell(about)} |`;
  };
  return `# Coverage of ${s.name}

Maket wrote this list when it saved the proposal. Each paragraph, list item and table row of the document is one entry. The list says what happened to it.

| No. | What the document says | What happened to it | Where it is, or why not |
|---|---|---|---|
${s.entries.map(row).join("\n")}
`;
};
