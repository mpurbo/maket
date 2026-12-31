// The Build Dashboard. It draws what the local API gives: the dashboard, or one page of the description.
import { agentsNodes, writeTimes } from "./agents.js";
import { coverageGroupNodes, coverageNodes } from "./coverage.js";
import { actionsOf, changesBody, feedbackBody, firstButton, isAnswering, limitBody, questionBody, situationOf } from "./decision.js";
import { markNode, structure as structureNode } from "./diagrams.js";
import { guideNodes } from "./guide.js";
import { blocks, button, command, h, heading, link, onDemand, output } from "./nodes.js";
import { contractNodes, featureRows, healthNodes, nothingNodes, pageNodes, proposalNodes, temporaryCards } from "./pages.js";
import { draftKeys, readDraft, readField, routeOf, sentKeys, writeText } from "./route.js";
import { askedNodes, conversationNodes } from "./talk.js";
import { costText, DECISIONS, dollars, SAYS, signInText, timeText, waitText } from "./words.js";

const byId = (id) => document.getElementById(id);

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
  const scrolled = [...section.querySelectorAll(".scroll")].map((s) => s.scrollLeft);

  section.hidden = data === null;
  section.replaceChildren(...(data === null ? [] : [make(data)].flat(Infinity).filter(Boolean)));

  for (const details of section.querySelectorAll("details")) details.open = open.includes(details.id);
  section.querySelectorAll(".scroll").forEach((scroll, i) => { scroll.scrollLeft = scrolled[i] ?? 0; });
  // The line that opens a text has no id, but the text has one.
  const opened = focused?.tagName === "SUMMARY" ? byId(focused.parentElement.id)?.querySelector("summary") ?? null : null;
  const again = focused?.id ? byId(focused.id) : opened;
  again?.focus({ preventScroll: true });
  if (again !== null && cursor !== null) again.setSelectionRange(...cursor);
};

// ---------------------------------------------------------------- request

const STEP_CLASSES = { "done": "past", "current": "now", "next": "", "not needed": "left-out", "stopped": "stopped", "failed": "stopped" };

const stepNodes = (request, isWaiting) => h("ol", { class: "steps" }, request.steps.map(({ name, state }) => h(
  "li", { "class": `${STEP_CLASSES[state]}${state === "current" && isWaiting ? " you" : ""}`, "aria-current": state === "current" || state === "failed" ? "step" : null },
  name, state === "not needed" ? h("span", { class: "small" }, "Not needed") : null, state === "stopped" ? h("span", { class: "small" }, "Stopped") : null,
  state === "failed" ? h("span", { class: "small" }, "A task failed") : null,
)));

const taskNodes = ({ complete, all }) => [
  h("div", { class: "bar" }, h("span", { style: { width: `${all === 0 ? 0 : (complete / all) * 100}%` } })),
  h("p", {}, `${complete} of ${all} tasks complete`),
];

/** The tasks that have begun. They stand here while nothing runs, for example during a wait. */
const currentNodes = (current) => h("ul", { class: "tasks" }, current.map((t) => h("li", {},
  `In progress: “${t.title}”, attempt ${t.attempt} of ${t.attempts}`,
  t.reasons.length === 0 ? null : onDemand(`why:${t.title}`, "Show why the last attempt failed", output(t.reasons)))));

/** What the agents do now. The request holds it, but it is drawn alone, because it changes much more often. */
const agentsNode = h("section", { "id": "agents", "aria-label": "What the agents do now" });
let agents = { rows: [], limitMinutes: 0 };
let current = [];
const drawAgents = () => {
  if (!agentsNode.isConnected) return;
  draw("agents", agents.rows.length === 0 && current.length === 0 ? null : { agents, current: agents.rows.length === 0 ? current : [] },
    () => (agents.rows.length === 0 ? currentNodes(current) : agentsNodes(agents, Date.now())));
};
const drawTimes = () => {
  const list = agentsNode.querySelector(".live");
  if (list !== null) writeTimes(list, agents, Date.now());
};


