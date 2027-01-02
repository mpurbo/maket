import { isNamed, proofOf } from "@maket/contracts";
import type { Behaviour, BehaviourRow, ContractPage, Description, FeaturePage, PageView, PartPage, Rule, Inline } from "@maket/contracts";
import { behaviourChange, changesOf, diagramOf, exampleTitle } from "./changes.ts";
import { temporaryOf } from "./dashboard.ts";
import type { DashboardInput } from "./dashboard.ts";
import { modules } from "./modules.ts";
import { contractFile, contractRow, featureFile, featureRef, featureRows, partFile, partRef, SYSTEM, withDetails } from "./refs.ts";
import { versionOf } from "./request.ts";
import { isInside, partStatus, proofsOf, statusOf } from "./status.ts";
import { structure } from "./structure.ts";
import { inline, readText } from "./text.ts";

/** What a page is made from. */
type Around = {
  i: DashboardInput;
  /** The version that is shown: that of the proposal, or main for a page that the proposal removes. */
  d: Description;
  /** Main, when the marks inside the page are shown. */
  before: Description | null;
  mark: PageView["mark"];
};
type Common = Pick<PageView, "project" | "mark" | "notice" | "text" | "file">;

/** Which version a page shows, when the proposal and the main branch differ. */
const noticeOf = ({ i, mark }: Around): string | null => {
  const version = versionOf(i.snapshot);
  if (version === null || mark === null) return null;
  if (mark === "New") return `This page is new in ${version.name}.`;
  return mark === "Removed" ? `This page shows the version of the main branch. It is removed in ${version.name}.` : `This page shows ${version.name}. The version of the main branch is different.`;
};

const commonOf = (a: Around, file: string, body: string): Common => ({ project: a.i.shown.system.title, mark: a.mark, notice: noticeOf(a), text: readText(body, file), file: `maket/description/${file}` });
const lines = (rules: Rule[], file: string): Inline[][] => rules.map((r) => inline(r.text, file));

type Built = { b: Behaviour; f: FeaturePage };
const behavioursIn = (pages: FeaturePage[], isHere: (b: Behaviour) => boolean = () => true): Built[] => pages.flatMap((f) => f.behaviours.filter(isHere).map((b) => ({ b, f })));

/** The behaviours of a page, and after them those that the proposal removes from it. On the page of a part, only what is inside `part` counts. */
const behaviourRows = ({ i, d, before }: Around, now: Built[], earlier: Built[], part: string | null = null): BehaviourRow[] => {
  const row = (own: Description, { b, f }: Built): Omit<BehaviourRow, "mark" | "before"> => {
    const proofs = proofsOf(b).filter((p) => part === null || isInside(own, p.part, part));
    const status = (of: typeof proofs) => statusOf(of, i.snapshot, i.required);
    return {
      number: b.id.split("/").at(-1)!, text: inline(b.text, featureFile(f)), feature: featureRef(f), status: status(proofs),
      parts: proofs.flatMap((p) => {
        const ref = partRef(own, p.part);
        return ref === null ? [] : [{ part: ref, status: status([p]) }];
      }),
    };
  };
  const known = before === null ? [] : behavioursIn(before.features);
  return [
    ...now.map((n): BehaviourRow => {
      const plain = row(d, n);
      if (before === null) return { ...plain, mark: null, before: null };
      const old = known.find((k) => k.b.id === n.b.id);
      if (old === undefined) return { ...plain, mark: "New", before: null };
      const change = behaviourChange({ item: n.b, d, file: featureFile(n.f) }, { item: old.b, d: before, file: featureFile(old.f) });
      return { ...plain, mark: change === null ? null : "Changed", before: change?.before ?? null };
    }),
    ...(before === null ? [] : earlier.filter((e) => !now.some((n) => n.b.id === e.b.id)).map((e): BehaviourRow => ({ ...row(before, e), mark: "Removed", before: null }))),
  ];
};

const overview = (a: Around): PageView => {
  const { i, d } = a;
  const { title, purpose, body, rules } = d.system;
  return {
    kind: "Overview", ...commonOf(a, SYSTEM, body), title,
    text: [{ kind: "paragraph", text: inline(purpose, SYSTEM) }, ...readText(body, SYSTEM)],
    rules: lines(rules, SYSTEM),
    features: featureRows(i, d, d.features.filter((f) => f.steps !== undefined || !d.features.some((other) => other.parent === f.id))),
    parts: d.parts.filter((p) => p.parent === null).map((p) => partRef(d, p.id)!),
    contracts: d.contracts.map((c) => contractRow(d, c)),
    decisions: d.decisions.map((x) => ({ title: x.title, text: readText(x.body, `decisions/${x.id}.md`) })),
  };
};

