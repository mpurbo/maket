import type { Covered, CoverageRow, CoverageView, Dashboard, Description, Ref, Rule } from "@maket/contracts";
import type { DashboardInput } from "./dashboard.ts";
import { featureFile, featureRef, partFile, partRef, SYSTEM } from "./refs.ts";
import { proofsOf, statusOf } from "./status.ts";
import { addressOf } from "./text.ts";

type Input = Pick<DashboardInput, "shown" | "snapshot" | "required">;
type Groups = NonNullable<NonNullable<NonNullable<Dashboard["decision"]>["approval"]>["coverage"]>;

/** A behaviour or a rule, and its number on its page. The module that writes coverage.md finds the same places, but this one may not import it. */
type Place = Ref & { kind: "behaviour" | "rule"; number: number };

const placesOf = (d: Description): Map<string, Place> => {
  const rules = (file: string, ref: Ref, list: Rule[]): [string, Place][] => list.map((r, i) => [`${file}#${r.id}`, { ...ref, kind: "rule", number: i + 1 }]);
  return new Map([
    ...rules(SYSTEM, { title: "Overview", to: addressOf(SYSTEM)! }, d.system.rules),
    ...d.features.flatMap((f): [string, Place][] => [
      ...f.behaviours.map((b): [string, Place] => [b.id, { ...featureRef(f), kind: "behaviour", number: Number(b.id.split("/").at(-1)) }]),
      ...rules(featureFile(f), featureRef(f), f.rules),
    ]),
    ...d.parts.flatMap((p) => rules(partFile(d, p), partRef(d, p.id)!, p.rules)),
  ]);
};

export const listed = (words: (string | number)[]): string => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** One link for each page, such as "Add a note, behaviours 1 and 3". */
const refsOf = (places: Place[]): Ref[] => [...Map.groupBy(places, (p) => `${p.to} ${p.kind}`).values()].map((group) => {
  const { title, to, kind } = group[0]!;
  return { title: `${title}, ${kind}${group.length === 1 ? "" : "s"} ${listed(group.map((p) => p.number).sort((a, b) => a - b))}`, to };
});

const LEFT_OUT: Record<Exclude<Covered["status"], "included">, CoverageRow["status"]> = { "later": "Later", "dropped": "Dropped", "not-a-requirement": "Not a requirement" };

/** One row for each entry that the latest valid proposal says something about, in the order of the document. */
const rowsOf = ({ shown, snapshot, required }: Input): CoverageRow[] => {
  const places = placesOf(shown);
  const proofs = new Map(shown.features.flatMap((f) => f.behaviours).map((b) => [b.id, proofsOf(b)]));
  return (snapshot.source?.entries ?? []).flatMap((entry): CoverageRow[] => {
    const covered = snapshot.coverage?.find((c) => c.entry === entry.number);
    if (covered === undefined) return [];
    if (covered.status !== "included") return [{ ...entry, status: LEFT_OUT[covered.status], where: [], why: covered.why ?? "" }];
    const names = [...new Set(covered.where)];
    // The id of a rule stands after the path of its page.
    const behaviours = names.filter((name) => !name.includes("#"));
    return [{ ...entry, status: behaviours.length === 0 ? "Rule" : statusOf(behaviours.flatMap((id) => proofs.get(id) ?? [{ id, part: null }]), snapshot, required), where: refsOf(names.flatMap((name) => places.get(name) ?? [])), why: null }];
  });
};

/** What the proposal that waits does with the entries, in the groups in which the owner reads them. */
export const coverageGroups = (i: Input): Groups | null => {
  if (i.snapshot.source === null) return null;
  const rows = rowsOf(i);
  const only = (status: CoverageRow["status"]): CoverageRow[] => rows.filter((r) => r.status === status);
  return { included: rows.filter((r) => r.why === null), later: only("Later"), dropped: only("Dropped"), notRequired: only("Not a requirement") };
};

/** What became of the source document of the last request, or null when it has none. */
export const coverageView = (i: Input): CoverageView | null => {
  const { change, source } = i.snapshot;
  return change === null || source === null ? null : { kind: "Coverage", project: i.shown.system.title, title: source.name, folder: `maket/sources/${change.id}`, rows: rowsOf(i) };
};
