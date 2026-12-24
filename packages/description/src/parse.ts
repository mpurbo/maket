import { parseDocument } from "yaml";
import { z } from "zod";
import type { ContractPage, DecisionPage, Description, FeaturePage, Files, PartPage, Problem, Result, SystemPage } from "@maket/contracts";

const texts = z.array(z.string());
const rules = z.array(z.strictObject({ id: z.string(), text: z.string() })).default([]);
const commands = z.strictObject({ test: z.string(), check: z.string().nullable().default(null) });

const SystemHeader = z.strictObject({
  title: z.string(),
  purpose: z.string(),
  rules,
  risks: z.array(z.strictObject({ area: z.string(), paths: texts })).default([]),
  end_to_end: z.strictObject({ paths: texts, tests: texts, commands }).nullable().default(null),
});

const FeatureHeader = z.strictObject({
  title: z.string(),
  contracts: texts.default([]),
  rules,
  // `part` must be written, also for an end-to-end behaviour, so that a forgotten part is noticed.
  behaviours: z.array(z.strictObject({ id: z.union([z.int(), z.string()]), part: z.string().nullable(), text: z.string() })).default([]),
});

const PartHeader = z.strictObject({
  title: z.string(),
  stack: z.string(),
  paths: texts,
  tests: texts,
  uses: texts.default([]),
  commands,
  rules,
});

const ContractHeader = z.strictObject({
  title: z.string(),
  producer: z.string().nullable(),
  consumers: texts,
  stability: z.enum(["internal", "deployed", "external"]),
});

const DecisionHeader = z.strictObject({ title: z.string() });

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const wrong = (where: string, what: string): { ok: false; problems: Problem[] } => ({ ok: false, problems: [{ where, what }] });

/** All values, or all problems. */
const all = <T>(results: Result<T>[]): Result<T[]> => {
  const problems = results.flatMap((r) => (r.ok ? [] : r.problems));
  return problems.length > 0 ? { ok: false, problems } : ok(results.flatMap((r) => (r.ok ? [r.value] : [])));
};

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e)).split("\n")[0]!.replace(/:$/, "");

const PAGE = /^\uFEFF?---[ \t]*\r?\n((?:.*\r?\n)*?)---[ \t]*(?:\r?\n|$)/;

const readYaml = (where: string, text: string): Result<unknown> => {
  try {
    const doc = parseDocument(text);
    const error = doc.errors[0];
    // The header starts on the second line of the file.
    const line = error?.linePos === undefined ? "" : ` at line ${error.linePos[0].line + 1}`;
    return error === undefined ? ok(doc.toJS()) : wrong(where, `The YAML header can't be read${line}: ${messageOf(error).replace(/ at line \d+, column \d+$/, "")}`);
  } catch (e) {
    return wrong(where, `The YAML header can't be read: ${messageOf(e)}`);
  }
};

const readJson = (where: string, text: string): Result<unknown> => {
  try {
    return ok(JSON.parse(text.replace(/^\uFEFF/, "")));
  } catch (e) {
    return wrong(where, `The JSON can't be read: ${messageOf(e)}`);
  }
};

const explain = (issue: z.core.$ZodIssue): string => {
  const field = issue.path.join(".");
  if (issue.code === "unrecognized_keys") {
    const keys = issue.keys.map((k) => [...issue.path, k].join(".")).join(", ");
    return `The header has a field that Maket does not know: ${keys}`;
  }
  return issue.input === undefined && issue.code === "invalid_type"
    ? `The field ${field} is missing in the header`
    : `The field ${field} in the header is not valid: ${issue.message}`;
};

const readPage = <T>(where: string, text: string, header: z.ZodType<T>): Result<{ header: T; body: string }> => {
  const found = PAGE.exec(text);
  if (found === null) return wrong(where, "The page does not start with a YAML header between two lines of ---");
  const yaml = readYaml(where, found[1]!);
  if (!yaml.ok) return yaml;
  if (yaml.value === null || yaml.value === undefined) return wrong(where, "The YAML header is empty");
  if (typeof yaml.value !== "object" || Array.isArray(yaml.value)) return wrong(where, "The YAML header must hold fields, such as title: Notes");
  const checked = header.safeParse(yaml.value, { reportInput: true });
  return checked.success
    ? ok({ header: checked.data, body: text.slice(found[0].length).trim() })
    : { ok: false, problems: checked.error.issues.map((i) => ({ where, what: explain(i) })) };
};

const map = <A, B>(r: Result<A>, f: (a: A) => B): Result<B> => (r.ok ? ok(f(r.value)) : r);

