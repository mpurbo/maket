import type { ContractPage, Description, StructuralChange } from "@maket/contracts";
import { partChain } from "./tree.ts";

/** JSON text in which the order of the keys means nothing. */
export const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v);

const same = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b);

const topOf = (d: Description, id: string): string => {
  const part = d.parts.find((p) => p.id === id);
  return part === undefined ? id : partChain(d, part)[0]!.id;
};

/** A contract is structural unless everyone it connects is inside one top-level part. */
const isStructural = (d: Description) => (c: ContractPage): boolean =>
  c.stability !== "internal"
  || c.producer === null
  || c.consumers.length === 0
  || new Set([c.producer, ...c.consumers].map((id) => topOf(d, id))).size > 1;

const compareContract = (before: ContractPage, after: ContractPage): { changed: boolean; breaks: boolean } => {
  const example = (c: ContractPage, name: string): unknown => c.examples.find((e) => e.name === name);
  const breaks = !same(before.schema, after.schema)
    || before.producer !== after.producer
    || before.examples.some((e) => !same(e, example(after, e.name) ?? null));
  const { title: _before, ...saidBefore } = before;
  const { title: _after, ...saidAfter } = after;
  return { changed: breaks || !same(saidBefore, saidAfter), breaks };
};

const byId = <T extends { id: string }>(items: T[]): Map<string, T> => new Map(items.map((i) => [i.id, i]));
const idsOf = (...maps: Map<string, unknown>[]): string[] => [...new Set(maps.flatMap((m) => [...m.keys()]))].sort();

/** The structural differences between two versions. Changes inside a top-level part are not structural. */
export const structuralChanges = (before: Description | null, after: Description): StructuralChange[] => {
  const parts = (d: Description | null) => byId((d?.parts ?? []).filter((p) => p.parent === null));
  const contracts = (d: Description | null) => (d === null ? byId<ContractPage>([]) : byId(d.contracts.filter(isStructural(d))));
  const [partsBefore, partsAfter] = [parts(before), parts(after)];
  const [contractsBefore, contractsAfter] = [contracts(before), contracts(after)];
  const [decisionsBefore, decisionsAfter] = [byId(before?.decisions ?? []), byId(after.decisions)];

  return [
    ...idsOf(partsBefore, partsAfter).flatMap((id): StructuralChange[] =>
      !partsBefore.has(id) ? [{ kind: "part-added", id, breaks: false }]
      : !partsAfter.has(id) ? [{ kind: "part-removed", id, breaks: true }]
      : []),
    ...idsOf(contractsBefore, contractsAfter).flatMap((id): StructuralChange[] => {
      const [old, now] = [contractsBefore.get(id), contractsAfter.get(id)];
      if (old === undefined) return [{ kind: "contract-added", id, breaks: false }];
      if (now === undefined) return [{ kind: "contract-removed", id, breaks: true }];
      const { changed, breaks } = compareContract(old, now);
      return changed ? [{ kind: "contract-changed", id, breaks }] : [];
    }),
    ...idsOf(decisionsBefore, decisionsAfter)
      .filter((id) => !same(decisionsBefore.get(id) ?? null, decisionsAfter.get(id) ?? null))
      .map((id): StructuralChange => ({ kind: "decision-changed", id, breaks: false })),
  ];
};
