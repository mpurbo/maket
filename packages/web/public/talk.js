// What the owner asked about a proposal, and what the agents answered.
import { blocks, h } from "./nodes.js";
import { ASKED } from "./words.js";

const quiet = (text) => h("p", { class: "quiet" }, text);

const answerNodes = ({ state, answer }, proposal) => (state === "answered" ? [blocks(answer), quiet(`Proposal ${proposal} stayed the same.`)] : quiet(ASKED[state]));

/** The questions about the proposal that waits, the oldest first. The focus goes to the heading when a question was sent. */
export const askedNodes = ({ asked, proposal }) => (asked.length === 0 ? null : h("div", { class: "more" },
  h("h3", { id: "asked-title", tabindex: "-1" }, "Your questions about this proposal"),
  h("ul", { class: "asked" }, asked.map((q) => h("li", {}, h("p", { class: "mine" }, q.text), h("div", { "class": "answer", "aria-live": "polite" }, answerNodes(q, proposal)))))));
