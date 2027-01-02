import type { Behaviour, ChangedPage, ContractPage, Description, Glossary, Inline, Mark, Rule, Steps } from "@maket/contracts";
import { listed } from "./coverage.ts";
import type { DashboardInput } from "./dashboard.ts";
import { flow } from "./flow.ts";
import { contractFile, featureFile, partFile, partTitle, SYSTEM } from "./refs.ts";
import { isWaiting } from "./request.ts";
import { sequence } from "./sequence.ts";
import { addressOf, inline, readText } from "./text.ts";

/** A field of a header: its name in words, its value in words, and what is compared. A new title of another page changes only the words. */
type Field = { name: string; value: string; key: unknown };
type Item = ChangedPage["groups"][number]["items"][number];
/** The items of a group, and how many things of the page they are about. One changed example can give several items. */
type Group = { title: string; items: Item[]; counts: string[] };

/** A page in one version. `d` is that version. */
type Content = {
  d: Description;
  /** What the address of the page asks for, such as "feature:notes.add". */
  id: string;
  kind: ChangedPage["kind"];
  title: string;
  file: string;
  behaviours: Behaviour[];
  rules: Rule[];
  body: string;
  steps: Steps | null;
  examples: ContractPage["examples"];
  schema: unknown;
  /** Every other field of the header. */
  fields: Field[];
};

const plain = (text: string): Inline => ({ text, look: "plain", to: null });
const number = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** A field without a value is left out. The third entry is what is compared, when it is not the value itself. */
const fieldsOf = (...fields: [string, string | string[] | null | undefined, unknown?][]): Field[] =>
  fields.flatMap(([name, value, key = value]) => (value === null || value === undefined || value.length === 0 ? [] : [{ name, value: typeof value === "string" ? value : value.join(", "), key }]));

const contentsOf = (d: Description): Content[] => {
  const nothing = { d, behaviours: [], rules: [], body: "", steps: null, examples: [], schema: null, fields: [] };
  const titles = (ids: string[]): string[] => ids.map((id) => partTitle(d, id));
  const { system } = d;
  return [
    {
      ...nothing, id: "overview", kind: "Overview", title: system.title, file: SYSTEM, rules: system.rules, body: system.body,
      fields: fieldsOf(
        ["Title", system.title], ["Purpose", system.purpose], ...system.risks.map((r): [string, string[]] => [`Risk area “${r.area}”`, r.paths]),
        ["Folders of the tests across all parts", system.endToEnd?.paths], ["Test files across all parts", system.endToEnd?.tests],
        ["Test command across all parts", system.endToEnd?.commands.test], ["Check command across all parts", system.endToEnd?.commands.check],
      ),
    },
    ...d.features.map((f): Content => ({
      ...nothing, id: `feature:${f.id}`, kind: "Feature", title: f.title, file: featureFile(f), rules: f.rules, behaviours: f.behaviours, body: f.body, steps: f.steps ?? null,
      fields: fieldsOf(["Title", f.title], ["Contracts", f.contracts.map((id) => d.contracts.find((c) => c.id === id)?.title ?? id), f.contracts]),
    })),
    ...d.contracts.map((c): Content => ({
      ...nothing, id: `contract:${c.id}`, kind: "Contract", title: c.title, file: contractFile(c), body: c.body, steps: c.steps ?? null, examples: c.examples, schema: c.schema,
      fields: fieldsOf(["Title", c.title], ["Provider", c.producer === null ? "an external system" : partTitle(d, c.producer), [c.producer]], ["Users", titles(c.consumers), c.consumers], ["Stability", c.stability]),
    })),
    ...d.parts.map((p): Content => ({
      ...nothing, id: `part:${p.id}`, kind: "Part", title: p.title, file: partFile(d, p), rules: p.rules, body: p.body,
      fields: fieldsOf(
        ["Title", p.title], ["Inside", p.parent === null ? null : partTitle(d, p.parent), p.parent], ["Stack", p.stack], ["Repository", p.repo], ["Files", p.paths], ["Test files", p.tests],
        ["Uses the code of", titles(p.uses), p.uses], ["Test command", p.commands.test], ["Check command", p.commands.check],
      ),
    })),
  ];
};

