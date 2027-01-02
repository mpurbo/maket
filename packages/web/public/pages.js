// Draws one page of the description, and what a proposal changes on a page.
import { beforeNode, classOf, diagram, markNode, modules, stillStructure } from "./diagrams.js";
import { blocks, button, h, heading, link, links, onDemand, rich, table } from "./nodes.js";
import { CONTRACT, healthRows, SAYS } from "./words.js";

const statusNode = (status) => h("span", { class: `st ${classOf(status)}` }, status);
const sub = (text) => h("p", { class: "sub" }, text);

/** A section of a page, or nothing when it has no content. */
const list = (title, items, make, explain = null) => (items.length === 0 ? null : [heading(title, items.length), explain === null ? null : sub(explain), make(items)]);

export const featureRows = (rows) => h("ul", { class: "card rows wide" }, rows.map((f) => h("li", {},
  h("span", {}, link(f)), h("span", {}, links(f.parts)), f.status === null ? h("span", { class: "quiet" }, "No behaviours") : statusNode(f.status))));

export const contractRows = (rows) => h("ul", { class: "card rows wide" }, rows.map((c) => h("li", {},
  h("span", {}, link(c)),
  h("span", { class: "quiet" }, "Provided by ", c.provider === null ? "an external system" : link(c.provider)),
  h("span", { class: "quiet" }, c.users.length === 0 ? "Not used by a part" : ["Used by ", links(c.users)]))));

export const contractNodes = (rows) => list("Contracts", rows, contractRows, CONTRACT);

export const temporaryCards = (temporary) => temporary.map((t) => {
  const line = (name, text) => (text === null || text === "" ? null : [h("dt", {}, name), h("dd", {}, text)]);
  return h("article", { class: "card temp" }, h("h3", {}, t.title), h("dl", {}, line("Effect", t.effect), line("Part", t.parts.join(", ")), line("To replace it", t.todo)));
});

/** `third` gives what stands beside a behaviour: its part, or its feature. */
const behaviourRows = (rows, third) => h("ul", { class: "card rows" }, rows.map((b) => h("li", {},
  h("span", {}, markNode(b.mark), rich(b.text), beforeNode(b.before)), h("span", { class: "quiet" }, third(b)), statusNode(b.status))));

/** Each behaviour with its number, and beside it a line for each part with the status there. */
const sharedRows = (rows) => h("ol", { class: "card rows both" }, rows.map((b) => h("li", {},
  h("span", {}, markNode(b.mark), `${b.number}. `, rich(b.text), beforeNode(b.before)),
  h("ul", {}, b.parts.length === 0
    ? h("li", {}, h("span", { class: "quiet" }, "All parts together"), statusNode(b.status))
    : b.parts.map((p) => h("li", {}, link(p.part), statusNode(p.status)))))));

/** The behaviours of a feature. A page without a shared behaviour needs only one line for each. */
const featureBehaviours = (rows) => (rows.every((b) => b.parts.length < 2)
  ? list("Behaviours", rows, (all) => behaviourRows(all, (b) => (b.parts.length === 0 ? "All parts together" : link(b.parts[0].part))), "Maket proves each of these sentences with tests.")
  : [
    list("Behaviours", rows, sharedRows, "A behaviour that two apps must have stands here once. Each part has its own test and its own status."),
    h("p", { class: "explain" }, "The feature is “Complete” when every behaviour is complete in each of its parts."),
  ]);

const ruleNodes = (rules) => list("Rules", rules, (all) => h("ul", { class: "card rows single" }, all.map((r) => h("li", {}, h("span", {}, rich(r))))));

const stepNodes = (view) => (view === null ? null : [heading("What happens"), h("div", { class: "card" }, diagram(view))]);

const codes = (texts) => texts.map((t, i) => [i === 0 ? null : ", ", h("code", { class: "in" }, t)]);

