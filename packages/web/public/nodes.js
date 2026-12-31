// Makes the nodes of the document. Every text becomes a text node, and never HTML.

/** Makes a node. Styles that depend on data go through element.style, because the content policy refuses a style attribute. */
export const h = (tag, props = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (name === "style") Object.assign(node.style, value);
    else if (["checked", "disabled", "value"].includes(name)) node[name] = value;
    else node.setAttribute(name, value === true ? "" : value);
  }
  // A text becomes a text node here, and never HTML.
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};

export const svg = (tag, props) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(props)) node.setAttribute(name, value);
  return node;
};

export const button = (label, onclick, props = {}) => h("button", { class: "button", type: "button", onclick, ...props }, label);

/** A complete command with a button that copies it. */
export const command = (text) => {
  const code = h("code", { tabindex: "0" }, text);
  // A page that did not come from this computer itself has no clipboard.
  if (navigator.clipboard === undefined) return h("div", { class: "command" }, code);
  const copy = button("Copy", async () => {
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = "Copied";
    } catch {
      // The browser does not allow it. The person can copy the selected text.
      getSelection().selectAllChildren(code);
      copy.textContent = "Selected";
    }
    setTimeout(() => { copy.textContent = "Copy"; }, 2000);
  });
  return h("div", { class: "command" }, code, copy);
};

/** A text that a person can open. `id` keeps it open when the section is drawn again. */
export const onDemand = (id, summary, ...content) => h("details", { id }, h("summary", {}, summary), content);

/** What a tool or a check wrote. */
export const output = (texts) => texts.map((t) => h("pre", { class: "output" }, t));

export const heading = (text, count) => h("h2", {}, text, count === undefined ? null : h("span", { class: "count" }, ` (${count})`));

/** Only these addresses become links. The server gives no others, and this file does not rely on it. */
const isSafe = (to) => typeof to === "string" && /^(#\/|https?:\/\/)/.test(to);

/** A link to a page. `ref` is one of the server, with a title and an address. */
export const link = ({ title, to }) => (isSafe(to) ? h("a", { href: to }, title) : title);

/** Links with commas between them. */
export const links = (refs) => refs.map((ref, i) => [i === 0 ? null : ", ", link(ref)]);

/** The pieces of a text: words, code, strong words and links. */
export const rich = (inlines) => inlines.map(({ text, look, to }) => {
  const piece = look === "code" ? h("code", { class: "in" }, text) : look === "strong" ? h("strong", {}, text) : text;
  if (!isSafe(to)) return piece;
  return h("a", { href: to, ...(to.startsWith("#") ? {} : { target: "_blank", rel: "noopener noreferrer" }) }, piece);
});

/** A table. A table that is too wide scrolls. Each cell is what `h` takes as a child, and `look` names more of its style. */
export const table = (head, rows, look = "") => h("div", { class: "scroll" }, h("table", { class: `grid ${look}`.trim() },
  h("thead", {}, h("tr", {}, head.map((cell) => h("th", { scope: "col" }, cell)))),
  h("tbody", {}, rows.map((row) => h("tr", {}, row.map((cell) => h("td", {}, cell)))))));

/** The text of a page. */
export const blocks = (textBlocks) => textBlocks.map((b) => {
  switch (b.kind) {
    case "paragraph": return h("p", {}, rich(b.text));
    case "heading": return h("h3", {}, rich(b.text));
    case "list": return h(b.isNumbered ? "ol" : "ul", { class: "bullets" }, b.items.map((item) => h("li", {}, rich(item))));
    case "code": return h("pre", { class: "output" }, b.text);
    case "table": return table(b.head.map(rich), b.rows.map((row) => row.map(rich)));
    default: return null;
  }
});