// Lists with ids

const MARKS: { mark: Mark; word: string }[] = [{ mark: "New", word: "new" }, { mark: "Changed", word: "changed" }, { mark: "Removed", word: "removed" }];
const ORDER: Item = { mark: "Changed", text: [plain("Only their order changes.")], before: null };

const countsOf = (marks: Mark[], one: string, many = `${one}s`): string[] => MARKS.flatMap(({ mark, word }) => {
  const n = marks.filter((m) => m === mark).length;
  return n === 0 ? [] : [number(n, `${word} ${one}`, `${word} ${many}`)];
});

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** An item that is new, changed or removed. `before` is its earlier version, when it has one. */
type Compared<T> = { mark: Mark; item: T; before: T | null };

/**
 * Compares two lists by id. The removed items come last. `isMoved` says whether the items that stay have another order.
 * Nothing prevents that an id stands twice, for example of a rule. Then equal items belong together first, so that the others are shown.
 */
const compare = <T>(now: T[], before: T[], idOf: (item: T) => string, isEqual: (item: T, earlier: T) => boolean): { all: Compared<T>[]; isMoved: boolean } => {
  /** For each item of now, the place of its earlier version. */
  const places = new Map<number, number>();
  const pair = (isPair: (n: T, b: T) => boolean): void => {
    const taken = new Set(places.values());
    for (const [i, n] of now.entries()) {
      if (places.has(i)) continue;
      const place = before.findIndex((b, at) => !taken.has(at) && idOf(b) === idOf(n) && isPair(n, b));
      if (place < 0) continue;
      places.set(i, place);
      taken.add(place);
    }
  };
  pair(isEqual);
  pair(() => true);

  const left = new Set(places.values());
  const all = [
    ...now.flatMap((item, i): Compared<T>[] => {
      const place = places.get(i);
      if (place === undefined) return [{ mark: "New", item, before: null }];
      return isEqual(item, before[place]!) ? [] : [{ mark: "Changed", item, before: before[place]! }];
    }),
    ...before.filter((_, at) => !left.has(at)).map((item): Compared<T> => ({ mark: "Removed", item, before: null })),
  ];
  const order = now.flatMap((_, i) => places.get(i) ?? []);
  return { all, isMoved: order.some((place, i) => i > 0 && place < order[i - 1]!) };
};

/** The differences as texts. `write` gives the text of an item, and `old` what stands as its earlier text, or null when nothing changed. */
const compareLists = <T>(
  title: string, one: string, now: T[], before: T[], idOf: (item: T) => string, write: (item: T) => Inline[], old: (item: T, earlier: T) => { text: Inline[]; before: Inline[] } | null,
): Group => {
  const { all, isMoved } = compare(now, before, idOf, (n, b) => old(n, b) === null);
  const items = all.map(({ mark, item, before: b }): Item => ({ mark, ...(b === null ? { text: write(item), before: null } : old(item, b)!) }));
  return { title, items: [...items, ...(isMoved ? [ORDER] : [])], counts: [...countsOf(items.map((i) => i.mark), one), ...(isMoved ? [`another order of the ${one}s`] : [])] };
};

type Version<T> = { item: T; d: Description; file: string };

/** Whether both lists hold the same parts, in any order. */
const isSame = (now: string[], before: string[]): boolean => now.length === before.length && now.every((id) => before.includes(id));