/** The top of every page. `chip` is a status: its words, and the name of its look. */
export const top = ({ kind, title, back, above = null, chip = null, notice = null, text = [], explain = null }) => h("header", {},
  h("p", {}, h("a", { class: "back", href: "#/" }, `Back to ${back}`)),
  h("p", { class: "kind" }, kind, above === null ? null : [", part of ", link(above)]),
  h("div", { class: "titled" }, h("h1", { id: "page-title", tabindex: "-1" }, title), chip === null ? null : h("span", { class: `chip ${classOf(chip.kind)}` }, chip.words)),
  notice === null ? null : h("p", { class: "notice" }, notice),
  text.length === 0 ? null : h("div", { class: "reading" }, blocks(text)),
  explain === null ? null : h("p", { class: "explain" }, explain));

const CONTENT = {
  Overview: (v) => [
    ruleNodes(v.rules),
    list("Features", v.features, featureRows),
    list("Parts", v.parts, (parts) => h("ul", { class: "card rows single" }, parts.map((p) => h("li", {}, h("span", {}, link(p)))))),
    contractNodes(v.contracts),
    list("Decisions", v.decisions, (all) => h("div", { class: "card" }, all.map((d, i) => onDemand(`page-decision:${i}`, d.title, h("div", { class: "reading" }, blocks(d.text)))))),
  ],
  Feature: (v) => [
    stepNodes(v.diagram),
    ruleNodes(v.rules),
    featureBehaviours(v.behaviours),
    list("Detail pages", v.details, featureRows),
    list("Temporary solutions", v.temporary, temporaryCards),
    contractNodes(v.contracts),
  ],
  Contract: (v) => {
    const [sender, answerer] = [v.users.length === 1 ? v.users[0].title : "A user", v.provider === null ? "The external system" : v.provider.title];
    const example = (name, text) => h("div", {}, name === null ? null : h("p", { class: "kind" }, name), h("pre", { class: "output" }, text));
    return [
      heading("Who uses it"),
      h("div", { class: "card" }, v.structure.boxes.length === 0 ? null : stillStructure(v.structure),
        h("p", { class: "quiet" }, "Provided by ", v.provider === null ? "an external system" : link(v.provider), ". ", v.users.length === 0 ? "Not used by a part." : ["Used by ", links(v.users), "."])),
      stepNodes(v.diagram),
      list("What is sent, and what is answered", v.examples, (all) => all.map((e) => h("article", { class: `card exchange${e.sends === null ? " single" : ""}` }, h("h3", {}, e.title),
        e.sends === null ? example(null, e.answers) : [example(`${sender} sends`, e.sends), example(`${answerer} answers`, e.answers)]))),
      h("div", { class: "after" }, onDemand("page-schema", "Show the exact rules for the data", h("pre", { class: "output" }, v.schema))),
      list("Features that use it", v.features, featureRows),
    ];
  },
  Part: (v) => [
    list("What it does", v.behaviours, (all) => behaviourRows(all, (b) => link(b.feature)), "The behaviours of all features that this part builds."),
    ruleNodes(v.rules),
    v.modules === null ? null : [heading("Modules", v.modules.boxes.length), h("div", { class: "card" }, modules(v.modules))],
    contractNodes(v.contracts),
    heading("Code"),
    h("div", { class: "card" }, h("p", {}, v.stack, ", in the files ", codes(v.paths), "."), h("p", { class: "quiet" }, v.imports)),
  ],
};

const chipOf = (v) => (v.kind === "Part" ? { words: v.words, kind: v.status } : v.kind === "Feature" && v.status !== null ? { words: v.status, kind: v.status } : null);

/** One page of the description, as `GET /api/page/<id>` gives it. */
export const pageNodes = (view) => [
  top({ kind: view.kind, title: view.title, back: view.project, above: view.parent ?? null, chip: chipOf(view), notice: view.notice, text: view.text, explain: view.kind === "Contract" ? CONTRACT : null }),
  h("main", {}, CONTENT[view.kind](view)),
  h("p", { class: "source" }, "This page is the file ", h("code", { class: "in" }, view.file), " in your project."),
];

/** The page for an address that leads to nothing. */
export const nothingNodes = (text = "This page does not exist, or it was removed.") => [top({ kind: "Page", title: "Nothing here", back: "the Build Dashboard" }), h("main", {}, h("p", { class: "after" }, text))];

