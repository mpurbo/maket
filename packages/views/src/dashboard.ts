import { commandLine } from "@maket/contracts";
import type { Dashboard, Description, Snapshot } from "@maket/contracts";
import { decisionView } from "./decision.ts";
import { refusedEnd, requestView, titleOf } from "./request.ts";
import { topOf } from "./status.ts";
import { structure } from "./structure.ts";

export type DashboardInput = {
  /** The description in main, or null when it has none that can be read. */
  main: Description | null;
  /** The description to show: that of the proposal, of the open request, or of main. */
  shown: Description;
  /** The behaviours that the open request must build. */
  required: string[];
  snapshot: Snapshot;
  isSimulated: boolean;
  /** A message about the start of Maket. It is shown until the first request. */
  notice: string | null;
  /** The full paths of the program and of the project, for the commands. */
  program: string;
  project: string;
};

const SIMULATED = "Simulated agent. A script returns prepared results. It does not react to your comments.";

const retryOf = (s: Snapshot): Dashboard["retry"] => {
  const item = refusedEnd(s);
  if (item === null) return null;
  const reasons = item.text.split("\n").slice(1).map((line) => line.replace(/^- /, "")).filter((line) => line.trim() !== "");
  return reasons.some((r) => r.startsWith("end to end: "))
    ? { text: "The tests across all parts failed.", reasons, wayOut: "If they fail each time, the only way out in this version is to delete the run data." }
    : { text: "The main branch could not be updated.", reasons, wayOut: null };
};

/** The tasks that failed too often, each with the tasks that can't start because of it. */
const failedOf = ({ tasks }: Snapshot): Dashboard["failed"] => {
  const waitingFor = (id: string, seen: string[]): string[] =>
    tasks.filter((t) => t.needs.includes(id)).reduce((all, t) => (all.includes(t.id) ? all : waitingFor(t.id, [...all, t.id])), seen);
  return tasks.filter((t) => t.status === "set-aside").map((t) => {
    const waiting = waitingFor(t.id, []);
    return { id: t.id, title: t.title, reasons: t.notes, waiting: tasks.filter((other) => waiting.includes(other.id)).map((other) => other.title) };
  });
};

const temporaryOf = (d: Description, s: Snapshot): Dashboard["temporary"] => {
  const partOf = new Map(d.features.flatMap((f) => f.behaviours).map((b) => [b.id, b.part]));
  return s.standIns.map((i) => {
    const parts = new Set(i.behaviours.flatMap((b) => partOf.get(b) ?? []).map((id) => topOf(d, id)));
    return { id: i.id, title: titleOf(i), effect: i.effect ?? null, parts: d.parts.filter((p) => parts.has(p.id)).map((p) => p.title), todo: i.todo };
  });
};

/** Everything that the Build Dashboard shows. The browser and the terminal only draw it. */
export const dashboard = (i: DashboardInput): Dashboard => {
  const { shown, snapshot } = i;
  const command = (name: string, ...more: string[]): string => commandLine("node", i.program, name, i.project, ...more);
  return {
    title: shown.system.title,
    purpose: shown.system.purpose,
    simulated: i.isSimulated ? SIMULATED : null,
    notice: snapshot.change === null ? i.notice : null,
    request: requestView(snapshot),
    decision: decisionView(i),
    retry: retryOf(snapshot),
    failed: failedOf(snapshot),
    structure: structure(i),
    temporary: temporaryOf(shown, snapshot),
    commands: { request: command("request", "request.md"), deleteRunData: command("delete-run-data") },
  };
};
