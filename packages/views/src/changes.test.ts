import assert from "node:assert/strict";
import { test } from "node:test";
import { ChangedPageSchema, ContractPageSchema, FeaturePageSchema, PartPageSchema, SystemPageSchema, WordsSchema } from "@maket/contracts";
import type { ChangedPage, Description, Item, Unclear } from "@maket/contracts";
import { changedPages } from "./changes.ts";
import type { DashboardInput } from "./dashboard.ts";
import { approval, buildTask, example, getProposal, inputOf, part, question, waitsFor } from "./fixture.ts";
import { dashboard } from "./index.ts";

/** The input while the proposal `shown` waits for the owner. */
const proposing = (main: Description | null, shown: Description, o: { items?: Item[]; unclear?: Unclear[]; warnings?: DashboardInput["warnings"] } = {}): DashboardInput => {
  const s = waitsFor(o.items ?? [approval]);
  return inputOf({ main, shown, snapshot: { ...s, proposal: { ...s.proposal!, unclear: o.unclear ?? [] } }, warnings: o.warnings ?? [] });
};
const pagesOf = (main: Description | null, shown: Description): ChangedPage[] => {
  const pages = changedPages(proposing(main, shown));
  assert.deepEqual(ChangedPageSchema.array().parse(pages), pages);
  return pages;
};
const only = <T>(list: T[]): T => {
  assert.equal(list.length, 1, JSON.stringify(list));
  return list[0]!;
};
const plain = (text: string | null | undefined) => [{ text, look: "plain", to: null }];
const textOf = (line: { text: string }[] | null): string | null => (line === null ? null : line.map((i) => i.text).join(""));
const groupsOf = (p: ChangedPage) => Object.fromEntries(p.groups.map((g) => [g.title, g.items.map((i) => [i.mark, textOf(i.text), textOf(i.before)])]));

/** A description in which every field of every page has a value. */
const full: Description = {
  system: { ...example.system, rules: [{ id: "a", text: "A rule." }] },
  features: [{ ...example.features[1]!, parent: null, id: "add", rules: [{ id: "b", text: "Another rule." }], steps: getProposal, body: "It adds." }],
  parts: [
    { ...example.parts[0]!, repo: "one", uses: ["service"], commands: { test: "test", check: "check" }, rules: [{ id: "c", text: "A rule of a part." }] },
    example.parts[1]!, part("other"),
  ],
  contracts: [{ ...example.contracts[0]!, steps: buildTask }],
  decisions: [],
  words: { own: [{ word: "Note", means: "A short text." }], preferred: [{ write: "note", insteadOf: ["memo"] }] },
};
const steps = { ...getProposal, list: getProposal.list.slice(1) };

/** Another value for each field. The key `body` stands for the text below the header. */
const OTHER: { [kind: string]: { fields: string[]; change: (field: string) => Description; other: Record<string, unknown> } } = {
  Overview: {
    fields: Object.keys(SystemPageSchema.shape), change: (f) => ({ ...full, system: { ...full.system, [f]: OTHER["Overview"]!.other[f] } }),
    other: { title: "Better", purpose: "Another purpose.", rules: [], risks: [{ area: "money", paths: ["service/**"] }], endToEnd: null, body: "Another text." },
  },
  Feature: {
    fields: Object.keys(FeaturePageSchema.shape), change: (f) => ({ ...full, features: [{ ...full.features[0]!, [f]: OTHER["Feature"]!.other[f] }] }),
    other: { title: "Better", contracts: [], rules: [{ id: "b", text: "Better." }], behaviours: full.features[0]!.behaviours.slice(1), steps, body: "Another text." },
  },
  Contract: {
    fields: Object.keys(ContractPageSchema.shape), change: (f) => ({ ...full, contracts: [{ ...full.contracts[0]!, [f]: OTHER["Contract"]!.other[f] }] }),
    other: { title: "Better", producer: "other", consumers: [], stability: "deployed", steps: { diagram: "flow", list: buildTask.list.with(0, { ...buildTask.list[0]!, text: "Better." }) }, schema: {}, examples: [], body: "Another text." },
  },
  Part: {
    fields: Object.keys(PartPageSchema.shape), change: (f) => ({ ...full, parts: [{ ...full.parts[0]!, [f]: OTHER["Part"]!.other[f] }, ...full.parts.slice(1)] }),
    other: { title: "Better", stack: "Rust", repo: "two", paths: ["x/**"], tests: [], uses: [], commands: { test: "test", check: "better" }, rules: [], body: "Another text." },
  },
};

