// The addresses of the views, and what is kept of a decision that was not sent. This file does not use the document of the browser, so that Node can test it.

const NOTHING = { view: "nothing" };

/** The view that an address asks for: { view: "dashboard" }, { view: "page", id: "feature:notes.add" }, { view: "health" } or { view: "nothing" }. */
export const routeOf = (hash) => {
  if (["", "#", "#/"].includes(hash)) return { view: "dashboard" };
  if (hash === "#/health") return { view: "health" };
  if (hash === "#/overview") return { view: "page", id: "overview" };
  const [, kind, name] = /^#\/(feature|contract|part)\/([^/]+)$/.exec(hash) ?? [];
  if (kind === undefined) return NOTHING;
  try {
    return { view: "page", id: `${kind}:${decodeURIComponent(name)}` };
  } catch {
    return NOTHING;
  }
};

/** What a half-typed text belongs to. The answers belong to one proposal, and the text to the request. */
export const draftKeys = (request, proposal) => ({ answers: `maket:${request}:${proposal}`, text: `maket:${request}:text` });

/** A stored object, or an empty one when it can't be read. */
const stored = (text) => {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
};

/** The selection and the text of the owner. `answers` and `text` are what the browser has stored, and `selected` are the answers that the server knows. */
export const readDraft = (answers, text, proposal, selected) => {
  const [known, typed] = [stored(answers), stored(text)];
  const isTyped = typeof typed.text === "string" && typed.text !== "";
  return {
    answers: Object.keys(known).length === 0 ? { ...selected } : known,
    text: isTyped ? typed.text : "",
    writtenFor: isTyped ? typed.writtenFor : proposal,
    // An open field without a text belongs to the proposal for which it was opened.
    isAsking: typed.isAsking === true && (isTyped || typed.writtenFor === proposal),
  };
};

/** The draft with a new text. `writtenFor` is the proposal for which the person began to write. */
export const writeText = (draft, text, proposal) => ({ ...draft, text, writtenFor: draft.text === "" || text === "" ? proposal : draft.writtenFor });