const decidedNodes = (decided) => h("div", { class: "sent" },
  h("p", { class: "quiet" }, "What you decided:"),
  decided.map((d) => h("ul", {},
    d.answers.map((a) => h("li", {}, h("span", { class: "quiet" }, a.question), h("b", {}, a.choice))),
    h("li", {}, h("span", { class: "quiet" }, `Proposal ${d.proposal}:`), h("b", {}, d.verdict ?? (d.answers.length === 1 ? "Answer sent" : "Answers sent")), d.text === null ? null : h("span", { class: "words" }, `“${d.text}”`)),
  )));

/** The color of what happens now. It is that of the current step. */
const lookOf = ({ steps }, isWaiting) => {
  if (steps.some((s) => s.state === "stopped" || s.state === "failed")) return "bad";
  if (steps.at(-1).state === "done") return "good";
  return isWaiting ? "you" : "";
};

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
    h("div", { class: `moment ${lookOf(request, isWaiting)}` }, h("p", { class: "now-line", role: "status" }, request.now), h("p", { class: "now-more" }, request.action)),
    wait === null ? null : h("p", { class: "notice wait" }, wait),
    request.tasks === null ? null : taskNodes(request.tasks),
    agentsNode,
    request.time === null ? null : h("p", { class: "quiet" }, timeText(request.time)),
    request.cost === null ? null : h("p", { class: "quiet" }, costText(request.cost)),
    request.problems.length === 0 ? null : h("div", {}, h("p", { class: "quiet" }, "Problems of the last attempt:"), output(request.problems)),
    request.decided.length === 0 ? null : decidedNodes(request.decided),
    h("p", { class: "request-links" }, link({ title: "Show the conversation", to: "#/conversation" }),
      request.source === null ? null : link({ title: "Show the coverage of your source document", to: "#/coverage" })),
    hasStopped || isComplete ? h("div", { class: "sent" }, h("p", {}, "To change the system, write a new request in a file. Then run:"), command(line)) : null);
};

// ---------------------------------------------------------------- decision

let isSending = false;
/** Brings the buttons of the drawn decision up to date. */
const updates = { decision: () => {}, repair: () => {} };
const updateButtons = () => {
  updates.decision();
  updates.repair();
};

/** One of the two extra answers. It changes nothing in the request, and can be taken back. */
const sayNode = (request, subject) => {
  if (subject === null) return null;
  const id = `say:${subject.about}`;
  // The person stays where they read.
  const press = () => void send("/api/feedback", feedbackBody(request, subject), [], () => byId(id)?.focus({ preventScroll: true }));
  const textButton = (label) => h("button", { "id": id, "class": "text-button", "type": "button", "onclick": press, "aria-label": `${label}: ${subject.text}` }, label);
  return h("p", { class: "say-so" }, subject.isOn ? [h("span", { class: "quiet" }, `Recorded: “${SAYS[subject.says]}”.`), textButton("Take it back")] : textButton(SAYS[subject.says]));
};

const questionNode = (q, request, proposal, draft, changed) => h("article", { class: "card question" },
  h("p", { class: "kind" }, `Question about proposal ${proposal}`),
  h("h3", { id: `question:${q.id}` }, q.text),
  q.again === null ? null : h("p", { class: "quiet" }, `This question is asked again. ${q.again}`),
  h("div", { "role": "radiogroup", "aria-labelledby": `question:${q.id}` }, q.choices.map((c, i) => h("label", { class: "option" },
    h("input", { type: "radio", id: `choice:${q.id}:${i}`, name: `question:${q.id}`, checked: draft.answers[q.id] === c.name, onchange: () => { draft.answers[q.id] = c.name; changed(); } }),
    h("span", {}, h("span", { class: "name" }, c.name), c.isRecommended ? h("span", { class: "tag" }, "Recommended") : null),
    c.effect === null ? null : h("span", { class: "effect" }, c.effect)))),
  sayNode(request, q.subject));

