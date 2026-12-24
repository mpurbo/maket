// The first page of Maket. It uses only the local API, and writes every text with textContent.
"use strict";

const PHASES = {
  shaping: "Maket is writing the description of the change.",
  "waiting-for-owner": "The run waits for your answers.",
  planning: "Maket is planning the tasks.",
  building: "Maket is building and checking the tasks.",
  closing: "Maket is merging the change into the main branch.",
  closed: "The change is complete and merged into the main branch.",
  stopped: "The run has stopped. Look at what needs you.",
};

const CHANGES = {
  "part-added": "New part",
  "part-removed": "Removed part",
  "contract-added": "New contract",
  "contract-removed": "Removed contract",
  "contract-changed": "Changed contract",
  "decision-changed": "Changed decision",
};

const byId = (id) => document.getElementById(id);

const el = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className !== undefined) node.className = className;
  return node;
};

const fill = (node, children) => {
  node.replaceChildren(...children);
  return node;
};

const showProblem = (text) => {
  byId("problem").textContent = text ?? "";
  byId("problem").hidden = text === null;
};

const post = async (path, body) => {
  const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (response.status === 409) showProblem((await response.json()).reason);
  else if (!response.ok) showProblem(`Maket refused this (${response.status}).`);
  else showProblem(null);
  await refresh();
};

const itemNode = (item) => {
  const node = el("article", undefined, "item");
  node.append(el("p", item.text, "text"));
  if (item.options.length === 0) {
    node.append(el("p", "There is nothing to answer. This stays in the list until a later change replaces it.", "hint"));
    return node;
  }
  const buttons = el("div", undefined, "buttons");
  for (const option of item.options) {
    const isRecommended = option === item.recommendation;
    const button = el("button", isRecommended ? `${option} (recommended)` : option, isRecommended ? "recommended" : undefined);
    button.type = "button";
    button.addEventListener("click", () => {
      for (const other of buttons.querySelectorAll("button")) other.disabled = true;
      void post(`/api/items/${encodeURIComponent(item.id)}`, { answer: option });
    });
    buttons.append(button);
  }
  node.append(buttons);
  return node;
};

const partNode = (part) => {
  const node = el("article", undefined, "part");
  node.append(el("h3", part.title));
  if (part.features.length === 0) {
    node.append(el("p", "This part has no features yet.", "hint"));
    return node;
  }
  const list = el("ul");
  for (const feature of part.features) {
    const line = el("li");
    const words = feature.note === null ? feature.status : `${feature.status}, instead of ${feature.note}`;
    line.append(el("span", feature.title, "feature"), el("span", words, `status ${feature.status.replaceAll(" ", "-")}`));
    list.append(line);
  }
  node.append(list);
  return node;
};

const render = (overview) => {
  const titles = new Map(overview.parts.map((p) => [p.id, p.title]));
  const nameOf = (id) => titles.get(id) ?? id;

  document.title = `${overview.title} - Maket`;
  byId("title").textContent = overview.title;
  byId("purpose").textContent = overview.purpose;
  byId("phase").textContent = overview.phase === null ? "No change has been requested yet." : PHASES[overview.phase] ?? overview.phase;

  fill(byId("needs"), overview.needsYou.length === 0 ? [el("p", "Nothing needs you now.", "hint")] : overview.needsYou.map(itemNode));
  fill(byId("parts"), overview.parts.length === 0 ? [el("p", "There are no parts yet.", "hint")] : overview.parts.map(partNode));

  const links = el("ul");
  for (const link of overview.links) links.append(el("li", `${nameOf(link.to)} uses ${link.title}, which ${nameOf(link.from)} provides.`));
  fill(byId("links"), overview.links.length === 0 ? [el("p", "No part uses another part yet.", "hint")] : [links]);

  const changes = el("ul");
  for (const change of overview.changed) {
    changes.append(el("li", `${CHANGES[change.kind] ?? change.kind}: ${change.id}${change.breaks ? " (this breaks what uses it now)" : ""}`));
  }
  fill(byId("changed"), overview.changed.length === 0 ? [el("p", "Nothing changed in the structure.", "hint")] : [changes]);
  byId("looked").hidden = overview.changed.length === 0;
};

const refresh = async () => {
  try {
    const response = await fetch("/api/overview");
    if (response.status === 401) return showProblem("This page is not signed in. Open the address that `maket serve` printed.");
    if (!response.ok) return showProblem(`Maket could not answer (${response.status}).`);
    render(await response.json());
  } catch {
    showProblem("Maket can't be reached. Check that `maket serve` is still running.");
  }
};

let scheduled = null;
const refreshSoon = () => {
  if (scheduled !== null) return;
  scheduled = setTimeout(() => {
    scheduled = null;
    void refresh();
  }, 100);
};

const canNotify = () => "Notification" in window;

const listen = () => {
  const stream = new EventSource("/api/stream");
  stream.addEventListener("open", () => {
    showProblem(null);
    refreshSoon();
  });
  stream.addEventListener("changed", refreshSoon);
  stream.addEventListener("notify", (event) => {
    if (canNotify() && Notification.permission === "granted") new Notification("Maket", { body: JSON.parse(event.data) });
  });
  // The browser connects again by itself.
  stream.addEventListener("error", () => showProblem("Maket can't be reached. Check that `maket serve` is still running."));
};

byId("looked").addEventListener("click", () => void post("/api/looked", {}));

const notifications = byId("notifications");
notifications.hidden = !canNotify() || Notification.permission !== "default";
// The browser is asked only after this click.
notifications.addEventListener("click", async () => {
  await Notification.requestPermission();
  notifications.hidden = Notification.permission !== "default";
});

void refresh();
listen();