const feature = (a: Around, f: FeaturePage): PageView => {
  const { i, d, before } = a;
  const file = featureFile(f);
  const old = before?.features.find((o) => o.id === f.id);
  const parent = d.features.find((o) => o.id === f.parent);
  const proofs = withDetails(d, f).flatMap((page) => page.behaviours).flatMap(proofsOf).map((p) => proofOf(p.id, p.part));
  const inUse = i.snapshot.standIns.filter((s) => proofs.some((proof) => isNamed(s.behaviours, proof))).map((s) => s.id);
  return {
    kind: "Feature", ...commonOf(a, file, f.body), title: f.title,
    status: featureRows(i, d, [f])[0]!.status,
    parent: parent === undefined ? null : featureRef(parent),
    details: featureRows(i, d, withDetails(d, f).slice(1)),
    diagram: diagramOf(d, file, f.steps ?? null, old?.steps ?? null, i.main),
    rules: lines(f.rules, file),
    behaviours: behaviourRows(a, behavioursIn([f]), old === undefined ? [] : behavioursIn([old])),
    temporary: temporaryOf(d, i.snapshot).filter((t) => inUse.includes(t.id)),
    contracts: d.contracts.filter((c) => f.contracts.includes(c.id)).map((c) => contractRow(d, c)),
  };
};

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const json = (value: unknown): string => JSON.stringify(value, null, 2);

/** A message as a person would write it down: the first line, and the body as JSON. One with other fields is shown as it is. */
const messageOf = (value: unknown, first: string[]): string => {
  const isKnown = isObject(value) && first.every((key) => ["string", "number"].includes(typeof value[key])) && Object.keys(value).every((key) => key === "body" || first.includes(key));
  if (!isKnown) return json(value);
  const { body = null } = value;
  return `${first.map((key) => value[key]).join(" ")}${body === null ? "" : `\n\n${json(body)}`}`;
};

const exampleOf = ({ name, value }: ContractPage["examples"][number]): Extract<PageView, { kind: "Contract" }>["examples"][number] => {
  const isPair = isObject(value) && Object.keys(value).sort().join() === "request,response";
  return {
    title: exampleTitle(name),
    sends: isPair ? messageOf(value["request"], ["method", "path"]) : null,
    answers: isPair ? messageOf(value["response"], ["status"]) : json(value),
  };
};

const contract = (a: Around, c: ContractPage): PageView => {
  const { i, d, before } = a;
  const file = contractFile(c);
  const { provider, users } = contractRow(d, c);
  return {
    kind: "Contract", ...commonOf(a, file, c.body), title: c.title, provider, users,
    structure: structure({ main: i.main, shown: i.shown, required: i.required, snapshot: i.snapshot, only: c.id }),
    diagram: diagramOf(d, file, c.steps ?? null, before?.contracts.find((o) => o.id === c.id)?.steps ?? null, i.main),
    examples: c.examples.map(exampleOf),
    schema: json(c.schema),
    features: featureRows(i, d, d.features.filter((f) => f.contracts.includes(c.id))),
  };
};

const importsOf = ({ i, mark }: Around, p: PartPage): string => {
  const { notChecked } = i.snapshot;
  if (notChecked === null || mark === "New") return "Maket checks its imports when a task is merged.";
  return notChecked.includes(p.id) ? "Its imports are not checked, because it has no code that Maket can read." : "Its imports are checked.";
};

const part = (a: Around, p: PartPage): PageView => {
  const { i, d, before } = a;
  const file = partFile(d, p);
  const isHere = (own: Description) => (b: Behaviour): boolean => b.parts.some((id) => isInside(own, id, p.id));
  const { kind: status, words } = partStatus(d, p.id, i.snapshot, i.required);
  return {
    kind: "Part", ...commonOf(a, file, p.body), title: p.title, status, words,
    parent: partRef(d, p.parent),
    rules: lines(p.rules, file),
    behaviours: behaviourRows(a, behavioursIn(d.features, isHere(d)), before === null ? [] : behavioursIn(before.features, isHere(before)), p.id),
    contracts: d.contracts.filter((c) => [c.producer, ...c.consumers].some((id) => isInside(d, id, p.id))).map((c) => contractRow(d, c)),
    modules: modules(d, p.id),
    stack: p.stack,
    paths: p.paths,
    imports: importsOf(a, p),
  };
};

const pageIn = (a: Around, id: string): PageView | null => {
  if (id === "overview") return overview(a);
  const [, kind, name] = /^(feature|contract|part):([^]*)$/.exec(id) ?? [];
  const byName = <T extends { id: string }>(list: T[], draw: (a: Around, page: T) => PageView): PageView | null => {
    const page = list.find((p) => p.id === name);
    return page === undefined ? null : draw(a, page);
  };
  return kind === "feature" ? byName(a.d.features, feature) : kind === "contract" ? byName(a.d.contracts, contract) : kind === "part" ? byName(a.d.parts, part) : null;
};

/**
 * The content of one page, or null when there is none with this id. An id is `overview`, or a kind and a name, such as `feature:notes.add`.
 * While there is a proposal that is not saved, the page shows the version of the proposal, with marks, and says so. A page that it removes is shown as it is in main.
 */
export const pageView = (i: DashboardInput, id: string): PageView | null => {
  if (i.problems.length > 0) return null;
  const mark = changesOf(i).find((c) => c.id === id)?.page.mark ?? null;
  if (mark === "Removed") return pageIn({ i: { ...i, required: [] }, d: i.main!, before: null, mark }, id);
  // A page that is new as a whole has no marks inside.
  return pageIn({ i, d: i.shown, before: i.snapshot.proposal !== null && mark !== "New" ? i.main : null, mark }, id);
};