/** A text field that a button opens, with "Send" and "Cancel". `draft` holds its text, and `body` gives what is sent, or null when nothing can be sent. */
const fieldNode = ({ id, label, placeholder, note = null, effect, decision, draft, body, onSend, onCancel, changed }) => {
  const field = h("textarea", { "id": `${id}-text`, placeholder, "aria-describedby": note === null ? null : `${id}-note`, "value": draft.text, "oninput": () => { Object.assign(draft, writeText(draft, field.value, decision.proposal)); changed(); } });
  const earlier = h("p", { class: "quiet" });
  const go = button("Send", () => onSend(body()), { "id": `send-${id}`, "class": "button main", "aria-describedby": `send-${id}-effect` });
  const node = h("div", {}, h("label", { class: "field", for: `${id}-text` }, label), note === null ? null : h("p", { id: `${id}-note`, class: "quiet" }, note), earlier, field,
    h("div", { class: "row" }, go, button("Cancel", onCancel, { id: `cancel-${id}` }), h("span", { id: `send-${id}-effect`, class: "quiet" }, effect)));
  const update = () => {
    go.disabled = isSending || body() === null;
    earlier.textContent = `You wrote this for proposal ${draft.writtenFor}.`;
    earlier.hidden = draft.text === "" || draft.writtenFor === decision.proposal;
    node.hidden = !draft.isAsking;
  };
  return { node, field, update };
};

/** The three buttons, or the text field of "Request changes" or of "Ask a question". Only one of the two is open. */
const actNode = (decision, draft, question, keys, changed) => {
  const notice = h("p", { class: "notice" });
  const effect = h("p", { id: "first-effect" });
  const decide = (body) => void send("/api/decisions", body, sentKeys(keys, body));
  const first = button("", () => decide(firstButton(decision, draft.answers).body), { "id": "first-button", "class": "button main", "aria-describedby": "first-effect" });
  const change = button("Request changes", () => { draft.isAsking = true; changed(); changes.field.focus(); }, { "id": "change-button", "aria-describedby": "change-effect" });
  const ask = button("Ask a question", () => { question.isAsking = true; changed(); asks.field.focus(); }, { "id": "ask-button", "aria-describedby": "ask-effect" });
  const buttons = h("div", {}, notice, h("div", { class: "choices three" },
    h("div", { class: "choice" }, first, effect),
    h("div", { class: "choice" }, change, h("p", { id: "change-effect" }, "Opens a text field. You describe what should change, and the agent writes a new proposal.")),
    h("div", { class: "choice" }, ask, h("p", { id: "ask-effect" }, isAnswering(decision)
      ? "You can ask the next question when this one is answered."
      : "Opens a text field. An agent answers, and the proposal stays the same."))));

  const changes = fieldNode({
    id: "changes", label: "What should change?", placeholder: "The agent receives this text.", note: decision.note, decision, draft, changed,
    effect: decision.questions.length === 0
      ? "The agent receives your text and writes a new proposal, and you decide again. Nothing is built before that."
      : "The agent receives your text and the answers that you selected. It writes a new proposal, and you decide again. Nothing is built before that.",
    body: () => changesBody(decision, draft.answers, draft.text), onSend: decide,
    onCancel: () => { draft.isAsking = false; changed(); change.focus(); },
  });
  const asks = fieldNode({
    id: "question", label: "What do you want to know?", placeholder: "For example: Why is there a service?", decision, draft: question, changed,
    effect: "An agent answers. The proposal stays the same, and Maket still waits for your decision.",
    // The answer appears where the person reads, so the page does not go to its top.
    body: () => questionBody(decision, question.text), onSend: (body) => void send("/api/questions", body, [keys.question], () => byId("asked-title")?.focus()),
    onCancel: () => { question.isAsking = false; changed(); ask.focus(); },
  });

  updates.decision = () => {
    const now = firstButton(decision, draft.answers);
    first.textContent = now.label;
    first.disabled = !now.isActive || isSending;
    effect.textContent = now.effect;
    notice.textContent = now.notice ?? "";
    notice.hidden = now.notice === null;
    change.disabled = isSending;
    ask.disabled = isSending || isAnswering(decision);
    changes.update();
    asks.update();
    buttons.hidden = draft.isAsking || question.isAsking;
  };
  updateButtons();
  return h("div", { class: "act" }, buttons, changes.node, asks.node);
};