const system = (files: Files): Result<SystemPage> => {
  const text = files["system.md"];
  if (text === undefined) return wrong("system.md", "The page is missing");
  return map(readPage("system.md", text, SystemHeader), ({ header: { end_to_end, ...rest }, body }) => ({ ...rest, endToEnd: end_to_end, body }));
};

const feature = (where: string, text: string, folder: string, page: string): Result<FeaturePage> => {
  const isTop = page === "feature";
  const id = isTop ? folder : `${folder}.${page}`;
  return map(readPage(where, text, FeatureHeader), ({ header, body }) => ({
    ...header,
    id,
    parent: isTop ? null : folder,
    behaviours: header.behaviours.map((b) => ({ ...b, id: `${id}/${b.id}` })),
    body,
  }));
};

const part = (where: string, text: string, folders: string[]): Result<PartPage> =>
  map(readPage(where, text, PartHeader), ({ header, body }) => ({ ...header, id: folders.at(-1)!, parent: folders.at(-2) ?? null, body }));

const contract = (files: Files, id: string): Result<ContractPage> => {
  const folder = `contracts/${id}`;
  const file = (path: string): Result<string> => {
    const text = files[path];
    return text === undefined ? wrong(path, "The file is missing") : ok(text);
  };
  const pagePath = `${folder}/contract.md`;
  const schemaPath = `${folder}/schema.json`;
  const pageText = file(pagePath);
  const schemaText = file(schemaPath);
  const page = pageText.ok ? readPage(pagePath, pageText.value, ContractHeader) : pageText;
  const schema = schemaText.ok ? readJson(schemaPath, schemaText.value) : schemaText;
  const names = Object.keys(files).flatMap((path) => {
    const found = /^contracts\/([^/]+)\/examples\/([^/]+)\.json$/.exec(path);
    return found?.[1] === id ? [found[2]!] : [];
  });
  const examples = all(names.sort().map((name) => {
    const path = `${folder}/examples/${name}.json`;
    return map(readJson(path, files[path]!), (value) => ({ name, value }));
  }));
  if (page.ok && schema.ok && examples.ok) {
    return ok({ ...page.value.header, id, schema: schema.value, examples: examples.value, body: page.value.body });
  }
  return { ok: false, problems: [page, schema, examples].flatMap((r) => (r.ok ? [] : r.problems)) };
};

const decision = (where: string, text: string, id: string): Result<DecisionPage> =>
  map(readPage(where, text, DecisionHeader), ({ header, body }) => ({ ...header, id, body }));

const FEATURE = /^features\/([^/]+)\/([^/]+)\.md$/;
const PART = /^parts\/(.+)\/part\.md$/;
const CONTRACT = /^contracts\/([^/]+)\//;
const DECISION = /^decisions\/([^/]+)\.md$/;
const PAGE_FOLDER = /^(features|parts|contracts|decisions)\/.*\.md$/;

const isExpected = (path: string): boolean =>
  FEATURE.test(path) || PART.test(path) || DECISION.test(path) || /^contracts\/[^/]+\/contract\.md$/.test(path);

export const parseDescription = (files: Files): Result<Description> => {
  const paths = Object.keys(files).sort();
  const read = <T>(pattern: RegExp, page: (path: string, text: string, found: RegExpExecArray) => Result<T>): Result<T[]> =>
    all(paths.flatMap((path) => {
      const found = pattern.exec(path);
      return found === null ? [] : [page(path, files[path]!, found)];
    }));

  const systemPage = system(files);
  // A feature page comes before its detail pages.
  const features = map(read(FEATURE, (path, text, m) => feature(path, text, m[1]!, m[2]!)), (found) =>
    found.toSorted((a, b) => (a.id < b.id ? -1 : 1)));
  const parts = read(PART, (path, text, m) => part(path, text, m[1]!.split("/")));
  const contracts = all([...new Set(paths.flatMap((path) => CONTRACT.exec(path)?.[1] ?? []))].map((id) => contract(files, id)));
  const decisions = read(DECISION, (path, text, m) => decision(path, text, m[1]!));
  const misplaced = all(paths.filter((path) => PAGE_FOLDER.test(path) && !isExpected(path)).map((path) =>
    wrong(path, "Maket does not expect a page in this place")));

  if (systemPage.ok && features.ok && parts.ok && contracts.ok && decisions.ok && misplaced.ok) {
    return ok({ system: systemPage.value, features: features.value, parts: parts.value, contracts: contracts.value, decisions: decisions.value });
  }
  return { ok: false, problems: [systemPage, features, parts, contracts, decisions, misplaced].flatMap((r) => (r.ok ? [] : r.problems)) };
};
