import type { Description, PageChange } from "@maket/contracts";
import { canonical } from "./compare.ts";

/** A page in one version. `content` is everything that is compared. */
type Page = { kind: PageChange["kind"]; id: string; title: string; content: string };

/** A line break inside a paragraph says nothing. In a block of code, it does. */
const textOf = (body: string): string => (/^\s*(```|~~~)/m.test(body) ? body.trim() : body.trim().split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ")).join("\n\n"));

const pagesOf = (d: Description): Page[] => {
  const page = (kind: Page["kind"]) => <T extends { title: string; body: string }>(id: string, p: T): Page => ({ kind, id: `${kind}:${id}`, title: p.title, content: canonical({ ...p, body: textOf(p.body) }) });
  return [
    page("Overview")("overview", d.system),
    ...d.features.map((f) => page("Feature")(f.id, f)),
    ...d.contracts.map((c) => page("Contract")(c.id, c)),
    ...d.parts.map((p) => page("Part")(p.id, p)),
    ...d.decisions.map((x) => page("Decision")(x.id, x)),
  ];
};

const ORDER: PageChange["kind"][] = ["Overview", "Feature", "Contract", "Part", "Decision"];

/** The pages that are new, changed or removed between two versions, each once. The removed ones of a kind come last. */
export const pageChanges = (before: Description | null, after: Description): PageChange[] => {
  const [old, now] = [before === null ? [] : pagesOf(before), pagesOf(after)];
  const change = ({ kind, title }: Page, mark: PageChange["mark"]): PageChange => ({ kind, title, mark });
  const changes = [
    ...now.flatMap((n) => {
      const known = old.find((o) => o.id === n.id);
      return known === undefined ? [change(n, "New")] : known.content === n.content ? [] : [change(n, "Changed")];
    }),
    ...old.filter((o) => !now.some((n) => n.id === o.id)).map((o) => change(o, "Removed")),
  ];
  return changes.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
};