/** What a behaviour says now, and what it said before. Null when nothing changed. */
export const behaviourChange = (now: Version<Behaviour>, before: Version<Behaviour>): { text: Inline[]; before: Inline[] } | null => {
  const builder = ({ item, d }: Version<Behaviour>): string => `Built by: ${item.parts.length === 0 ? "all parts together" : listed(item.parts.map((id) => partTitle(d, id)))}.`;
  const [isOther, isMoved] = [now.item.text !== before.item.text, !isSame(now.item.parts, before.item.parts)];
  if (!isOther && !isMoved) return null;
  const text = inline(now.item.text, now.file);
  const earlier = isOther ? inline(before.item.text, before.file) : [];
  return {
    text: isMoved ? [...text, plain(` ${builder(now)}`)] : text,
    before: isMoved ? [...earlier, plain(`${isOther ? " " : ""}${builder(before)}`)] : earlier,
  };
};

const behaviourGroup = (now: Content, before: Content): Group =>
  compareLists("Behaviours", "behaviour", now.behaviours, before.behaviours, (b) => b.id, (b) => inline(b.text, now.file),
    (n, b) => behaviourChange({ ...now, item: n }, { ...before, item: b }));

const ruleGroup = (now: Content, before: Content): Group =>
  compareLists("Rules", "rule", now.rules, before.rules, (r) => r.id, (r) => inline(r.text, now.file),
    (n, b) => (n.text === b.text ? null : { text: inline(n.text, now.file), before: inline(b.text, before.file) }));

/** The paragraphs, the items of lists, the rows of tables and the code blocks of a page. */
const paragraphsOf = ({ body, file }: Content): Inline[][] => readText(body, file).flatMap((b) => {
  const row = (cells: Inline[][]): Inline[] => cells.flatMap((cell, i) => (i === 0 ? cell : [plain(" | "), ...cell]));
  return b.kind === "list" ? b.items : b.kind === "table" ? [row(b.head), ...b.rows.map(row)] : b.kind === "code" ? [[{ ...plain(b.text), look: "code" as const }]] : [b.text];
});

const textGroup = (now: Content, before: Content): Group =>
  compareLists("Text", "paragraph", paragraphsOf(now), paragraphsOf(before), (p) => JSON.stringify(p), (p) => p, () => null);

/** What the proposal does to the words of the project, or null. Their order says nothing. */
export const glossaryOf = ({ main, shown }: Pick<DashboardInput, "main" | "shown">): Glossary | null => {
  const before = main?.words ?? { own: [], preferred: [] };
  const words = compare(shown.words.own, before.own, (w) => w.word, same).all.map(({ mark, item, before: b }) => ({ word: item.word, means: item.means, mark, before: b?.means ?? null }));
  const preferred = compare(shown.words.preferred, before.preferred, (w) => w.write, same).all
    .map(({ mark, item, before: b }) => ({ write: item.write, insteadOf: item.insteadOf, mark, before: b?.insteadOf ?? null }));
  return words.length + preferred.length === 0 ? null : { words, preferred };
};

// Data

const MAX_VALUE = 200;
const cut = (text: string): string => (text.length > MAX_VALUE ? `${text.slice(0, MAX_VALUE)}…` : text);
const write = (value: unknown): string => JSON.stringify(value) ?? "nothing";

/** Two different values, short enough to read. When they begin with the same long text, both begin shortly before the difference. */
const writeBoth = (now: unknown, before: unknown): [string, string] => {
  const [a, b] = [write(now), write(before)];
  let same = 0;
  while (same < a.length && a[same] === b[same]) same += 1;
  const from = same > MAX_VALUE / 2 ? same - 40 : 0;
  const short = (text: string): string => (from === 0 ? cut(text) : `…${cut(text.slice(from))}`);
  return [short(a), short(b)];
};

type Difference = { mark: Mark; path: string; now: string; before: string | null };

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** The places where two values differ, each as deep as possible. The order of the keys means nothing. */
const differences = (now: unknown, before: unknown, path: string[] = []): Difference[] => {
  const at = path.join(".");
  if (isObject(now) && isObject(before)) {
    return [...new Set([...Object.keys(now), ...Object.keys(before)])].flatMap((key): Difference[] => {
      const inside = [...path, key];
      if (!Object.hasOwn(before, key)) return [{ mark: "New", path: inside.join("."), now: cut(write(now[key])), before: null }];
      if (!Object.hasOwn(now, key)) return [{ mark: "Removed", path: inside.join("."), now: cut(write(before[key])), before: null }];
      return differences(now[key], before[key], inside);
    });
  }
  if (Array.isArray(now) && Array.isArray(before) && now.length === before.length && [...now, ...before].some((v) => typeof v === "object")) {
    return now.flatMap((v, i) => differences(v, before[i], [...path, String(i)]));
  }
  if (write(now) === write(before)) return [];
  const [text, old] = writeBoth(now, before);
  return [{ mark: "Changed", path: at, now: text, before: old }];
};