const reasonNode = ({ reason, kept }) => {
  if (reason === null && kept.length === 0) return null;
  const [first, rest] = /^(Proposal \d+ replaces proposal \d+\.)([^]*)$/.exec(reason ?? "")?.slice(1) ?? ["", reason ?? ""];
  return h("div", { class: "notice" },
    h("p", { class: "words" }, h("b", {}, first), rest),
    kept.map((k) => h("p", {}, "Your answer is kept: ", k.question, " ", h("b", {}, k.choice))));
};

const approvalNode = (decision, structure, act) => h("article", { class: "card approval" },
  h("p", { class: "kind" }, `Approval of proposal ${decision.proposal}`),
  h("h3", {}, "Do you approve this proposal?"),
  h("p", { class: "counts" }, decision.approval.counts),
  structureNode(structure),
  proposalNodes(decision),
  coverageGroupNodes(decision.approval.coverage),
  decision.approval.decisions.length === 0 ? null : h("div", { class: "more" }, h("h3", {}, "Decisions in this proposal"), h("p", { class: "quiet" }, DECISIONS),
    h("ul", { class: "own" }, decision.approval.decisions.map((d, i) => h("li", {},
      h("div", {}, markNode(d.mark), h("b", {}, d.title), d.origin === null ? null : h("p", { class: "quiet" }, d.origin),
        d.text.length === 0 ? null : onDemand(`decision:${i}`, "Show the reason", h("div", { class: "reading" }, blocks(d.text)))),
      sayNode(decision.request, d.subject))))),
  decision.approval.breaks.length === 0 ? null : h("div", { class: "more" }, h("h3", {}, "Contracts that change in a way that breaks their current users"),
    h("ul", {}, decision.approval.breaks.map((b) => h("li", {}, h("b", {}, b.contract), `, used by ${b.users.join(", ")}`)))),
  askedNodes(decision), act, sayNode(decision.request, decision.approval.subject));