const isMarked = (p: ChangedPage): boolean => p.groups.some((g) => g.items.length > 0)
  || (p.diagram?.kind === "sequence" && (p.diagram.removed.length > 0 || p.diagram.rows.some((r) => r.mark !== null)))
  || (p.diagram?.kind === "flow" && (p.diagram.earlier.length > 0 || p.diagram.boxes.some((b) => b.mark !== null)));

test("every field of every page that a proposal changes is shown", () => {
  for (const [kind, { fields, change, other }] of Object.entries(OTHER)) {
    for (const field of fields.filter((f) => f !== "id" && f !== "parent")) {
      assert.ok(field in other, `This test does not know the field ${field} of ${kind} yet`);
      const page = only(pagesOf(full, change(field)));
      assert.deepEqual([page.kind, page.mark, isMarked(page)], [kind, "Changed", true], `${kind}: ${field}`);
      assert.notEqual(page.counts, "", `${kind}: ${field}`);
    }
  }
});

test("a field without a value before or after is new or removed, and another value shows the old one", () => {
  const { repo: _repo, ...without } = full.parts[0]!;
  const parts = (p: Description["parts"][number]): Description => ({ ...full, parts: [p, ...full.parts.slice(1)] });
  assert.deepEqual(groupsOf(only(pagesOf(parts(without), full))), { "Other fields": [["New", "Repository: one", null]] });
  assert.deepEqual(groupsOf(only(pagesOf(full, parts(without)))), { "Other fields": [["Removed", "Repository: one", null]] });
  const page = only(pagesOf(full, parts({ ...full.parts[0]!, commands: { test: "better", check: "check" }, uses: ["service", "other"] })));
  assert.deepEqual(groupsOf(page), { "Other fields": [["Changed", "Uses the code of: Notes service, The other", "Uses the code of: Notes service"], ["Changed", "Test command: better", "Test command: test"]] });
  assert.equal(page.counts, "2 changed fields");
});

test("behaviours, rules and paragraphs are compared one by one, in the order of the groups", () => {
  const before = { ...full.features[0]!, body: "One.\n\nTwo.\n\n- A\n- B" };
  const [first, second, ...rest] = before.behaviours;
  const after = { ...before, rules: [], behaviours: [{ ...first!, text: "Better." }, { ...second!, parts: ["cli"] }, ...rest.slice(0, 1), { id: "add/9", parts: [], text: "It is new." }], body: "One.\n\nThree.\n\n- A\n- C" };
  const page = only(pagesOf({ ...full, features: [before] }, { ...full, features: [after] }));
  assert.deepEqual(page.groups.map((g) => g.title), ["Behaviours", "Rules", "Text"]);
  assert.deepEqual(groupsOf(page), {
    "Behaviours": [
      ["Changed", "Better.", first!.text], ["Changed", `${second!.text} Built by: Command line tool.`, "Built by: Notes service."],
      ["New", "It is new.", null], ["Removed", rest[1]!.text, null],
    ],
    "Rules": [["Removed", "Another rule.", null]],
    "Text": [["New", "Three.", null], ["New", "C", null], ["Removed", "Two.", null], ["Removed", "B", null]],
  });
  assert.equal(page.counts, "1 new behaviour, 2 changed behaviours, 1 removed behaviour, 1 removed rule, 2 new paragraphs, 2 removed paragraphs");
});

