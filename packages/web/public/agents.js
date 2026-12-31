// What each agent does now. The nodes stay when only the time passes, so that a person can read and select them.
import { h, onDemand, output } from "./nodes.js";
import { agoText, silentText, workingText } from "./words.js";

export { agoText, silentText } from "./words.js";

const clock = (at) => new Date(at).toLocaleTimeString("en-GB");

/** How long a row has worked, and when its last report came. */
const timesOf = ({ detail, isAgent, since, reports }, limitMinutes, now) => {
  const [working, last] = [workingText(now - Date.parse(since)), reports.at(-1)];
  const quietMs = now - Date.parse(last?.at ?? since);
  const silent = isAgent ? silentText(quietMs, limitMinutes) : null;
  return {
    worked: detail === null ? `${working[0].toUpperCase()}${working.slice(1)}` : `${detail}, ${working}`,
    reported: silent ?? (last === undefined ? "" : `${clock(last.at)}, ${agoText(quietMs)}`), isSilent: silent !== null,
  };
};

/** Writes the times of the rows again, and changes nothing else. `list` is the list that `agentsNodes` made for this view. */
export const writeTimes = (list, { rows, limitMinutes }, now) => rows.forEach((row, i) => {
  const { worked, reported, isSilent } = timesOf(row, limitMinutes, now);
  const [first, second] = list.children[i].querySelectorAll(".when");
  first.textContent = worked;
  if (second === undefined) return;
  second.textContent = reported;
  second.classList.toggle("silent", isSilent);
});

const rowNode = ({ id, title, isAgent, reports, reasons }) => h("li", {},
  h("div", {}, h("b", {}, title), h("span", { class: "when" })),
  isAgent ? h("div", { class: "doing" }, h("span", {}, reports.at(-1)?.text ?? "No report yet"), h("span", { class: "when" })) : null,
  reasons.length === 0 ? null : onDemand(`agent-why:${id}`, "Show why the last attempt failed", output(reasons)),
  reports.length === 0 ? null : onDemand(`agent-reports:${id}`, "Show the last reports",
    h("ul", { class: "past" }, reports.toReversed().map((r) => h("li", {}, h("span", {}, clock(r.at)), h("span", {}, r.text))))));

/** The rows of what works now. `now` is a time in milliseconds. */
export const agentsNodes = (view, now) => {
  if (view.rows.length === 0) return [];
  const list = h("ul", { class: "live" }, view.rows.map(rowNode));
  writeTimes(list, view, now);
  const title = view.rows.some((r) => r.isAgent) ? "What the agents do now" : "What Maket does now";
  return [h("p", { class: "label-line" }, `${title} (${view.rows.length})`), list];
};