/** The numbers of the run, and what the reviews found. */
export const healthNodes = (health) => {
  const { findings } = health.reviews;
  const rows = healthRows(health).map((r) => h("tr", {}, h("th", { scope: "row" }, r.name), h("td", { class: "value" }, r.value), h("td", { class: "quiet" }, r.text)));
  return [
    top({ kind: "Build Dashboard", title: "Run health", back: "the Build Dashboard", explain: "These numbers count everything since the run data of this project began." }),
    h("main", {},
      h("div", { class: "card after" }, h("table", { class: "health" }, h("tbody", {}, rows))),
      heading("What reviews found"),
      sub(findings.length === 0 ? "No review has found anything." : "The latest findings, the newest first."),
      findings.length === 0 ? null : h("ul", { class: "card rows single" }, findings.map((f) => h("li", {}, h("span", {}, f)))),
      heading("What you said about Maket's questions"),
      sub(health.feedback.length === 0 ? `You have not pressed “${SAYS["not-needed"]}” or “${SAYS["should-have-told"]}” yet.`
        : "Your answers are collected here, so that you can change the rules for what Maket asks. Maket never changes them itself."),
      health.feedback.length === 0 ? null : h("div", { class: "card" }, table(["What you said", "About", "Request"], health.feedback.map((f) => [f.says, f.about, f.request])))),
  ];
};

// ---------------------------------------------------------------- what a proposal changes

/** So many changes of one group are shown at once. */
const MAX_ITEMS = 12;

const groupNode = ({ title, items }) => {
  const nodes = items.map((i) => h("li", {}, markNode(i.mark), h("span", {}, rich(i.text), beforeNode(i.before))));
  const rest = nodes.slice(MAX_ITEMS);
  for (const node of rest) node.hidden = true;
  const more = rest.length === 0 ? null : button(`Show ${rest.length} more`, () => {
    for (const node of rest) node.hidden = false;
    // The button goes away, so the focus moves to the first text that it showed.
    rest[0].tabIndex = -1;
    rest[0].focus();
    more.remove();
  });
  return [h("p", { class: "label-line" }, title), h("ul", { class: "marked" }, nodes), more];
};

const noteNode = (note) => {
  const [, first, rest] = /^(Not clear[^:]*:)([^]*)$/.exec(note) ?? [null, "", note];
  return h("p", { class: "notice" }, h("b", {}, first), rest);
};

/** What happens to one page, below the table. A page about which the table says everything has none. */
const changedPageNode = (page) => (page.notes.length + page.groups.length === 0 && page.diagram === null ? null : h("section", { class: "page-change" },
  h("div", { class: "titled" }, h("h4", {}, link(page)), h("span", { class: "quiet" }, page.kind)),
  page.notes.map(noteNode),
  page.diagram === null ? null : [h("p", { class: "label-line" }, "What happens"), diagram(page.diagram)],
  page.groups.map(groupNode)));

/** All pages that a proposal changes, and what is not clear on other pages. */
const changedPagesNode = ({ pages, unclear }) => (pages.length + unclear.length === 0 ? null : h("div", { class: "more" },
  h("h3", {}, "What this proposal changes"),
  pages.length === 0 ? null : table(["Name", "Type", "Change", "Contents"], pages.map((p) => [link(p), p.kind, markNode(p.mark), p.counts])),
  unclear.map(noteNode),
  pages.map(changedPageNode)));

/** What a proposal does to the words of the project. */
const glossaryNode = ({ glossary }) => (glossary === null ? null : h("div", { class: "more" },
  h("h3", {}, "Glossary"),
  glossary.words.length === 0 ? null : table(["Word", "Meaning", "Change"], glossary.words.map((w) => [h("b", {}, w.word), [w.means, beforeNode(w.before)], markNode(w.mark)])),
  glossary.preferred.length === 0 ? null : table(["Write", "Do not write", "Change"], glossary.preferred.map((w) => [h("b", {}, w.write), [w.insteadOf.join(", "), beforeNode(w.before === null ? null : w.before.join(", "))], markNode(w.mark)]))));

/** What a proposal does to the description, or nothing when it changes no page and no word. */
export const proposalNodes = (decision) => [changedPagesNode(decision), glossaryNode(decision)].filter(Boolean);
