import type { Box, ContractPage, Dashboard, Description, Mark, PartPage, Snapshot, StructuralChange } from "@maket/contracts";
import { layout } from "./layout.ts";
import { partFile } from "./refs.ts";
import { isApprovalOpen, versionOf } from "./request.ts";
import { cellsOf, features, partStatus, topOf } from "./status.ts";
import type { Cell } from "./status.ts";
import { readText } from "./text.ts";

export const EXTERNAL = "External system";

/** `main` is null when it has no description, or one that can't be read. */
export type StructureInput = {
  main: Description | null; shown: Description; required: string[]; snapshot: Snapshot;
  /** The id of one contract. Only its provider and its users are then drawn. */
  only?: string;
};

/** What a box shows, before it has a place. */
type Content = Omit<Box, "x" | "y" | "width" | "height" | "rows" | "uses" | "provides">;
/** A contract in the diagram. `box` is its external system, when it has one. */
type Drawn = { page: ContractPage; mark: Mark | null; provider: string; users: string[]; box: Content | null };

const externalId = (c: ContractPage): string => `ext:${c.id}`;

const byId = <T extends { id: string }>(before: T[], now: T[]): T[] => [...now, ...before.filter((b) => !now.some((n) => n.id === b.id))];

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const markOf = (changes: StructuralChange[], id: string): Mark => {
  const kinds = changes.filter((c) => c.id === id).map((c) => c.kind);
  return kinds.includes("contract-added") ? "New" : kinds.includes("contract-removed") ? "Removed" : kinds.includes("contract-changed") ? "Changed" : "No change";
};

/** What the proposal does to the features of a part. */
const featureMarks = (before: Cell[], now: Cell[]): { title: string; words: Mark }[] => byId(before, now).map(({ id, title }) => {
  const [old, next] = [before.find((c) => c.id === id), now.find((c) => c.id === id)];
  return { title, words: old === undefined ? "New" : next === undefined ? "Removed" : same(old.behaviours, next.behaviours) ? "No change" : "Changed" };
});

const changesOfPart = ({ main, shown, snapshot }: StructureInput, id: string): Pick<Content, "kind" | "words" | "features"> => {
  const kinds = (snapshot.proposal?.changes ?? []).filter((c) => c.id === id).map((c) => c.kind);
  const marks = featureMarks(main === null ? [] : cellsOf(main, id), cellsOf(shown, id));
  const pages = (d: Description | null): PartPage[] => (d?.parts ?? []).filter((p) => topOf(d!, p.id) === id);
  const isChanged = !same(pages(main), pages(shown)) || marks.some((f) => f.words !== "No change");
  const kind: Mark = kinds.includes("part-added") ? "New" : kinds.includes("part-removed") ? "Removed" : isChanged ? "Changed" : "No change";
  const toBuild = marks.filter((f) => f.words === "New" || f.words === "Changed").length;
  return { kind, words: (kind === "New" || kind === "Changed") && toBuild > 0 ? `${kind}, ${features(toBuild)}` : kind, features: marks };
};

const statusOfPart = ({ shown, snapshot, required }: StructureInput, id: string): Pick<Content, "kind" | "words" | "features"> => {
  const s = partStatus(shown, id, snapshot, required);
  return { kind: s.kind, words: s.words, features: s.features.map((f) => ({ title: f.title, words: f.status })) };
};

const topLevel = (d: Description | null): PartPage[] => (d?.parts ?? []).filter((p) => p.parent === null);

/** The contracts between top-level parts, and those with an external system. A name that leads nowhere is left out. */
const drawnIn = (d: Description, c: ContractPage, mark: Mark | null): Drawn[] => {
  const box: Content = {
    id: externalId(c), title: c.producer === null ? c.title : EXTERNAL, isExternal: true,
    kind: mark === null || mark === "No change" ? EXTERNAL : mark, words: mark === null || mark === "No change" ? EXTERNAL : `${mark} external system`,
    text: [{ kind: "paragraph", text: [{ text: "This is an external system. Maket does not build or change it.", look: "plain", to: null }] }], features: [],
  };
  const isKnown = (id: string): boolean => topLevel(d).some((p) => p.id === id);
  const users = [...new Set(c.consumers.map((id) => topOf(d, id)))].filter(isKnown);
  if (c.producer === null) return [{ page: c, mark, provider: box.id, users, box }];
  const provider = topOf(d, c.producer);
  if (!isKnown(provider)) return [];
  if (c.consumers.length === 0) return [{ page: c, mark, provider, users: [box.id], box }];
  const others = users.filter((id) => id !== provider);
  return others.length === 0 ? [] : [{ page: c, mark, provider, users: others, box: null }];
};

/** The diagram: the parts, the contracts between them, and what each shows. While an approval waits, it shows what the proposal changes. */
export const structure = (i: StructureInput): Dashboard["structure"] => {
  const { main, shown, snapshot } = i;
  const showsChanges = isApprovalOpen(snapshot);
  const before = showsChanges && main !== null ? main : null;
  const changes = snapshot.proposal?.changes ?? [];

  const contracts = byId(before?.contracts ?? [], shown.contracts)
    .filter((c) => i.only === undefined || c.id === i.only)
    .flatMap((c) => drawnIn(shown.contracts.includes(c) ? shown : before!, c, showsChanges ? markOf(changes, c.id) : null));
  const isDrawn = (id: string): boolean => i.only === undefined || contracts.some((c) => c.provider === id || c.users.includes(id));
  const parts = byId(topLevel(before), topLevel(shown)).filter((p) => isDrawn(p.id)).map((p): Content => ({
    id: p.id, title: p.title, isExternal: false, text: readText(p.body, partFile(shown.parts.includes(p) ? shown : before!, p)),
    ...(showsChanges ? changesOfPart(i, p.id) : statusOfPart(i, p.id)),
  }));
  const boxes = [...parts, ...contracts.flatMap((c) => (c.box === null ? [] : [c.box]))];
  const titleOf = (id: string): string => boxes.find((b) => b.id === id)?.title ?? id;

  const lines = contracts.flatMap((c) => c.users.map((user) => ({ user, contract: c })));
  const placed = layout({
    boxes: boxes.map((b) => ({ id: b.id, rows: b.isExternal ? [] : contracts.filter((c) => c.provider === b.id).map((c) => c.page.id) })),
    arrows: lines.map(({ user, contract: c }) => ({ user, provider: c.provider, row: c.page.producer === null ? null : c.page.id })),
  });

  const version = versionOf(snapshot);
  return {
    title: version?.isOpen === true ? `Structure of ${version.name}` : "Structure",
    shows: showsChanges ? "changes" : "status",
    width: placed.width,
    height: placed.height,
    boxes: placed.boxes.map(({ x, y, width, height, rows }, n): Box => {
      const box = boxes[n]!;
      return {
        ...box, x, y, width, height,
        rows: rows.map((r) => {
          const c = contracts.find((k) => k.page.id === r.id)!;
          return { contract: r.id, title: c.page.title, mark: c.mark, y: r.y };
        }),
        uses: contracts.filter((c) => c.users.includes(box.id)).map((c) => ({ title: c.page.title, from: c.page.producer === null ? EXTERNAL : titleOf(c.provider) })),
        provides: contracts.filter((c) => c.provider === box.id).map((c) => ({ title: c.page.title, to: c.users.map(titleOf) })),
      };
    }),
    lines: placed.lines.map(({ user, provider, path, head }, n) => ({ user, provider, contract: lines[n]!.contract.page.id, mark: lines[n]!.contract.mark, path, head })),
  };
};