const itemOf = ({ mark, now, before }: Difference, name: string): Item => ({ mark, text: [plain(`${name}: ${now}`)], before: before === null ? null : [plain(before)] });

/** The name of an example as a title: "add-empty" is "Add empty". */
export const exampleTitle = (name: string): string => {
  const words = name.replaceAll("-", " ");
  return `${words.slice(0, 1).toUpperCase()}${words.slice(1)}`;
};

const exampleGroup = (now: Content, before: Content): Group => {
  const whole = (mark: Mark, { name, value }: Content["examples"][number]): { mark: Mark; items: Item[] } => ({ mark, items: [itemOf({ mark, path: "", now: cut(write(value)), before: null }, exampleTitle(name))] });
  const found = [
    ...now.examples.flatMap((e): { mark: Mark; items: Item[] }[] => {
      const known = before.examples.find((b) => b.name === e.name);
      if (known === undefined) return [whole("New", e)];
      const items = differences(e.value, known.value).map((x) => itemOf(x, x.path === "" ? exampleTitle(e.name) : `${exampleTitle(e.name)}, ${x.path}`));
      return items.length === 0 ? [] : [{ mark: "Changed", items }];
    }),
    ...before.examples.filter((b) => !now.examples.some((e) => e.name === b.name)).map((b) => whole("Removed", b)),
  ];
  return { title: "Examples", items: found.flatMap((f) => f.items), counts: countsOf(found.map((f) => f.mark), "example") };
};

const schemaGroup = (now: Content, before: Content): Group => {
  const found = differences(now.schema, before.schema);
  return {
    title: "Rules for the data", items: found.map((x) => itemOf(x, x.path === "" ? "All rules" : x.path)),
    counts: countsOf(found.map((x) => x.mark), "rule for the data", "rules for the data"),
  };
};

// Everything else

const fieldGroup = (now: Content, before: Content): Group => {
  const outside = ({ steps }: Content): Field[] => (now.steps?.diagram === "sequence" && before.steps?.diagram === "sequence" && steps?.diagram === "sequence"
    ? fieldsOf(["Acts from outside", steps.outside]) : []);
  const line = ({ name, value }: Field): Inline[] => [plain(`${name}: ${value}`)];
  const group = compareLists("Other fields", "field", [...now.fields, ...outside(now)], [...before.fields, ...outside(before)], (f) => f.name, line,
    (n, b) => (same(n.key, b.key) ? null : { text: line(n), before: line(b) }));
  // The order of the fields comes from this file, so it says nothing.
  const [items, counts] = [group.items.filter((i) => i !== ORDER), group.counts.filter((c) => !c.startsWith("another order"))];
  return { ...group, counts, items: now.steps === null && before.steps !== null
    ? [...items, { mark: "Removed", text: [plain(`The diagram with ${number(before.steps.list.length, "step")}`)], before: null }] : items };
};

/** The diagram of a page. Without earlier steps, nothing in it has a mark. */
export const diagramOf = (d: Description, file: string, steps: Steps | null, before: Steps | null, main: Description | null): ChangedPage["diagram"] => {
  if (steps === null || steps.list.length === 0) return null;
  // A part that the proposal removes still has its title in main.
  const titleOf = (id: string): string => (d.parts.some((p) => p.id === id) || main === null ? partTitle(d, id) : partTitle(main, id));
  return steps.diagram === "sequence" ? sequence(steps, before, titleOf, file) : flow(steps, before);
};

