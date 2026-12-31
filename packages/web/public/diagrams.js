// Draws the diagrams. The server gives every position, and this file computes none.
import { blocks, h, link, rich, svg } from "./nodes.js";

const KIND_CLASSES = {
  "Planned": "planned", "Building": "building", "Temporary solution": "temporary", "Complete": "complete", "No record": "no-record", "No features": "planned",
  "New": "new", "Changed": "new", "Removed": "removed", "No change": "planned", "External system": "planned",
  "Later": "building",
  "Checked": "complete", "Only a person can do this": "building",
};
export const classOf = (words) => KIND_CLASSES[words] ?? "planned";
export const isMarked = (mark) => mark !== null && mark !== "No change";
/** What a person sees and hears before a text that a proposal changes. */
export const markNode = (mark) => (isMarked(mark) ? h("em", { class: `mark ${classOf(mark)}` }, mark) : null);
export const beforeNode = (text) => (text === null || text === "" ? null : h("span", { class: "old" }, "Before: ", typeof text === "string" ? text : rich(text)));

/** A text for a person who can't see the lines of a diagram. */
const unseen = (text) => h("span", { class: "unseen" }, text);
const scroll = (name, ...content) => h("div", { class: "scroll", tabindex: "0", role: "group", "aria-label": name }, content);
const size = ({ x, y, width, height }) => ({ left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });

const picture = ({ width, height }) => svg("svg", { width, height, "aria-hidden": "true" });
const lineNodes = ({ path, head }, kind = "") => [svg("path", { d: path, class: `line${kind}` }), svg("path", { d: head, class: `head${kind}` })];

// ---------------------------------------------------------------- the parts and their contracts

/** The box that is selected in the main diagram. It stays selected after a refresh, when it still exists. */
let selectedBox = null;

const detailNodes = (box) => {
  if (box === undefined) return [h("p", { class: "quiet" }, "Select a part to show its features and connections.")];
  const list = (title, items) => (items.length === 0 ? null : h("div", {}, h("h4", {}, title), h("ul", {}, items)));
  return [
    h("h3", {}, box.title),
    h("div", { class: "reading" }, blocks(box.text)),
    h("div", { class: "cols" },
      list("Features", box.features.map((f) => h("li", {}, f.title, h("span", { class: `st ${classOf(f.words)}` }, f.words)))),
      list("Uses", box.uses.map((u) => h("li", {}, u.title, h("span", { class: "quiet" }, `from ${u.from}`)))),
      list("Provides", box.provides.map((p) => h("li", {}, p.title, h("span", { class: "quiet" }, `to ${p.to.join(", ")}`))))),
    // An external system has no page.
    box.isExternal ? null : h("p", { class: "to-page" }, link({ title: `Open the page of ${box.title}`, to: `#/part/${encodeURIComponent(box.id)}` })),
  ].filter(Boolean);
};

const legend = ({ shows, boxes }) => {
  const kinds = boxes.map((b) => b.kind);
  const marks = [...kinds, ...boxes.flatMap((b) => b.rows.map((r) => r.mark))];
  const entries = shows === "changes"
    ? [["new", "New or changed in this proposal"], ...(marks.includes("Removed") ? [["removed", "Removed by this proposal"]] : [])]
    : [
      ["planned", "Planned"], ["building", "Building"], ["temporary", "Temporary solution"], ["complete", "Complete"],
      ...(kinds.includes("No record") ? [["no-record", "No record: Maket has no test result for at least one feature. The code may exist."]] : []),
    ];
  return h("div", { class: "legend" },
    h("span", {}, "→ means “uses”. The arrow points to the contract, inside the part that provides it."),
    entries.map(([kind, words]) => h("span", {}, h("i", { class: kind }), words)));
};

const boxContent = (box) => [
  h("span", { class: "top" }, h("span", { class: "title" }, box.title), h("span", { class: "status" }, box.words)),
  box.rows.map((r) => h("span", { class: `contract${isMarked(r.mark) ? ` ${classOf(r.mark)}` : ""}` }, h("span", { class: "title" }, r.title), isMarked(r.mark) ? h("em", {}, r.mark) : null)),
];

const drawnLinesOf = (structure, svgNode) => structure.lines.map((line) => {
  const group = svg("g", {});
  group.append(...lineNodes(line, isMarked(line.mark) ? ` ${classOf(line.mark)}` : ""));
  svgNode.append(group);
  return { line, group };
});