test("when two rules have the same id, one that goes away or changes is shown as it is", () => {
  const withRules = (...texts: string[]): Description => ({ ...full, system: { ...full.system, rules: texts.map((text) => ({ id: "privacy", text })) } });
  const rulesOf = (before: string[], after: string[]) => groupsOf(only(pagesOf(withRules(...before), withRules(...after))))["Rules"];
  assert.deepEqual(rulesOf(["No text in the log.", "No names in the log."], ["No names in the log."]), [["Removed", "No text in the log.", null]]);
  assert.deepEqual(rulesOf(["No text in the log.", "No names in the log."], ["No text in the log."]), [["Removed", "No names in the log.", null]]);
  assert.deepEqual(rulesOf(["One.", "Two."], ["Better.", "Two."]), [["Changed", "Better.", "One."]]);
  assert.deepEqual(rulesOf(["One."], ["One.", "Two."]), [["New", "Two.", null]]);
  assert.deepEqual(rulesOf(["One.", "Two."], ["Two.", "One."]), [["Changed", "Only their order changes.", null]]);
});

test("when two risk areas have the same name, the paths of one that goes away are shown", () => {
  const withRisks = (...paths: string[]): Description => ({ ...full, system: { ...full.system, risks: paths.map((path) => ({ area: "sign-in", paths: [path] })) } });
  assert.deepEqual(groupsOf(only(pagesOf(withRisks("a/**", "b/**"), withRisks("b/**")))), { "Other fields": [["Removed", "Risk area “sign-in”: a/**", null]] });
});

test("another address of a link that can't be opened is shown", () => {
  const withText = (body: string): Description => ({ ...full, system: { ...full.system, body } });
  assert.deepEqual(groupsOf(only(pagesOf(withText("See [the server](http://a.example)."), withText("See [the server](http://b.example)."))))["Text"],
    [["New", "See the server (http://b.example).", null], ["Removed", "See the server (http://a.example).", null]]);
});

test("only the order of behaviours or paragraphs changes", () => {
  const [f] = full.features;
  const page = only(pagesOf({ ...full, features: [{ ...f!, body: "One.\n\nTwo." }] }, { ...full, features: [{ ...f!, behaviours: f!.behaviours.toReversed(), body: "Two.\n\nOne." }] }));
  assert.deepEqual(groupsOf(page), { Behaviours: [["Changed", "Only their order changes.", null]], Text: [["Changed", "Only their order changes.", null]] });
  assert.equal(page.counts, "another order of the behaviours, another order of the paragraphs");
});

test("only the order of the steps changes", () => {
  const [a, b, ...rest] = getProposal.list;
  const page = only(pagesOf(full, { ...full, features: [{ ...full.features[0]!, steps: { ...getProposal, list: [b!, a!, ...rest] } }] }));
  assert.ok(page.diagram?.kind === "sequence");
  assert.deepEqual(page.diagram.rows.flatMap((r) => (r.mark === null ? [] : [[r.mark, textOf(r.before)]])), [["Changed", "This was step 2."]]);
  assert.deepEqual([page.groups, page.counts], [[], "1 changed step"]);
});

test("a page that gets its first diagram, another kind of diagram or none says so", () => {
  const [{ steps: _steps, ...without }] = full.features as [Description["features"][number]];
  const as = (f: Description["features"][number]): Description => ({ ...full, features: [f] });
  assert.deepEqual([only(pagesOf(as(without), full))].map((p) => [p.counts, p.diagram?.kind, p.groups]), [["new diagram", "sequence", []]]);
  assert.deepEqual([only(pagesOf(full, as({ ...without, steps: buildTask })))].map((p) => [p.counts, p.diagram?.kind, p.groups]), [["new diagram", "flow", []]]);
  const gone = only(pagesOf(full, as(without)));
  assert.deepEqual([gone.counts, gone.diagram, groupsOf(gone)], ["removed diagram", null, { "Other fields": [["Removed", "The diagram with 10 steps", null]] }]);
});

test("who acts from outside is shown when it changes", () => {
  const page = only(pagesOf(full, { ...full, features: [{ ...full.features[0]!, steps: { ...getProposal, outside: ["You", "Agent", "runner"] } }] }));
  assert.deepEqual(groupsOf(page), { "Other fields": [["Changed", "Acts from outside: You, Agent, runner", "Acts from outside: You, Agent"]] });
});

