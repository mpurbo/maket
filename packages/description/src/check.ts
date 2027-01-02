import { Ajv2020 } from "ajv/dist/2020.js";
import type { ContractPage, Description, Problem } from "@maket/contracts";
import { checkSteps } from "./steps.ts";
import { featurePath, partPath } from "./tree.ts";

/** The values that occur more than once, each at its second place. */
const repeated = <T>(items: T[], id: (item: T) => string): T[] =>
  items.filter((item, i) => items.findIndex((other) => id(other) === id(item)) < i);

/** The groups of these parts that are tested with one command. */
const sameCommand = (d: Description, parts: string[]): string[][] =>
  [...Map.groupBy(parts.filter((id) => d.parts.some((p) => p.id === id)), (id) => d.parts.find((p) => p.id === id)!.commands.test.trim()).values()].filter((same) => same.length > 1);

const checkFeatures = (d: Description): Problem[] => {
  const parts = new Set(d.parts.map((p) => p.id));
  const contracts = new Set(d.contracts.map((c) => c.id));
  const features = new Set(d.features.map((f) => f.id));
  const behaviours = d.features.flatMap((f) => f.behaviours.map((b) => ({ ...b, where: featurePath(f) })));
  return [
    ...d.features
      .filter((f) => f.parent !== null && !features.has(f.parent))
      .map((f) => ({ where: featurePath(f), what: `The feature page features/${f.parent}/feature.md is missing` })),
    ...d.features.flatMap((f) => f.contracts
      .filter((c) => !contracts.has(c))
      .map((c) => ({ where: featurePath(f), what: `The page names the contract ${c}, which does not exist` }))),
    ...behaviours.flatMap((b) => b.parts
      .filter((p) => !parts.has(p))
      .map((p) => ({ where: b.where, what: `The behaviour ${b.id} names the part ${p}, which does not exist` }))),
    ...behaviours.flatMap((b) => sameCommand(d, b.parts)
      .map((same) => ({ where: b.where, what: `The behaviour ${b.id} belongs to ${same.join(" and ")}, which have the same test command. Maket can't tell their tests apart, so each needs its own` }))),
    ...repeated(behaviours, (b) => b.id)
      .map((b) => ({ where: b.where, what: `Two behaviours have the id ${b.id}` })),
  ];
};

/** The first repository that a part names, and each other one at the part that names it. */
const checkRepositories = (d: Description): Problem[] => {
  const named = d.parts.flatMap((p) => (p.repo === undefined ? [] : [{ repo: p.repo, where: partPath(d, p) }]));
  return named.filter((n) => n.repo !== named[0]!.repo)
    .map((n) => ({ where: n.where, what: `Maket works with one repository, but the parts name two: ${named[0]!.repo}, ${n.repo}` }));
};

const checkParts = (d: Description): Problem[] => {
  const parts = new Set(d.parts.map((p) => p.id));
  return [
    ...repeated(d.parts, (p) => p.id)
      .map((p) => ({ where: partPath(d, p), what: `Two parts have the id ${p.id}` })),
    ...d.parts
      .filter((p) => p.parent !== null && !parts.has(p.parent))
      .map((p) => ({ where: partPath(d, p), what: `The part ${p.id} is inside ${p.parent}, which has no page` })),
    ...d.parts.flatMap((p) => p.uses
      .filter((u) => !parts.has(u))
      .map((u) => ({ where: partPath(d, p), what: `The part ${p.id} uses ${u}, which does not exist` }))),
    ...checkRepositories(d),
  ];
};

const checkExamples = (c: ContractPage): Problem[] => {
  const folder = `contracts/${c.id}`;
  if (c.schema === null || (typeof c.schema !== "object" && typeof c.schema !== "boolean")) {
    return [{ where: `${folder}/schema.json`, what: "This is not a valid JSON Schema: it must be an object" }];
  }
  // `strictSchema` finds a misspelt keyword, which would otherwise make the schema accept everything.
  const ajv = new Ajv2020({ strictSchema: true, strictTypes: false, strictTuples: false, validateFormats: false, logger: false });
  try {
    const matches = ajv.compile(c.schema);
    return c.examples.flatMap((e) => matches(e.value) ? [] : [{
      where: `${folder}/examples/${e.name}.json`,
      what: `The example does not match the schema: ${ajv.errorsText(matches.errors, { dataVar: "example" })}`,
    }]);
  } catch (e) {
    return [{ where: `${folder}/schema.json`, what: `This is not a valid JSON Schema: ${e instanceof Error ? e.message : String(e)}` }];
  }
};

const checkContracts = (d: Description): Problem[] => {
  const parts = new Set(d.parts.map((p) => p.id));
  return d.contracts.flatMap((c) => [
    ...[...(c.producer === null ? [] : [c.producer]), ...c.consumers]
      .filter((p) => !parts.has(p))
      .map((p) => ({ where: `contracts/${c.id}/contract.md`, what: `The contract ${c.id} names the part ${p}, which does not exist` })),
    ...checkExamples(c),
  ]);
};

const checkDecisions = (d: Description): Problem[] => {
  const ids = new Set([...d.parts, ...d.contracts, ...d.features].map((page) => page.id));
  return d.decisions.flatMap((x) => (x.about ?? [])
    .filter((id) => !ids.has(id))
    .map((id) => ({ where: `decisions/${x.id}.md`, what: `The decision ${x.id} is about ${id}, which is no part, contract or feature` })));
};

const checkDiagrams = (d: Description): Problem[] => {
  const parts = d.parts.map((p) => p.id);
  return [...d.features.map((f) => ({ ...f, where: featurePath(f) })), ...d.contracts.map((c) => ({ ...c, where: `contracts/${c.id}/contract.md` }))]
    .flatMap(({ steps, where }) => (steps === undefined ? [] : checkSteps(steps, parts).map((reason) => ({ where, what: `The steps can't be drawn: ${reason}` }))));
};

/** Finds names that lead nowhere, ids used twice, examples that do not match their schema, and steps that can't be drawn. */
export const checkDescription = (d: Description): Problem[] =>
  [...checkFeatures(d), ...checkParts(d), ...checkContracts(d), ...checkDecisions(d), ...checkDiagrams(d)];
