// What the owner and the agents wrote about a request: the questions about a proposal, and the whole conversation.
import { blocks, h, link, onDemand, output, rich } from "./nodes.js";
import { top } from "./pages.js";
import { ASKED, whenText } from "./words.js";

const quiet = (text) => h("p", { class: "quiet" }, text);

const answerNodes = ({ state, answer }, proposal) => (state === "answered" ? [blocks(answer), quiet(`Proposal ${proposal} stayed the same.`)] : quiet(ASKED[state]));

/** The questions about the proposal that waits, the oldest first. The focus goes to the heading when a question was sent. */
export const askedNodes = ({ asked, proposal }) => (asked.length === 0 ? null : h("div", { class: "more" },
  h("h3", { id: "asked-title", tabindex: "-1" }, "Your questions about this proposal"),
  h("ul", { class: "asked" }, asked.map((q) => h("li", {}, h("p", { class: "mine" }, q.text), h("div", { "class": "answer", "aria-live": "polite" }, answerNodes(q, proposal)))))));

/** The answers and the approval of the owner are lines, the changes of a proposal a list, and the problems of a request that stopped the output of a check. */
const itemNodes = ({ who, items }) => {
  if (items.length === 0) return null;
  if (who === "You") return items.map((text) => h("p", { class: "words" }, text));
  return who === "Agent" ? h("ul", { class: "bullets" }, items.map((text) => h("li", {}, text))) : output(items);
};

const entryNode = (entry, i, all) => {
  const { at, who, title, text, notes, more } = entry;
  const isTyped = who === "You";
  const said = text.length === 0 ? null : isTyped ? h("div", { class: "mine" }, blocks(text)) : blocks(text);
  return h("li", {},
    h("p", { class: "who" }, who, h("span", {}, whenText(at, i === 0 ? null : all[i - 1].at))),
    h("div", { class: "what" }, h("p", {}, h("b", {}, title)), isTyped ? [itemNodes(entry), said] : [said, itemNodes(entry)],
      more === null ? null : onDemand(`more:${i}`, more.label, h("pre", {}, more.text)), notes.map((line) => quiet(rich(line)))));
};

const ABOUT = [{ kind: "paragraph", text: [{ text: "What you and the agents wrote about this request, the oldest first.", look: "plain", to: null }] }];

/** The conversation about the last request, as `GET /api/conversation` gives it. */
export const conversationNodes = ({ project, request, canDecide, entries }) => [
  top({ kind: "Conversation about the request", title: request.title, back: project, text: ABOUT }),
  h("main", {}, h("div", { class: "card after" }, h("ol", { class: "talk" }, entries.map(entryNode))),
    canDecide ? h("p", { class: "after" }, link({ title: "Go to the Build Dashboard to decide or to ask a question", to: "#/" })) : null),
];