test("an example and the rules for the data show what differs, and not everything again", () => {
  const [c] = full.contracts;
  const [add, empty] = c!.examples;
  const after: Description = { ...full, contracts: [{
    ...c!, examples: [{ name: "add", value: { ...(add!.value as object), response: { status: 200, body: { id: "1", at: "now" } } } }, empty!, { name: "add-long", value: [1] }],
    schema: { ...(c!.schema as { properties: object }), required: ["request"], title: "Notes" },
  }] };
  const page = only(pagesOf(full, after));
  assert.deepEqual(groupsOf(page), {
    "Examples": [
      ["Changed", "Add, response.status: 200", "201"], ["New", "Add, response.body.at: \"now\"", null], ["New", "Add long: [1]", null],
      ["Removed", "List: {\"request\":{\"method\":\"GET\",\"path\":\"/notes\",\"body\":null},\"response\":{\"status\":200,\"body\":[{\"id\":\"1\",\"text\":\"Buy milk\"},{\"id\":\"2\",\"text\":\"Call Ana\"}]}}", null],
    ],
    "Rules for the data": [["Changed", "required: [\"request\"]", "[\"request\",\"response\"]"], ["New", "title: \"Notes\"", null]],
  });
  // Two places in one example are one changed example.
  assert.equal(page.counts, "1 new example, 1 changed example, 1 removed example, 1 new rule for the data, 1 changed rule for the data");
});

test("a long value is cut, and the page shows all of it", () => {
  const long = "x".repeat(500);
  const page = only(pagesOf(full, { ...full, contracts: [{ ...full.contracts[0]!, schema: { ...(full.contracts[0]!.schema as object), description: long } }] }));
  const text = textOf(page.groups[0]!.items[0]!.text)!;
  assert.ok(text.length < 260 && text.endsWith("…"), text);
});

test("a page that did not change is not in the list, also when the agent returned it", () => {
  assert.deepEqual(pagesOf(full, structuredClone(full)), []);
  const reordered = structuredClone(full);
  reordered.contracts[0]!.examples[0]!.value = Object.fromEntries(Object.entries(full.contracts[0]!.examples[0]!.value as object).reverse());
  assert.deepEqual(pagesOf(full, reordered), []);
});

test("a new page has no marks inside, and says how much it holds", () => {
  const pages = pagesOf(null, full);
  assert.deepEqual(pages.map((p) => [p.kind, p.title, p.mark, p.counts, p.to]), [
    ["Overview", "Notes", "New", "1 rule", "#/overview"],
    ["Feature", "Add a note", "New", "10 steps, 4 behaviours, 1 rule", "#/feature/add"],
    ["Contract", "Notes API", "New", "11 steps, 3 examples", "#/contract/notes-api"],
    ["Part", "Command line tool", "New", "1 rule", "#/part/cli"],
    ["Part", "Notes service", "New", "Text", "#/part/service"],
    ["Part", "The other", "New", "Text", "#/part/other"],
  ]);
  assert.ok(pages.every((p) => p.groups.length === 0));
  assert.ok(pages[1]!.diagram?.kind === "sequence" && pages[1]!.diagram.rows.every((r) => r.mark === null));
});

test("[request.decide/8] the glossary shows each word that is new, has another meaning or goes away", () => {
  const glossaryFrom = (main: Description | null, words: Description["words"]) => dashboard(proposing(main, { ...full, words })).decision!.glossary;
  // Every field of words.yaml is in the glossary.
  assert.deepEqual(Object.keys(WordsSchema.shape), ["own", "preferred"]);
  assert.deepEqual(glossaryFrom(null, full.words), {
    words: [{ word: "Note", means: "A short text.", mark: "New", before: null }], preferred: [{ write: "note", insteadOf: ["memo"], mark: "New", before: null }],
  });
  assert.equal(glossaryFrom(full, structuredClone(full.words)), null);
  assert.deepEqual(glossaryFrom(full, { own: [{ word: "Note", means: "Better." }, { word: "Id", means: "A number." }], preferred: [{ write: "note", insteadOf: ["memo", "text"] }] }), {
    words: [{ word: "Note", means: "Better.", mark: "Changed", before: "A short text." }, { word: "Id", means: "A number.", mark: "New", before: null }],
    preferred: [{ write: "note", insteadOf: ["memo", "text"], mark: "Changed", before: ["memo"] }],
  });
  assert.deepEqual(glossaryFrom(full, { own: [], preferred: [] }), {
    words: [{ word: "Note", means: "A short text.", mark: "Removed", before: null }], preferred: [{ write: "note", insteadOf: ["memo"], mark: "Removed", before: null }],
  });
  // The words are no page.
  assert.deepEqual(pagesOf(full, { ...full, words: { own: [], preferred: [] } }), []);
});