const decisionNodes = ({ decision, structure, request }) => {
  const keys = draftKeys(request.id, decision.proposal);
  const selected = Object.fromEntries(decision.questions.flatMap((q) => (q.selected === null ? [] : [[q.id, q.selected]])));
  const draft = readDraft(sessionStorage.getItem(keys.answers), sessionStorage.getItem(keys.text), decision.proposal, selected);
  const question = readField(sessionStorage.getItem(keys.question), decision.proposal);
  const changed = () => {
    const { answers, text, writtenFor, isAsking } = draft;
    sessionStorage.setItem(keys.answers, JSON.stringify(answers));
    sessionStorage.setItem(keys.text, JSON.stringify({ text, writtenFor, isAsking }));
    sessionStorage.setItem(keys.question, JSON.stringify(question));
    updateButtons();
  };
  const act = actNode(decision, draft, question, keys, changed);
  const changes = decision.approval === null ? proposalNodes(decision) : [];
  return [
    heading("Action required", decision.count),
    h("p", { class: "sub" }, `For the request “${request.title}”`),
    reasonNode(decision),
    decision.questions.map((q) => questionNode(q, decision.request, decision.proposal, draft, changed)),
    changes.length === 0 ? null : h("article", { class: "card" }, h("p", { class: "kind" }, `Proposal ${decision.proposal}`), changes),
    decision.approval === null ? h("article", { class: "card" }, h("p", { class: "kind" }, "Your decision"), askedNodes(decision), act) : approvalNode(decision, structure, act),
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

/** The step of the last guide that failed, what Maket saw there, and why the attempts before failed. */
const guideFailedNodes = (item, { step, saw, earlier }) => {
  const box = (title, text) => h("div", {}, h("p", { class: "kind" }, title), output([text]));
  const expected = step?.expect ?? null;
  return [
    step === null ? null : h("p", { class: "label-line" }, `Step ${step.number} of the last guide: ${step.text}`),
    step === null || step.run === null ? null : command(step.run),
    saw === null ? null : h("div", { class: `exchange more${expected === null ? " single" : ""}` }, expected === null ? null : box("The guide says that you see", expected), box("Maket saw", saw)),
    earlier.length === 0 ? null : onDemand(`attempts:${item}`, "Show why the earlier attempts failed", earlier.map(({ attempt, reason }) => [h("p", { class: "label-line" }, `Attempt ${attempt}`), output([reason])])),
  ];
};

const retryNodes = ({ retries, raise, request, deleteRunData }) => {
  const limit = raise === null ? null : raiseNode(raise);
  const buttons = retries.map(({ item }) =>
    button("Try again", () => void send("/api/retry", { item }), { "id": `retry:${item}`, "class": "button main", "aria-describedby": `retry-effect:${item}` }));
  const others = retries.map(({ item, other }) => (other === null ? null
    : button(other.label, () => void send("/api/retry", { item, answer: other.answer }), { "id": `other:${item}`, "aria-describedby": `other-effect:${item}` })));
  updates.repair = () => {
    for (const b of [...buttons, ...others]) if (b !== null) b.disabled = isSending;
    limit?.update();
  };
  updateButtons();
  return [
    heading("Action required", retries.length + (raise === null ? 0 : 1)),
    h("p", { class: "sub" }, `For the request “${request.title}”`),
    limit?.node ?? null,
    retries.map(({ item, title, text, reasons, effect, wayOut, other, guide, subject }, i) => h("article", { class: "card" },
      h("p", { class: "kind" }, title),
      h("h3", {}, text),
      // A reason can be a command to run, on a line of its own.
      reasons.map((r) => (r.startsWith("git ") ? command(r) : output([r]))),
      guide === null ? null : guideFailedNodes(item, guide),
      other !== null ? h("div", { class: "act" }, h("div", { class: "choices" },
        h("div", { class: "choice" }, buttons[i], h("p", { id: `retry-effect:${item}` }, effect)),
        h("div", { class: "choice" }, others[i], h("p", { id: `other-effect:${item}` }, other.effect))))
      : h("div", { class: "act" }, buttons[i], h("p", { id: `retry-effect:${item}`, class: "quiet" }, effect),
        wayOut === null ? null : [h("p", { class: "quiet" }, wayOut), command(deleteRunData)]),
      sayNode(request.id, subject))),
  ].flat();
};

// ---------------------------------------------------------------- failed tasks and temporary solutions

const failedNodes = ({ failed, deleteRunData }) => [
  heading("Failed tasks", failed.length),
  failed.map((t) => h("article", { class: "card failed" },
    h("h3", {}, t.title),
    t.waiting.length === 0 ? null : h("p", {}, `These tasks wait for it: ${t.waiting.map((w) => `“${w}”`).join(", ")}`),
    onDemand(`failed:${t.id}`, "Show why each attempt failed", t.attempts.map(({ attempt, reasons }) => [h("p", { class: "label-line" }, `Attempt ${attempt}`), output(reasons)])))),
  h("p", { class: "after" }, "Maket does not try a failed task again. In this version, the only way out is to delete the run data:"),
  command(deleteRunData),
].flat();

/** What agents decided themselves. The owner reads it, and nothing waits for them. */
const aloneNodes = ({ decidedAlone, request }) => [
  heading("What agents decided themselves", decidedAlone.length),
  h("p", { class: "sub" }, `No action is required. Press “${SAYS["should-have-told"]}” when Maket should ask you about such a decision. This changes nothing in this request.`),
  h("div", { class: "card" }, h("ul", { class: "own" }, decidedAlone.map((d) => h("li", {},
    h("div", {}, h("b", {}, d.title), h("div", { class: "reading" }, blocks(d.why)), h("p", { class: "quiet" }, d.who)), sayNode(request, d.subject))))),
];

const temporaryNodes = (temporary) => [
  heading("Temporary solutions", temporary.length),
  h("p", { class: "sub" }, "These work now, and must be replaced later. No action is required."),
  temporaryCards(temporary),
].flat();

// ---------------------------------------------------------------- the Build Dashboard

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
  if (route.view === "dashboard") document.title = `${d.title} - Build Dashboard`;
  show("title", d.title);
  show("purpose", d.purpose === "" ? null : d.purpose);
  // Without a description there is no overview.
  byId("overview-link").hidden = d.problems.length > 0 || (d.structure.boxes.length === 0 && d.features.length === 0);
  byId("guide-link").hidden = d.guide === null;
  draw("problems", d.problems.length === 0 ? null : d.problems, (problems) => h("div", { class: "card failed" }, h("h2", {}, "The description has problems"), output(problems)));
  show("simulated", d.simulated);
  show("start-notice", d.notice);
  show("sign-in", signInText(d.signIn));

  const { decision, retries, raise, request, structure, commands } = d;
  const { decides, repairs } = actionsOf(d);
  const approves = decision !== null && decision.approval !== null;
  const about = request === null ? null : { id: request.id, title: request.title };
  // The text depends on the time of now, so it is part of what is compared.
  const wait = request === null || request.wait === null ? null : waitText(request.wait);
  draw("request", { request, wait, isWaiting: decides || repairs, command: commands.request }, requestNodes);
  agents = d.agents;
  current = request?.tasks?.current ?? [];
  drawAgents();
  draw("action", decides ? { decision, structure: approves ? structure : null, request: about } : null, decisionNodes);
  draw("repair", repairs ? { retries, raise, request: about, deleteRunData: commands.deleteRunData } : null, retryNodes);
  draw("failed", d.failed.length === 0 ? null : { failed: d.failed, deleteRunData: commands.deleteRunData }, failedNodes);
  draw("alone", d.decidedAlone.length === 0 ? null : { decidedAlone: d.decidedAlone, request: request.id }, aloneNodes);
  // An approval shows the diagram itself.
  draw("structure", approves || structure.boxes.length === 0 ? null : { structure, notChecked: d.notChecked }, (s) => [
    heading(s.structure.title),
    h("div", { class: "card" }, structureNode(s.structure), s.notChecked.length === 0 ? null : h("p", { class: "quiet more" }, `Imports not checked: ${s.notChecked.join(", ")}.`)),
  ]);
  draw("features", d.features.length === 0 ? null : { features: d.features, version: d.version }, (s) => [
    heading("Features", s.features.length), s.version === null ? null : h("p", { class: "sub" }, s.version), featureRows(s.features),
  ]);
  // These sections show a proposal that is not ready, or that will be replaced.
  for (const id of ["structure", "features", "contracts"]) byId(id).classList.toggle("unfinished", d.version !== null);
  draw("contracts", d.contracts.length === 0 ? null : d.contracts, contractNodes);
  draw("temporary", d.temporary.length === 0 ? null : d.temporary, temporaryNodes);
};

// ---------------------------------------------------------------- requests to the server

const OFFLINE = "Maket can't be reached. Check that the command serve still runs in the terminal.";

/** The view that is open. */
let route = routeOf(location.hash);
/** Whether the address has changed, and the new view is not drawn yet. */
let isNewView = false;
/** How far the person had scrolled on the Build Dashboard. */
let dashboardScroll = 0;

const drawPage = (title, data, make) => {
  document.title = title;
  draw("page", data, make);
};

/** What stands in a view that has nothing to show. */
const NOTHING = { conversation: "There is no request yet, so there is no conversation.", coverage: "The last request has no source document, so there is no list of its entries.", guide: "This project has no guide yet. An agent writes it when a request is built." };

const addressOfData = () => (route.view === "page" ? `/api/page/${encodeURIComponent(route.id)}` : `/api/${route.view}`);

/** Shows what the server gave for the view that is open. */
const renderView = (data) => {
  if (route.view === "dashboard") render(data);
  else if (route.view === "health") drawPage("Run health", data, healthNodes);
  else if (data === null) drawPage("Nothing here", {}, () => nothingNodes(NOTHING[route.view]));
  else if (route.view === "conversation") drawPage(`Conversation: ${data.request.title}`, data, conversationNodes);
  else if (route.view === "coverage") drawPage(`Coverage: ${data.title}`, data, coverageNodes);
  else if (route.view === "guide") drawPage(`Guide: ${data.title}`, data, guideNodes);
  else drawPage(data.title, data, pageNodes);

  if (!isNewView) return;
  isNewView = false;
  byId(route.view === "dashboard" ? "title" : "page-title").focus({ preventScroll: true });
  scrollTo({ top: route.view === "dashboard" ? dashboardScroll : 0, behavior: "instant" });
};

const load = async () => {
  if (route.view === "nothing") {
    show("connection", null);
    return renderView(null);
  }
  const asked = route;
  const response = await fetch(addressOfData()).catch(() => null);
  const isNothing = ["page", "conversation", "coverage", "guide"].includes(asked.view) && response?.status === 404;
  const data = response?.ok ? await response.json().catch(() => null) : null;
  // The person has opened another view during the load. That one is loaded next.
  if (asked !== route) return;
  if (response === null) return show("connection", OFFLINE);
  if (response.status === 401) return show("connection", "You are not signed in. Open the address that the command serve printed in the terminal.");
  if (!response.ok && !isNothing) return show("connection", `Maket could not answer (${response.status}). ${await response.text().catch(() => "")}`);
  if (data === null && !isNothing) return show("connection", OFFLINE);
  show("connection", null);
  renderView(data);
};

/** Makes a function that does `job`. A call during the job leads to one more, so that the newest state is always shown last. */
const oneAtATime = (job) => {
  let running = null;
  let isOutdated = false;
  return () => {
    isOutdated = true;
    running ??= (async () => {
      try {
        while (isOutdated) {
          isOutdated = false;
          await job();
        }
      } finally {
        running = null;
      }
    })();
    return running;
  };
};

/** Loads what the open view shows. */
const refresh = oneAtATime(load);

/** Loads only what the agents do now. When this fails, the next load of the whole dashboard says why. */
const refreshAgents = oneAtATime(async () => {
  if (route.view !== "dashboard") return;
  const response = await fetch("/api/agents").catch(() => null);
  const view = response?.ok ? await response.json().catch(() => null) : null;
  if (view === null) return;
  agents = view;
  drawAgents();
});

/** Shows the view of the address. The Build Dashboard stays in the document, so that nothing that was typed or opened is lost. */
const openView = () => {
  if (route.view === "dashboard") dashboardScroll = scrollY;
  route = routeOf(location.hash);
  isNewView = true;
  const isDashboard = route.view === "dashboard";
  byId("dashboard").hidden = !isDashboard;
  drawn.delete("page");
  byId("page").replaceChildren();
  byId("page").hidden = isDashboard;
  void refresh();
};

/** Sends a decision. `keys` name what the browser has stored of it. That is deleted when the server has accepted it, and then `next` is called. */
const send = async (path, body, keys = [], next = null) => {
  if (isSending || body === null) return;
  isSending = true;
  updateButtons();
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (response === null) show("connection", OFFLINE);
  else if (response.ok) {
    for (const key of keys) sessionStorage.removeItem(key);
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
  if (next !== null && response?.ok === true) return next();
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
  stream.addEventListener("agents", () => void refreshAgents());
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

// A page starts at its top, and the Build Dashboard where the person left it.
history.scrollRestoration = "manual";
addEventListener("hashchange", openView);
byId("dashboard").hidden = route.view !== "dashboard";

void refresh();
listen();
// The times and the end of the sign-in change without an event.
setInterval(refreshSoon, 60_000);
// How long ago an agent reported something.
setInterval(drawTimes, 5000);
