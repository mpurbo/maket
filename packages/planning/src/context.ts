import type { Behaviour, Commands, ContractPage, Description, PartPage, Rule, Task } from "@maket/contracts";

const list = (items: string[]): string => (items.length === 0 ? "None." : items.map((i) => `- ${i}`).join("\n"));
const json = (value: unknown): string => `\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;
const paragraphs = (...parts: string[]): string => parts.filter((p) => p !== "").join("\n\n");
const section = (heading: string, ...parts: string[]): string => paragraphs(`## ${heading}`, ...parts);

const facts = (paths: string[], tests: string[], commands: Commands): string[] => [
  `Paths: ${paths.join(", ")}`,
  `Tests: ${tests.join(", ")}`,
  `Test command: \`${commands.test}\``,
  ...(commands.check === null ? [] : [`Check command: \`${commands.check}\``]),
];

/** The task's part and the parts it is inside, the nearest first. */
const partsOf = (task: Task, d: Description): PartPage[] => {
  const up = (id: string | null, seen: PartPage[]): PartPage[] => {
    const part = d.parts.find((p) => p.id === id);
    return part === undefined || seen.includes(part) ? seen : up(part.parent, [...seen, part]);
  };
  return up(task.part, []);
};

const partSection = (task: Task, d: Description, part: PartPage | undefined): string => {
  if (part !== undefined) {
    return section("Part", `${part.title} (${part.id})`, list([`Stack: ${part.stack}`, ...facts(part.paths, part.tests, part.commands)]), part.body);
  }
  const endToEnd = task.part === null ? d.system.endToEnd : null;
  return section("Part", "This task tests the parts together, end to end.", endToEnd === null ? "" : list(facts(endToEnd.paths, endToEnd.tests, endToEnd.commands)));
};

const contractText = (c: ContractPage): string => paragraphs(
  `### ${c.title} (${c.id})`,
  list([`Produced by: ${c.producer ?? "an outside system"}`, `Used by: ${c.consumers.join(", ")}`, `Stability: ${c.stability}`]),
  c.body,
  "Schema:",
  json(c.schema),
  ...c.examples.flatMap((e) => [`Example ${e.name}:`, json(e.value)]),
);

/** An agent must not build the same behaviour in the other parts. */
const sharedNote = ({ part }: Task, { parts }: Behaviour): string =>
  (parts.length < 2 ? "" : ` (It belongs to ${parts.join(" and ")}. This task builds and tests it only in ${part}.)`);

/** Everything from the description that a session needs for one task, as Markdown. */
export const buildContext = (task: Task, d: Description, rules: Rule[]): string => {
  const parts = partsOf(task, d);
  const pages = d.features.filter((f) => f.behaviours.some((b) => task.behaviours.includes(b.id)));
  const ids = parts.map((p) => p.id);
  const contracts = d.contracts.filter((c) =>
    task.part === null
      ? pages.some((f) => f.contracts.includes(c.id))
      : (c.producer !== null && ids.includes(c.producer)) || c.consumers.some((id) => ids.includes(id)));
  const given = [...parts.map((p) => p.body), ...contracts.map((c) => c.body), ...rules.map((r) => r.text)].join("\n");
  // A decision about a feature also counts for its detail pages, and one about a part for the parts inside it.
  const about = new Set([...ids, ...contracts.map((c) => c.id), ...pages.flatMap((f) => [f.id, f.parent])]);
  const decisions = d.decisions.filter((x) => given.includes(x.id) || x.about?.some((id) => about.has(id)));

  return `${paragraphs(
    section("Task", `${task.title} (${task.id})`, "You may change only these paths:", list(task.paths)),
    section("Behaviours", list(pages.flatMap((f) => f.behaviours).filter((b) => task.behaviours.includes(b.id)).map((b) => `[${b.id}] ${b.text}${sharedNote(task, b)}`))),
    section("Rules", list(rules.map((r) => `${r.id}: ${r.text}`))),
    partSection(task, d, parts[0]),
    section("Contracts", ...(contracts.length === 0 ? ["None."] : contracts.map(contractText))),
    section("Decisions", ...(decisions.length === 0 ? ["None."] : decisions.map((x) => paragraphs(`### ${x.title} (${x.id})`, x.body)))),
  )}\n`;
};