test("a removed page is in the list, and its address is null", () => {
  const page = only(pagesOf(full, { ...full, features: [] }));
  assert.deepEqual([page.title, page.mark, page.to, page.diagram, page.counts], ["Add a note", "Removed", null, null, "10 steps, 4 behaviours, 1 rule"]);
  assert.deepEqual(page.groups.map((g) => [g.title, g.items.length, g.items.every((i) => i.mark === "Removed")]), [["Behaviours", 4, true], ["Rules", 1, true], ["Text", 1, true]]);
});

test("the text of a header is read as Markdown, with the links of its page", () => {
  const [f] = example.features.slice(1);
  const shown = { ...example, features: example.features.with(1, { ...f!, rules: [{ id: "x", text: "See [Notes](feature.md) and `code`." }] }) };
  assert.deepEqual(only(pagesOf(example, shown)).groups[0]!.items[0]!.text, [
    { text: "See ", look: "plain", to: null }, { text: "Notes", look: "plain", to: "#/feature/notes" }, { text: " and ", look: "plain", to: null }, { text: "code", look: "code", to: null }, { text: ".", look: "plain", to: null },
  ]);
});

test("what the reader did not understand stands at its page, and at the decision when the page is not in the list", () => {
  const shown = { ...full, features: [{ ...full.features[0]!, title: "Better" }] };
  const unclear = [{ page: "features/add/feature.md", text: "It could not answer: Who?" }, { page: "decisions/0001.md", text: "It did not understand: X" }];
  const warnings = [{ where: "features/add/feature.md", what: "The page has 450 words" }, { where: "system.md", what: "The page has 700 words" }];
  const input = proposing(full, shown, { unclear, warnings });
  assert.deepEqual(only(changedPages(input)).notes, ["Not clear: It could not answer: Who?", "The page has 450 words."]);
  const { decision } = dashboard(input);
  assert.deepEqual([decision!.unclear, decision!.pages], [["Not clear in decisions/0001.md: It did not understand: X"], changedPages(input)]);
});

test("a proposal that has only questions shows its pages too, and nothing is shown when no proposal waits", () => {
  const shown = { ...full, features: [{ ...full.features[0]!, title: "Better" }] };
  assert.equal(changedPages(proposing(full, shown, { items: [question] })).length, 1);
  assert.deepEqual(changedPages(inputOf({ main: full, shown })), []);
  assert.deepEqual(textOf(only(changedPages(proposing(full, shown))).groups[0]!.items[0]!.text), textOf([{ text: "Title: Better" }]));
  assert.deepEqual(only(changedPages(proposing(full, shown))).groups[0]!.items[0]!.before, plain("Title: Add a note"));
});

test("a new title of a page does not change the pages that name it", () => {
  const shown = { ...full, parts: full.parts.map((p) => (p.id === "service" ? { ...p, title: "Better" } : p)), contracts: full.contracts.map((c) => ({ ...c, title: "Better" })) };
  assert.deepEqual(pagesOf(full, shown).map((p) => [p.kind, p.counts]), [["Contract", "1 changed field"], ["Part", "1 changed field"]]);
});

test("a behaviour that gets another part says who builds it now, and another order of its parts is no change", () => {
  const before = { ...full.features[0]!, rules: [] };
  const [first, ...rest] = before.behaviours;
  const pagesWith = (...parts: string[]) => pagesOf({ ...full, features: [{ ...before, behaviours: [{ ...first!, parts: ["service", "cli"] }, ...rest] }] }, { ...full, features: [{ ...before, behaviours: [{ ...first!, parts }, ...rest] }] });
  assert.deepEqual(groupsOf(only(pagesWith("service"))), { "Behaviours": [["Changed", `${first!.text} Built by: Notes service.`, "Built by: Notes service and Command line tool."]] });
  assert.deepEqual(pagesWith("cli", "service"), []);
});