const framed = (structure, svgNode, nodes) =>
  h("div", { class: "scroll" }, h("div", { class: "diagram", style: { width: `${structure.width}px`, height: `${structure.height}px` } }, svgNode, nodes));
const boxClass = (box) => `part ${classOf(box.kind)}${box.isExternal ? " external" : ""}`;

/** The diagram of the Build Dashboard. A click on a part shows its connections. */
export const structure = (s) => {
  const { boxes, lines } = s;
  const lineLayer = picture(s);
  const drawnLines = drawnLinesOf(s, lineLayer);
  const drawnBoxes = boxes.map((box) => ({
    box,
    node: h("button", { type: "button", id: `box:${box.id}`, class: boxClass(box), style: size(box), onclick: () => { selectedBox = selectedBox === box.id ? null : box.id; mark(); } }, boxContent(box)),
  }));
  const detail = h("div", { "class": "detail", "aria-live": "polite" });

  /** Shows the selection, without drawing the boxes again. */
  const mark = () => {
    const selected = boxes.find((b) => b.id === selectedBox);
    const isLit = (line) => selected !== undefined && (line.user === selected.id || line.provider === selected.id);
    const near = new Set([selected?.id, ...lines.filter(isLit).flatMap((l) => [l.user, l.provider])]);
    for (const { box, node } of drawnBoxes) {
      node.setAttribute("aria-pressed", String(box.id === selected?.id));
      node.classList.toggle("dim", selected !== undefined && !near.has(box.id));
    }
    for (const { line, group } of drawnLines) {
      group.classList.toggle("lit", isLit(line));
      group.classList.toggle("dim", selected !== undefined && !isLit(line));
      // The highlighted lines stand above the others.
      if (isLit(line)) lineLayer.append(group);
    }
    detail.replaceChildren(...detailNodes(selected));
  };
  mark();
  return h("div", {}, framed(s, lineLayer, drawnBoxes.map((b) => b.node)), legend(s), detail);
};

/** The same diagram without a selection, for the page of a contract. */
export const stillStructure = (s) => {
  const lineLayer = picture(s);
  drawnLinesOf(s, lineLayer);
  return framed(s, lineLayer, s.boxes.map((box) => h("div", { class: `${boxClass(box)} still`, style: size(box) }, boxContent(box))));
};

// ---------------------------------------------------------------- the steps of a page

/** The width of one column, in pixels. */
const LANE = 112;

const markLegend = (marks) => [
  marks.some((m) => m === "New" || m === "Changed") ? h("span", {}, h("i", { class: "new" }), "New or changed in this proposal") : null,
];

