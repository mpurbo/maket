import { parseDocument } from "yaml";
import { z } from "zod";
import { FlowStepSchema, GuidePageSchema, SequenceStepSchema } from "@maket/contracts";
import type { ContractPage, DecisionPage, Description, FeaturePage, Files, GuidePage, PartPage, Problem, Result, SystemPage, Words } from "@maket/contracts";
import { GUIDE } from "./guide.ts";

const texts = z.array(z.string());
const rules = z.array(z.strictObject({ id: z.string(), text: z.string() })).default([]);
const commands = z.strictObject({ test: z.string(), check: z.string().nullable().default(null) });

const steps = z.discriminatedUnion("diagram", [
  z.strictObject({ diagram: z.literal("sequence"), outside: texts.default([]), list: z.array(SequenceStepSchema) }),
  z.strictObject({ diagram: z.literal("flow"), list: z.array(FlowStepSchema) }),
]).exactOptional();

const SystemHeader = z.strictObject({
  title: z.string(),
  purpose: z.string(),
  rules,
  risks: z.array(z.strictObject({ area: z.string(), paths: texts })).default([]),
  end_to_end: z.strictObject({ paths: texts, tests: texts, commands }).nullable().default(null),
});

const twiceIn = (parts: string[]): string | undefined => parts.find((p, i) => parts.indexOf(p) < i);

/** One part, or several, each with its own test. */
const partsOfBehaviour = z.union([z.string(), z.array(z.string())], { error: "It must be the id of a part, a list of these ids, or null" }).nullable()
  .refine((p) => !Array.isArray(p) || p.length > 0, { error: "The list names no part. Write null when all parts are tested together" })
  .refine((p) => !Array.isArray(p) || twiceIn(p) === undefined, { error: ({ input }) => `The list names ${twiceIn(input as string[])} twice` });

const FeatureHeader = z.strictObject({
  title: z.string(),
  contracts: texts.default([]),
  rules,
  // `part` must be written, also for an end-to-end behaviour, so that a forgotten part is noticed.
  behaviours: z.array(z.strictObject({ id: z.union([z.int(), z.string()]), part: partsOfBehaviour, text: z.string() })).default([]),
  steps,
});

const PartHeader = z.strictObject({
  title: z.string(),
  stack: z.string(),
  repo: z.string().exactOptional(),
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
  steps,
});

const DecisionHeader = z.strictObject({ title: z.string(), about: texts.exactOptional() });

const WordsFile = z.strictObject({
  own: z.array(z.strictObject({ word: z.string(), means: z.string() })).default([]),
  preferred: z.array(z.strictObject({ write: z.string(), instead_of: texts })).default([]),
});

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const wrong = (where: string, what: string): { ok: false; problems: Problem[] } => ({ ok: false, problems: [{ where, what }] });

/** All values, or all problems. */
const all = <T>(results: Result<T>[]): Result<T[]> => {
  const problems = results.flatMap((r) => (r.ok ? [] : r.problems));
  return problems.length > 0 ? { ok: false, problems } : ok(results.flatMap((r) => (r.ok ? [r.value] : [])));
};

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e)).split("\n")[0]!.replace(/:$/, "");

const PAGE = /^\uFEFF?---[ \t]*\r?\n((?:[^\n]*\n)*?)---[ \t]*(?:\r?\n|$)/;

/** `before` is the number of lines in the file above the YAML, and `name` is what a person calls it. */
const readYaml = (where: string, text: string, name = "YAML header", before = 1): Result<unknown> => {
  try {
    const doc = parseDocument(text);
    const error = doc.errors[0];
    const line = error?.linePos === undefined ? "" : ` at line ${error.linePos[0].line + before}`;
    return error === undefined ? ok(doc.toJS()) : wrong(where, `The ${name} can't be read${line}: ${messageOf(error).replace(/ at line \d+, column \d+$/, "")}`);
  } catch (e) {
    return wrong(where, `The ${name} can't be read: ${messageOf(e)}`);
  }
};

const readJson = (where: string, text: string): Result<unknown> => {
  try {
    return ok(JSON.parse(text.replace(/^\uFEFF/, "")));
  } catch (e) {
    return wrong(where, `The JSON can't be read: ${messageOf(e)}`);
  }
};

const explain = (issue: z.core.$ZodIssue, isHeader = true): string => {
  const inHeader = isHeader ? " in the header" : "";
  const field = issue.path.join(".");
  if (issue.code === "unrecognized_keys") {
    const keys = issue.keys.map((k) => [...issue.path, k].join(".")).join(", ");
    return `The ${isHeader ? "header" : "file"} has a field that Maket does not know: ${keys}`;
  }
  return issue.input === undefined && ["invalid_type", "invalid_union"].includes(issue.code!)
    ? `The field ${field} is missing${inHeader}`
    : `The field ${field}${inHeader} is not valid: ${issue.message}`;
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
    behaviours: header.behaviours.map(({ id: number, part: p, text: sentence }) => ({ id: `${id}/${number}`, parts: p === null ? [] : [p].flat(), text: sentence })),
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

const words = (files: Files): Result<Words> => {
  const where = "words.yaml";
  const yaml = readYaml(where, files[where] ?? "", "YAML", 0);
  if (!yaml.ok) return yaml;
  const value = yaml.value ?? {};
  if (typeof value !== "object" || Array.isArray(value)) return wrong(where, "The file must hold fields, such as own and preferred");
  const checked = WordsFile.safeParse(value, { reportInput: true });
  return checked.success
    ? ok({ own: checked.data.own, preferred: checked.data.preferred.map((p) => ({ write: p.write, insteadOf: p.instead_of })) })
    : { ok: false, problems: checked.error.issues.map((i) => ({ where, what: explain(i, false) })) };
};

/** Reads the header of the guide. A person can have written another file with this name, so a problem in it stops nothing. */
export const readGuide = (text: string): Result<GuidePage> => map(readPage(GUIDE, text, GuidePageSchema), ({ header }) => header);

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
  const wordsFile = words(files);
  const guide = files[GUIDE] === undefined ? null : readGuide(files[GUIDE]);
  const misplaced = all(paths.filter((path) => PAGE_FOLDER.test(path) && !isExpected(path)).map((path) =>
    wrong(path, "Maket does not expect a page in this place")));

  if (systemPage.ok && features.ok && parts.ok && contracts.ok && decisions.ok && wordsFile.ok && misplaced.ok) {
    return ok({ system: systemPage.value, features: features.value, parts: parts.value, contracts: contracts.value, decisions: decisions.value, words: wordsFile.value, ...(guide?.ok === true ? { guide: guide.value } : {}) });
  }
  return { ok: false, problems: [systemPage, features, parts, contracts, decisions, wordsFile, misplaced].flatMap((r) => (r.ok ? [] : r.problems)) };
};
