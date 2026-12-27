// The Build Dashboard. It draws what GET /api/dashboard gives, and writes every text with textContent.
import { changesBody, firstButton, limitBody, situationOf } from "./decision.js";
import { costText, dollars, signInText, timeText, waitText } from "./words.js";

const byId = (id) => document.getElementById(id);

// ---------------------------------------------------------------- nodes

/** Makes a node. Styles that depend on data go through element.style, because the content policy refuses a style attribute. */
const h = (tag, props = {}, ...children) => {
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

const svg = (tag, props) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(props)) node.setAttribute(name, value);
  return node;
};

const button = (label, onclick, props = {}) => h("button", { class: "button", type: "button", onclick, ...props }, label);

/** A complete command with a button that copies it. */
const command = (text) => {
  const code = h("code", { tabindex: "0" }, text);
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
const onDemand = (id, summary, ...content) => h("details", { id }, h("summary", {}, summary), content);

/** What a tool or a check wrote. */
const output = (texts) => texts.map((t) => h("pre", { class: "output" }, t));

const heading = (text, count) => h("h2", {}, text, count === undefined ? null : h("span", { class: "count" }, ` (${count})`));

// ---------------------------------------------------------------- sections

const drawn = new Map();

/** Draws a section, but only when its data is new. So a refresh never disturbs a person who reads or types. */
const draw = (id, data, make) => {
  const text = JSON.stringify(data);
  if (drawn.get(id) === text) return;
  drawn.set(id, text);
  const section = byId(id);
  const focused = section.contains(document.activeElement) ? document.activeElement : null;
  const cursor = focused?.tagName === "TEXTAREA" ? [focused.selectionStart, focused.selectionEnd] : null;
  const open = [...section.querySelectorAll("details[open]")].map((d) => d.id);
  const scrolled = section.querySelector(".scroll")?.scrollLeft ?? 0;

  section.hidden = data === null;
  section.replaceChildren(...(data === null ? [] : [make(data)].flat().filter(Boolean)));

  for (const details of section.querySelectorAll("details")) details.open = open.includes(details.id);
  const scroll = section.querySelector(".scroll");
  if (scroll !== null) scroll.scrollLeft = scrolled;
  const again = focused?.id ? byId(focused.id) : null;
  again?.focus({ preventScroll: true });
  if (again !== null && cursor !== null) again.setSelectionRange(...cursor);
};

// ---------------------------------------------------------------- request

const STEP_CLASSES = { "done": "past", "current": "now", "next": "", "not needed": "left-out", "stopped": "stopped" };

const stepNodes = (request, isWaiting) => h("ol", { class: "steps" }, request.steps.map(({ name, state }) => h(
  "li", { "class": `${STEP_CLASSES[state]}${state === "current" && isWaiting ? " you" : ""}`, "aria-current": state === "current" ? "step" : null },
  name, state === "not needed" ? h("span", { class: "small" }, "Not needed") : null, state === "stopped" ? h("span", { class: "small" }, "Stopped") : null,
)));

const taskNodes = ({ complete, all, current }) => [
  h("div", { class: "bar" }, h("span", { style: { width: `${all === 0 ? 0 : (complete / all) * 100}%` } })),
  h("p", {}, `${complete} of ${all} tasks complete`),
  current.length === 0 ? null : h("ul", { class: "tasks" }, current.map((t) => h("li", {},
    `In progress: “${t.title}”, attempt ${t.attempt} of ${t.attempts}`,
    t.reasons.length === 0 ? null : onDemand(`why:${t.title}`, "Show why the last attempt failed", output(t.reasons)),
  ))),
];

const decidedNodes = (decided) => h("div", { class: "sent" },
  h("p", { class: "quiet" }, "What you decided:"),
  decided.map((d) => h("ul", {},
    d.answers.map((a) => h("li", {}, h("span", { class: "quiet" }, a.question), h("b", {}, a.choice))),
    h("li", {}, h("span", { class: "quiet" }, `Proposal ${d.proposal}:`), h("b", {}, d.verdict ?? (d.answers.length === 1 ? "Answer sent" : "Answers sent")), d.text === null ? null : h("span", { class: "words" }, `“${d.text}”`)),
  )));

const requestNodes = ({ request, wait, isWaiting, command: line }) => {
  if (request === null) {
    return h("div", { class: "card" }, h("p", { class: "kind" }, "Request"), h("p", { class: "now-line" }, "No request yet. Write your request in a file. Then run:"), command(line));
  }
  const hasStopped = request.steps.some((s) => s.state === "stopped");
  const isComplete = request.steps.at(-1).state === "done";
  return h("div", { class: "card" },
    h("p", { class: "kind" }, "Request"),
    h("h2", {}, request.title),
    onDemand("full-request", "Show the full request", h("pre", {}, request.text)),
    stepNodes(request, isWaiting),
    h("p", { class: "now-line", role: "status" }, request.now),
    wait === null ? null : h("p", { class: "notice wait" }, wait),
    request.tasks === null ? null : taskNodes(request.tasks),
    request.time === null ? null : h("p", { class: "quiet" }, timeText(request.time)),
    request.cost === null ? null : h("p", { class: "quiet" }, costText(request.cost)),
    h("p", { class: "now-more" }, request.action),
    request.problems.length === 0 ? null : h("div", {}, h("p", { class: "quiet" }, "Problems of the last attempt:"), output(request.problems)),
    request.decided.length === 0 ? null : decidedNodes(request.decided),
    hasStopped || isComplete ? h("div", { class: "sent" }, h("p", {}, "To change the system, write a new request in a file. Then run:"), command(line)) : null);
};

// ---------------------------------------------------------------- diagram

const KIND_CLASSES = {
  "Planned": "planned", "Building": "building", "Temporary solution": "temporary", "Complete": "complete", "No record": "no-record", "No features": "planned",
  "New": "new", "Changed": "new", "Removed": "removed", "No change": "planned", "External system": "planned",
};
const classOf = (words) => KIND_CLASSES[words] ?? "planned";
const isMarked = (mark) => mark !== null && mark !== "No change";

/** The box that is selected in the diagram. It stays selected after a refresh, when it still exists. */
let selectedBox = null;

const detailNodes = (box) => {
  if (box === undefined) return [h("p", { class: "quiet" }, "Select a part to show its features and connections.")];
  const list = (title, items) => (items.length === 0 ? null : h("div", {}, h("h4", {}, title), h("ul", {}, items)));
  return [
    h("h3", {}, box.title),
    h("p", { class: "quiet words" }, box.text),
    h("div", { class: "cols" },
      list("Features", box.features.map((f) => h("li", {}, f.title, h("span", { class: `st ${classOf(f.words)}` }, f.words)))),
      list("Uses", box.uses.map((u) => h("li", {}, u.title, h("span", { class: "quiet" }, `from ${u.from}`)))),
      list("Provides", box.provides.map((p) => h("li", {}, p.title, h("span", { class: "quiet" }, `to ${p.to.join(", ")}`))))),
  ];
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

const diagram = (structure) => {
  const { boxes, lines, width, height } = structure;
  const picture = svg("svg", { width, height, "aria-hidden": "true" });
  const drawnLines = lines.map((line) => {
    const kind = isMarked(line.mark) ? ` ${classOf(line.mark)}` : "";
    const group = svg("g", {});
    group.append(svg("path", { d: line.path, class: `line${kind}` }), svg("path", { d: line.head, class: `head${kind}` }));
    picture.append(group);
    return { line, group };
  });
  const drawnBoxes = boxes.map((box) => ({
    box,
    node: h("button", {
      "type": "button", "id": `box:${box.id}`, "class": `part ${classOf(box.kind)}${box.isExternal ? " external" : ""}`,
      "style": { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` },
      "onclick": () => { selectedBox = selectedBox === box.id ? null : box.id; mark(); },
    },
    h("span", { class: "top" }, h("span", { class: "title" }, box.title), h("span", { class: "status" }, box.words)),
    box.rows.map((r) => h("span", { class: `contract${isMarked(r.mark) ? ` ${classOf(r.mark)}` : ""}` }, h("span", { class: "title" }, r.title), isMarked(r.mark) ? h("em", {}, r.mark) : null))),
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
      if (isLit(line)) picture.append(group);
    }
    detail.replaceChildren(...detailNodes(selected));
  };
  mark();
  return h("div", {},
    h("div", { class: "scroll" }, h("div", { class: "diagram", style: { width: `${width}px`, height: `${height}px` } }, picture, drawnBoxes.map((b) => b.node))),
    legend(structure), detail);
};

// ---------------------------------------------------------------- decision

/** The selection of the owner for one proposal, kept in the browser tab until it is sent. */
const keyOf = (requestId, proposal) => `maket:${requestId}:${proposal}`;

const readDraft = (key, decision) => {
  const fromServer = Object.fromEntries(decision.questions.flatMap((q) => (q.selected === null ? [] : [[q.id, q.selected]])));
  try {
    const { answers, text, isAsking } = JSON.parse(sessionStorage.getItem(key));
    return { answers: { ...answers }, text: String(text), isAsking: isAsking === true };
  } catch {
    return { answers: fromServer, text: "", isAsking: false };
  }
};

let isSending = false;
/** Brings the buttons of the drawn decision up to date. */
let updateButtons = () => {};

const questionNode = (q, proposal, draft, changed) => h("article", { class: "card question" },
  h("p", { class: "kind" }, `Question about proposal ${proposal}`),
  h("h3", { id: `question:${q.id}` }, q.text),
  q.again === null ? null : h("p", { class: "quiet" }, `This question is asked again. ${q.again}`),
  h("div", { "role": "radiogroup", "aria-labelledby": `question:${q.id}` }, q.choices.map((c, i) => h("label", { class: "option" },
    h("input", { type: "radio", id: `choice:${q.id}:${i}`, name: `question:${q.id}`, checked: draft.answers[q.id] === c.name, onchange: () => { draft.answers[q.id] = c.name; changed(); } }),
    h("span", {}, h("span", { class: "name" }, c.name), c.isRecommended ? h("span", { class: "tag" }, "Recommended") : null),
    c.effect === null ? null : h("span", { class: "effect" }, c.effect)))));

/** The two buttons, or the text field of "Request changes". */
const actNode = (decision, draft, key, changed) => {
  const notice = h("p", { class: "notice" });
  const effect = h("p", { id: "first-effect" });
  const first = button("", () => void send("/api/decisions", firstButton(decision, draft.answers).body, key), { "id": "first-button", "class": "button main", "aria-describedby": "first-effect" });
  const ask = button("Request changes", () => { draft.isAsking = true; changed(); field.focus(); }, { "id": "ask-button", "aria-describedby": "ask-effect" });
  const buttons = h("div", {}, notice, h("div", { class: "choices" },
    h("div", { class: "choice" }, first, effect),
    h("div", { class: "choice" }, ask, h("p", { id: "ask-effect" }, "Opens a text field. You describe what should change, and the agent writes a new proposal."))));

  const field = h("textarea", { "id": "changes-text", "placeholder": "The agent receives this text.", "aria-describedby": decision.note === null ? null : "changes-note", "value": draft.text, "oninput": () => { draft.text = field.value; changed(); } });
  const sendChanges = button("Send", () => void send("/api/decisions", changesBody(decision, draft.answers, draft.text), key), { "id": "send-changes", "class": "button main", "aria-describedby": "send-effect" });
  const cancel = button("Cancel", () => { draft.isAsking = false; changed(); ask.focus(); }, { id: "cancel-changes" });
  const form = h("div", {}, h("label", { class: "field", for: "changes-text" }, "What should change?"), decision.note === null ? null : h("p", { id: "changes-note", class: "quiet" }, decision.note), field, h("div", { class: "row" }, sendChanges, cancel,
    h("span", { id: "send-effect", class: "quiet" }, decision.questions.length === 0
      ? "The agent receives your text and writes a new proposal, and you decide again. Nothing is built before that."
      : "The agent receives your text and the answers that you selected. It writes a new proposal, and you decide again. Nothing is built before that.")));

  updateButtons = () => {
    const now = firstButton(decision, draft.answers);
    first.textContent = now.label;
    first.disabled = !now.isActive || isSending;
    effect.textContent = now.effect;
    notice.textContent = now.notice ?? "";
    notice.hidden = now.notice === null;
    ask.disabled = isSending;
    sendChanges.disabled = isSending || changesBody(decision, draft.answers, draft.text) === null;
    buttons.hidden = draft.isAsking;
    form.hidden = !draft.isAsking;
  };
  updateButtons();
  return h("div", { class: "act" }, buttons, form);
};

const reasonNode = ({ reason, kept }) => {
  if (reason === null && kept.length === 0) return null;
  const [first, rest] = /^(Proposal \d+ replaces proposal \d+\.)([^]*)$/.exec(reason ?? "")?.slice(1) ?? ["", reason ?? ""];
  return h("div", { class: "notice" },
    h("p", { class: "words" }, h("b", {}, first), rest),
    kept.map((k) => h("p", {}, "Your answer is kept: ", k.question, " ", h("b", {}, k.choice))));
};

const approvalNode = ({ proposal, approval }, structure, act) => h("article", { class: "card approval" },
  h("p", { class: "kind" }, `Approval of proposal ${proposal}`),
  h("h3", {}, "Do you approve this structure?"),
  h("p", { class: "counts" }, approval.counts),
  diagram(structure),
  approval.decisions.length === 0 ? null : h("div", { class: "more" }, h("h4", {}, "Changed decisions"),
    approval.decisions.map((d, i) => onDemand(`decision:${i}`, d.title, h("pre", {}, d.text)))),
  approval.breaks.length === 0 ? null : h("div", { class: "more" }, h("h4", {}, "Contracts that change in a way that breaks their current users"),
    h("ul", {}, approval.breaks.map((b) => h("li", {}, h("b", {}, b.contract), `, used by ${b.users.join(", ")}`)))),
  act);

const decisionNodes = ({ decision, structure, request }) => {
  const key = keyOf(request.id, decision.proposal);
  const draft = readDraft(key, decision);
  const changed = () => {
    sessionStorage.setItem(key, JSON.stringify(draft));
    updateButtons();
  };
  const act = actNode(decision, draft, key, changed);
  return [
    heading("Action required", decision.count),
    h("p", { class: "sub" }, `For the request “${request.title}”`),
    reasonNode(decision),
    decision.questions.map((q) => questionNode(q, decision.proposal, draft, changed)),
    decision.approval === null ? h("article", { class: "card" }, h("p", { class: "kind" }, "Your decision"), act) : approvalNode(decision, structure, act),
  ].flat();
};

/** The field for a higher limit. `update` brings its button up to date. */
const raiseNode = (raise) => {
  const field = h("input", { id: "new-limit", type: "number", inputmode: "decimal", min: "0", step: "any", value: String(raise.proposedUsd), oninput: () => update() });
  const save = button("Raise limit", () => void send("/api/limit", limitBody(raise, field.value)), { "id": "raise-limit", "class": "button main", "aria-describedby": "raise-effect" });
  const update = () => { save.disabled = isSending || limitBody(raise, field.value) === null; };
  const node = h("article", { class: "card" },
    h("p", { class: "kind" }, "The spending limit is reached"),
    h("h3", {}, `The request has used about ${dollars(raise.usedUsd)} of ${dollars(raise.limitUsd)} dollars. The agents wait until you raise the limit.`),
    h("div", { class: "act" },
      h("label", { class: "field", for: "new-limit" }, "New limit for this request, in dollars"),
      h("div", { class: "row" }, field, save),
      h("p", { id: "raise-effect", class: "quiet" }, "The agents then continue where they stopped. This does not count as an attempt of a task.")));
  return { node, update };
};

const retryNodes = ({ retries, raise, request, deleteRunData }) => {
  const limit = raise === null ? null : raiseNode(raise);
  const buttons = retries.map(({ item }) =>
    button("Try again", () => void send("/api/retry", { item }), { "id": `retry:${item}`, "class": "button main", "aria-describedby": `retry-effect:${item}` }));
  updateButtons = () => {
    for (const b of buttons) b.disabled = isSending;
    limit?.update();
  };
  updateButtons();
  return [
    heading("Action required", retries.length + (raise === null ? 0 : 1)),
    h("p", { class: "sub" }, `For the request “${request.title}”`),
    limit?.node ?? null,
    retries.map(({ item, title, text, reasons, effect, wayOut }, i) => h("article", { class: "card" },
      h("p", { class: "kind" }, title),
      h("h3", {}, text),
      // A reason can be a command to run, on a line of its own.
      reasons.map((r) => (r.startsWith("git ") ? command(r) : output([r]))),
      h("div", { class: "act" }, buttons[i], h("p", { id: `retry-effect:${item}`, class: "quiet" }, effect),
        wayOut === null ? null : [h("p", { class: "quiet" }, wayOut), command(deleteRunData)]))),
  ].flat();
};

// ---------------------------------------------------------------- failed tasks and temporary solutions

const failedNodes = ({ failed, deleteRunData }) => [
  heading("Failed tasks", failed.length),
  failed.map((t) => h("article", { class: "card failed" },
    h("h3", {}, t.title),
    t.waiting.length === 0 ? null : h("p", {}, `These tasks wait for it: ${t.waiting.map((w) => `“${w}”`).join(", ")}`),
    onDemand(`failed:${t.id}`, "Show why the last attempt failed", output(t.reasons)))),
  h("p", { class: "after" }, "Maket does not try a failed task again. In this version, the only way out is to delete the run data:"),
  command(deleteRunData),
].flat();

const temporaryNodes = (temporary) => [
  heading("Temporary solutions", temporary.length),
  h("p", { class: "sub" }, "These work now, and must be replaced later. No action is required."),
  temporary.map((t) => {
    const line = (name, text) => (text === null || text === "" ? null : [h("dt", {}, name), h("dd", {}, text)]);
    return h("article", { class: "card temp" }, h("h3", {}, t.title), h("dl", {}, line("Effect", t.effect), line("Part", t.parts.join(", ")), line("To replace it", t.todo)));
  }),
].flat();

// ---------------------------------------------------------------- the whole page

const show = (id, text) => {
  byId(id).textContent = text ?? "";
  byId(id).hidden = text === null;
};

/** A refusal stays at least this long, because the next proposal can follow at once, and nobody could read it. */
const READING_MS = 10_000;
/** The refusal that is shown: the situation that it is about, when it came, and if the situation has changed since then. */
let refused = null;
let situation = null;

/** Removes a refusal that is about an earlier situation, for example one that names a proposal that no longer waits. */
const removeOldRefusal = () => {
  if (isSending || refused === null) return;
  // It stays old, also when the situation of before comes back.
  refused.isOld ||= situation !== refused.situation;
  if (!refused.isOld) return;
  const left = refused.at + READING_MS - Date.now();
  if (left > 0) return void setTimeout(removeOldRefusal, left);
  refused = null;
  show("refusal", null);
};

const render = (d) => {
  situation = situationOf(d);
  removeOldRefusal();
  document.title = `${d.title} - Build Dashboard`;
  show("title", d.title);
  show("purpose", d.purpose);
  show("simulated", d.simulated);
  show("start-notice", d.notice);
  show("sign-in", signInText(d.signIn));

  const { decision, retries, raise, request, structure, commands } = d;
  const isStuck = retries.length > 0 || raise !== null;
  const approves = decision !== null && decision.approval !== null;
  const about = request === null ? null : { id: request.id, title: request.title };
  // The text depends on the time of now, so it is part of what is compared.
  const wait = request === null || request.wait === null ? null : waitText(request.wait);
  draw("request", { request, wait, isWaiting: decision !== null || isStuck, command: commands.request }, requestNodes);
  if (isStuck) draw("action", { retries, raise, request: about, deleteRunData: commands.deleteRunData }, retryNodes);
  else draw("action", decision === null ? null : { decision, structure: approves ? structure : null, request: about }, decisionNodes);
  draw("failed", d.failed.length === 0 ? null : { failed: d.failed, deleteRunData: commands.deleteRunData }, failedNodes);
  // An approval shows the diagram itself.
  draw("structure", approves || structure.boxes.length === 0 ? null : structure, (s) => [heading(s.title), h("div", { class: "card" }, diagram(s))]);
  draw("temporary", d.temporary.length === 0 ? null : d.temporary, temporaryNodes);
};

// ---------------------------------------------------------------- requests to the server

const OFFLINE = "Maket can't be reached. Check that the command serve still runs in the terminal.";

const load = async () => {
  const response = await fetch("/api/dashboard").catch(() => null);
  if (response === null) return show("connection", OFFLINE);
  if (response.status === 401) return show("connection", "You are not signed in. Open the address that the command serve printed in the terminal.");
  if (!response.ok) return show("connection", `Maket could not answer (${response.status}). ${await response.text().catch(() => "")}`);
  const dashboard = await response.json().catch(() => null);
  if (dashboard === null) return show("connection", OFFLINE);
  show("connection", null);
  render(dashboard);
};

let loading = null;
let isOutdated = false;
/** Loads the dashboard. A call during a load leads to one more load, so that the newest state is always shown last. */
const refresh = () => {
  isOutdated = true;
  loading ??= (async () => {
    try {
      while (isOutdated) {
        isOutdated = false;
        await load();
      }
    } finally {
      loading = null;
    }
  })();
  return loading;
};

/** Sends a decision. `key` names the stored selection, which is deleted when the server has accepted it. */
const send = async (path, body, key = null) => {
  if (isSending || body === null) return;
  isSending = true;
  updateButtons();
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (response === null) show("connection", OFFLINE);
  else if (response.ok) {
    if (key !== null) sessionStorage.removeItem(key);
    show("refusal", null);
  } else {
    const text = await response.text();
    show("refusal", response.status === 409 ? JSON.parse(text).reason : `Maket refused this (${response.status}). ${text}`);
  }
  if (response !== null) await refresh();
  // Set only now, because the dashboard had to catch up first.
  refused = byId("refusal").hidden ? null : { situation, at: Date.now(), isOld: false };
  isSending = false;
  updateButtons();
  // What happens next stands at the top.
  scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
};

let scheduled = null;
const refreshSoon = () => {
  scheduled ??= setTimeout(() => {
    scheduled = null;
    void refresh();
  }, 100);
};

const canNotify = () => "Notification" in window;

const listen = () => {
  const stream = new EventSource("/api/stream");
  stream.addEventListener("open", refreshSoon);
  stream.addEventListener("changed", refreshSoon);
  stream.addEventListener("notify", (event) => {
    if (canNotify() && Notification.permission === "granted") new Notification("Maket", { body: JSON.parse(event.data) });
  });
  // The browser connects again by itself. The load finds out what is wrong.
  stream.addEventListener("error", refreshSoon);
};

const notifications = byId("notifications");
notifications.hidden = !canNotify() || Notification.permission !== "default";
// The browser is asked only after this click.
notifications.querySelector("button").addEventListener("click", async () => {
  await Notification.requestPermission();
  notifications.hidden = Notification.permission !== "default";
});

void refresh();
listen();
// The times and the end of the sign-in change without an event.
setInterval(refreshSoon, 60_000);
