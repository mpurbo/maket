import type { Overview, TraceLine } from "@maket/contracts";
import { readText } from "./config.ts";
import type { ProjectData } from "./config.ts";

export type Answer = { status: number; body: unknown };

/** Sends requests to the engine that `maket serve` started for a project. */
export type Client = (method: "GET" | "POST", path: string, body?: unknown) => Promise<Answer>;

export class NotRunning extends Error {}

/** The address and the token are in the data folder of the project. */
export const clientFor = async (data: ProjectData): Promise<Client> => {
  const [address, token] = [await readText(data.addressFile), await readText(data.tokenFile)];
  if (address === null || token === null) throw new NotRunning();
  return async (method, path, body) => {
    const response = await fetch(`${address}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).catch(() => {
      // An engine that was killed leaves its address behind.
      throw new NotRunning();
    });
    const text = await response.text();
    try {
      return { status: response.status, body: JSON.parse(text) as unknown };
    } catch {
      return { status: response.status, body: text.trim() };
    }
  };
};

const PHASES: Record<NonNullable<Overview["phase"]>, string> = {
  shaping: "Maket is writing the description of the change.",
  "waiting-for-owner": "The run waits for your answers.",
  planning: "Maket is planning the tasks.",
  building: "Maket is building and checking the tasks.",
  closing: "Maket is merging the change into the main branch.",
  closed: "The change is complete and merged into the main branch.",
  stopped: "The run has stopped. Look at what needs you.",
};

const CHANGES: Record<Overview["changed"][number]["kind"], string> = {
  "part-added": "New part",
  "part-removed": "Removed part",
  "contract-added": "New contract",
  "contract-removed": "Removed contract",
  "contract-changed": "Changed contract",
  "decision-changed": "Changed decision",
};

const indent = (text: string): string => text.split("\n").join("\n  ");

/** The first page, as text for a terminal. */
export const overviewText = (o: Overview): string => {
  const title = new Map(o.parts.map((p) => [p.id, p.title]));
  const nameOf = (id: string): string => title.get(id) ?? id;
  const section = (heading: string, lines: string[], none: string): string[] => ["", `${heading}:`, ...(lines.length === 0 ? [`  ${none}`] : lines)];
  return [
    o.purpose === "" ? o.title : `${o.title}: ${o.purpose}`,
    o.phase === null ? "No change has been requested yet." : PHASES[o.phase],
    ...section("What needs you", o.needsYou.flatMap((i) => [
      `- ${i.id}: ${indent(i.text)}`,
      ...(i.options.length === 0 ? [] : [`  Options: ${i.options.map((option) => (option === i.recommendation ? `${option} (recommended)` : option)).join(", ")}`]),
    ]), "Nothing needs you now."),
    ...section("Parts", o.parts.flatMap((p) => [
      `- ${p.title} (${p.id})`,
      ...p.features.map((f) => `  - ${f.title}: ${f.status}${f.note === null ? "" : `, instead of ${f.note}`}`),
    ]), "There are no parts yet."),
    ...section("Links between parts", o.links.map((l) => `- ${nameOf(l.to)} uses ${l.title}, which ${nameOf(l.from)} provides.`), "No part uses another part yet."),
    ...section("Changed since you last looked", o.changed.map((c) => `- ${CHANGES[c.kind]}: ${c.id}${c.breaks ? " (this breaks what uses it now)" : ""}`), "Nothing changed in the structure."),
  ].join("\n");
};

/** Everything that happened to a task, each line below its cause. */
export const traceText = (lines: TraceLine[]): string =>
  lines.map((l) => `${"  ".repeat(l.depth)}${l.text.split("\n").join(`\n${"  ".repeat(l.depth + 1)}`)}`).join("\n");
