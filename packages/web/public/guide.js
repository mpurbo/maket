// How to operate the product.
import { classOf } from "./diagrams.js";
import { command, h, heading, table } from "./nodes.js";
import { temporaryCards, top } from "./pages.js";

const plain = (text) => [{ kind: "paragraph", text: [{ text, look: "plain", to: null }] }];

const stepNode = ({ number, text, run, expect, stays, look }) => h("li", {}, h("span", { class: "n" }, String(number)), h("div", {},
  h("div", { class: "do" }, h("b", {}, text), h("span", { class: `st ${classOf(look)}` }, look)),
  run === null ? null : command(run),
  expect === null ? null : h("div", { class: "see" }, h("span", { class: "quiet" }, "You should see"), h("pre", { class: "output" }, expect)),
  stays ? h("p", { class: "keeps" }, "This command keeps running. Leave its terminal window open, and use a second one for the next steps.") : null));

/** The guide, as `GET /api/guide` gives it. */
export const guideNodes = (view) => [
  top({ kind: "Guide", title: view.title, back: view.project, chip: { words: view.state, kind: view.state }, text: plain(view.intro) }),
  h("main", {},
    view.warning === null ? null : h("p", { class: "problem" }, view.warning),
    h("p", { class: view.state === "Checked" ? "quiet after" : "notice" }, view.note),
    h("p", { class: "after" }, "Run every command in the folder of the project. In each new terminal window, begin with:"), command(view.folder),
    view.chapters.map((c) => [heading(c.title), h("div", { class: "card" }, h("ol", { class: "guide-steps" }, c.steps.map(stepNode)))]),
    view.configure.length === 0 ? null : [heading("Configure"), h("div", { class: "card" },
      table(["Variable", "Meaning", "Without it"], view.configure.map((c) => [h("code", { class: "in" }, c.variable), c.meaning, c.without])))],
    view.problems.length === 0 ? null : [heading("Known problems"), h("div", { class: "card" }, table(["What you see", "What to do"], view.problems.map((p) => [p.see, p.do])))],
    view.temporary.length === 0 ? null : [heading("Temporary solutions in use", view.temporary.length), h("p", { class: "sub" }, "Maket adds this list. These work now, and must be replaced later."),
      temporaryCards(view.temporary.map((t) => ({ ...t, parts: [] })))]),
  h("p", { class: "source" }, "This page is the file ", h("code", { class: "in" }, view.file), " in your project."),
];