const stepCounts = (now: Content, before: Content, diagram: ChangedPage["diagram"]): string[] => {
  if (now.steps === null || diagram === null) return before.steps === null ? [] : ["removed diagram"];
  if (before.steps === null || before.steps.diagram !== now.steps.diagram) return ["new diagram"];
  const marks = diagram.kind === "sequence"
    ? [...diagram.rows.flatMap((r) => r.mark ?? []), ...diagram.removed.map((): Mark => "Removed")]
    : [...diagram.boxes.flatMap((b) => b.mark ?? []), ...diagram.earlier.map((e) => e.mark).filter((m) => m === "Removed")];
  return countsOf(marks, "step");
};

/** What a new or removed page holds. */
const sizeOf = ({ steps, behaviours, rules, examples }: Content): string[] => {
  const sizes = ([[steps?.list.length ?? 0, "step"], [behaviours.length, "behaviour"], [rules.length, "rule"], [examples.length, "example"]] as const).flatMap(([n, one]) => (n === 0 ? [] : [number(n, one)]));
  return sizes.length === 0 ? ["Text"] : sizes;
};

export type Change = { id: string; file: string; page: ChangedPage };
type Input = Pick<DashboardInput, "main" | "shown" | "snapshot" | "warnings">;

/** What the latest proposal changes on each page, also while it is not ready. Without a proposal, the list is empty. */
export const changesOf = ({ main, shown, snapshot, warnings }: Input): Change[] => {
  const { proposal } = snapshot;
  if (proposal === null) return [];
  const [now, before] = [contentsOf(shown), main === null ? [] : contentsOf(main)];
  const notesOf = (file: string): string[] => [
    ...proposal.unclear.filter((u) => u.page === file).map((u) => `Not clear: ${u.text}`),
    ...warnings.filter((w) => w.where === file).map((w) => `${w.what}.`),
  ];
  const change = ({ id, file, kind, title }: Content, rest: Pick<ChangedPage, "mark" | "diagram"> & { counts: string[]; groups: Group[] }): Change => ({
    id, file,
    page: {
      ...rest, kind, title, to: rest.mark === "Removed" ? null : addressOf(file), notes: notesOf(file), counts: rest.counts.join(", "),
      groups: rest.groups.filter((g) => g.items.length > 0).map((g) => ({ title: g.title, items: g.items })),
    },
  });

  const changed = now.flatMap((n): Change[] => {
    const b = before.find((c) => c.id === n.id);
    if (b === undefined) return [change(n, { mark: "New", diagram: diagramOf(shown, n.file, n.steps, null, main), groups: [], counts: sizeOf(n) })];
    const diagram = diagramOf(shown, n.file, n.steps, b.steps, main);
    const groups = [behaviourGroup(n, b), ruleGroup(n, b), textGroup(n, b), exampleGroup(n, b), schemaGroup(n, b), fieldGroup(n, b)];
    const counts = [...stepCounts(n, b, diagram), ...groups.flatMap((g) => g.counts)];
    return counts.length === 0 ? [] : [change(n, { mark: "Changed", diagram, groups, counts })];
  });
  const removed = before.filter((b) => !now.some((n) => n.id === b.id)).map((b): Change => {
    const empty: Content = { ...b, behaviours: [], rules: [], body: "" };
    const groups = [behaviourGroup(empty, b), ruleGroup(empty, b), textGroup(empty, b)];
    return change(b, { mark: "Removed", diagram: null, groups, counts: sizeOf(b) });
  });
  const ORDERED: ChangedPage["kind"][] = ["Overview", "Feature", "Contract", "Part"];
  return [...changed, ...removed].sort((a, b) => ORDERED.indexOf(a.page.kind) - ORDERED.indexOf(b.page.kind));
};

/** The pages for the decision, so only of a proposal that waits. */
export const changedPages = (i: Input): ChangedPage[] => (isWaiting(i.snapshot) ? changesOf(i).map((c) => c.page) : []);