/** The text of each step stands beside its arrow, so it is never cut and never crosses a line. */
const sequence = ({ lanes, rows, removed }) => {
  const middle = (lane) => (lane + .5) * LANE;
  const loops = rows.flatMap((r, i) => (r.back === null ? [] : [{ first: rows.findIndex((other) => other.number === r.back), last: i }]));
  const grid = h("div", { class: "sequence", role: "list", style: { gridTemplateColumns: `var(--say) ${lanes.length * LANE}px repeat(${loops.length}, 20px)` } });
  grid.append(h("div", { "class": "lane-heads", "aria-hidden": "true", "style": { gridColumn: "2", gridRow: "1", gridTemplateColumns: `repeat(${lanes.length}, 1fr)` } },
    lanes.map((l) => h("span", { class: l.isOutside ? "outside" : "" }, l.title))));
  rows.forEach((r, i) => {
    const gridRow = String(i + 2);
    const kind = `${isMarked(r.mark) ? " new" : ""}${r.back === null ? "" : " again"}`;
    const who = r.from === null ? null : unseen(r.from === r.to || r.to === null ? `${lanes[r.from].title}: ` : `${lanes[r.from].title} to ${lanes[r.to].title}: `);
    grid.append(h("div", { class: `say${kind}`, role: "listitem", style: { gridColumn: "1", gridRow } },
      r.number === null ? null : h("b", {}, String(r.number)),
      h("span", {}, markNode(r.mark), who, rich(r.text), r.back === null ? null : ` Back to step ${r.back}.`, beforeNode(r.before))));
    const cells = lanes.map((_, lane) => h("i", { class: "life", style: { left: `${middle(lane)}px` } }));
    if (r.from !== null && (r.to === null || r.to === r.from)) cells.push(h("i", { class: "alone", style: { left: `${middle(r.from)}px` } }));
    else if (r.from !== null) {
      const [a, b] = [middle(r.from), middle(r.to)];
      cells.push(h("i", { class: `arrow ${b > a ? "right" : "left"}`, style: { left: `${Math.min(a, b)}px`, width: `${Math.abs(b - a)}px` } }));
    }
    grid.append(h("div", { "class": `lanes${kind}`, "aria-hidden": "true", "style": { gridColumn: "2", gridRow } }, cells));
  });
  loops.forEach(({ first, last }, n) => {
    // Two lines that lead to the same step have their arrows below each other.
    const above = loops.slice(0, n).filter((l) => l.first === first).length;
    grid.append(h("i", { "class": "loop", "aria-hidden": "true", "style": { gridColumn: `3 / ${4 + n}`, gridRow: `${first + 2} / ${last + 3}`, margin: `${Math.max(4, 30 - above * 16)}px 0 22px 0`, zIndex: String(Math.max(1, 9 - n)) } }));
  });
  return [
    scroll("The steps, with an arrow from the one who acts to the one who receives", grid),
    h("div", { class: "legend" },
      h("span", {}, "Read it from top to bottom. An arrow goes from the one who acts to the one who receives."),
      lanes.some((l) => l.isOutside) ? h("span", {}, h("i", { class: "outside" }), "Not built by this project") : null,
      markLegend(rows.map((r) => r.mark))),
    removed.length === 0 ? null : [h("p", { class: "label-line" }, "Removed steps"), h("ul", { class: "marked" }, removed.map((text) => h("li", {}, markNode("Removed"), h("span", {}, rich(text)))))],
  ];
};

const LOOKS = { step: "", question: " asks", complete: " good", failed: " bad" };

const flow = (view) => {
  const lineLayer = picture(view);
  for (const line of view.lines) lineLayer.append(...lineNodes(line));
  const textOf = (id) => view.boxes.find((b) => b.id === id)?.text ?? "";
  const follows = (box) => view.lines.filter((l) => l.from === box.id && l.label !== null).map((l) => unseen(` ${l.label} leads to: ${textOf(l.to)}`));
  return [
    scroll("The steps as boxes, with a line to each step that can follow", h("div", { class: "flow", style: { width: `${view.width}px`, height: `${view.height}px` } }, lineLayer,
      view.boxes.map((b) => h("div", { class: `box${LOOKS[b.look]}${isMarked(b.mark) ? " new" : ""}`, style: size(b) }, h("span", {}, isMarked(b.mark) ? unseen(`${b.mark}: `) : null, b.text, follows(b)))),
      view.lines.filter((l) => l.label !== null).map((l) => h("span", { "class": "label", "aria-hidden": "true", "style": { left: `${l.x}px`, top: `${l.y}px` } }, l.label)))),
    view.boxes.some((b) => isMarked(b.mark)) ? h("div", { class: "legend" }, markLegend(view.boxes.map((b) => b.mark))) : null,
    view.earlier.length === 0 ? null : [h("p", { class: "label-line" }, "Changed and removed steps"),
      h("ul", { class: "marked" }, view.earlier.map((e) => h("li", {}, markNode(e.mark), h("span", {}, e.text, beforeNode(e.before)))))],
  ];
};

/** The steps of a page, as a sequence or as a flow. */
export const diagram = (view) => h("div", {}, view.kind === "sequence" ? sequence(view) : flow(view));

/** The modules of a part. Each box leads to the page of its module. */
export const modules = (view) => {
  const lineLayer = picture(view);
  for (const line of view.lines) lineLayer.append(...lineNodes(line));
  return h("div", {},
    h("div", { class: "scroll" }, h("div", { class: "diagram", style: { width: `${view.width}px`, height: `${view.height}px` } }, lineLayer,
      view.boxes.map((b) => h("a", { class: "part module", href: b.to, style: size(b) }, h("span", { class: "title" }, b.title))))),
    h("div", { class: "legend" }, h("span", {}, "→ means “uses the code of”.")),
    view.note === null ? null : h("p", { class: "quiet" }, view.note));
};
