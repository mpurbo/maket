// What happened to each entry of the source document of a request.
import { classOf } from "./diagrams.js";
import { h, heading, links, onDemand, table } from "./nodes.js";
import { top } from "./pages.js";
import { coverageCounts, coverageText } from "./words.js";

const placeOf = ({ where, why }) => (why === null ? links(where) : why);

const groupNode = (title, rows, last) => (rows.length === 0 ? null : [h("h4", { class: "group" }, `${title} (${rows.length})`), rowsNode(rows, last)]);
const rowsNode = (rows, last) => table(["No.", "What your document says", last], rows.map((r) => [r.number, r.text, placeOf(r)]), "cover");

/** The entries in an approval. Those that the proposal leaves out stand first, because only the owner can say that one is in the wrong group. */
export const coverageGroupNodes = (coverage) => {
  if (coverage === null) return null;
  const { title, hint } = coverageText(coverage);
  const { included, later, dropped, notRequired } = coverage;
  return h("div", { class: "more" }, h("h3", {}, title), hint === null ? null : h("p", { class: "quiet" }, hint),
    groupNode("Later", later, "Why not now"), groupNode("Dropped", dropped, "Why"), groupNode("Not a requirement", notRequired, "Why"),
    included.length === 0 ? null : h("div", { class: "included" },
      onDemand("coverage-included", included.length === 1 ? "Show the entry that is in this proposal" : `Show the ${included.length} entries that are in this proposal`, rowsNode(included, "Where it is"))));
};

const ABOUT = [{ kind: "paragraph", text: [{ text: "Each paragraph, list item and table row of your document is one entry. The list says what happened to it.", look: "plain", to: null }] }];

/** The complete list, as `GET /api/coverage` gives it. */
export const coverageNodes = ({ project, title, folder, rows }) => [
  top({ kind: "Source document", title, back: project, text: ABOUT }),
  h("main", {}, rows.length === 0 ? h("p", { class: "after" }, "The list is not ready. The agent writes it together with the proposal.") : [
    heading("All entries", rows.length),
    h("p", { class: "sub" }, coverageCounts(rows)),
    h("div", { class: "card" }, table(["No.", "What your document says", "Status", "Where it is, or why not"],
      rows.map((r) => [r.number, r.text, h("span", { class: `st ${classOf(r.status)}` }, r.status), placeOf(r)]), "cover four")),
  ]),
  rows.length === 0 ? null : h("p", { class: "source" }, "The document and this list are in the folder ", h("code", { class: "in" }, folder), " in your project."),
].filter(Boolean);
