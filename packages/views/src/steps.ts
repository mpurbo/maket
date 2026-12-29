import type { FlowStep, Mark, SequenceStep, Steps } from "@maket/contracts";

export type StepMark = { mark: Mark | null; before: string | null };

/** Only steps with an arrow have a number. It is null for a row that goes back, and for an unknown id. */
export const numberOf = (list: SequenceStep[], id: string): number | null => {
  const at = list.filter((s) => s.back === undefined).findIndex((s) => s.id === id);
  return at < 0 ? null : at + 1;
};

/** The step after a step of a flow, or after the answer "Yes" to a question. Undefined after an end. */
export const nextOf = (list: FlowStep[], i: number): string | undefined => {
  const s = list[i]!;
  return s.end === undefined ? s.yes ?? s.next ?? list[i + 1]?.id : undefined;
};

/** The positions in `order` that a longest list with rising numbers leaves out. With several such lists, the one with the lower numbers stays. */
const movedIn = (order: number[]): Set<number> => {
  const best: { length: number; from: number }[] = [];
  const better = (a: number, b: number): number => {
    if (b < 0 || best[a]!.length > best[b]!.length) return a;
    return best[a]!.length === best[b]!.length && order[a]! < order[b]! ? a : b;
  };
  order.forEach((n, i) => {
    let from = -1;
    for (let k = 0; k < i; k += 1) if (order[k]! < n) from = better(k, from);
    best.push({ length: from < 0 ? 1 : best[from]!.length + 1, from });
  });
  const moved = new Set(order.keys());
  for (let i = best.reduce((end, _, k) => better(k, end), -1); i >= 0; i = best[i]!.from) moved.delete(i);
  return moved;
};

/** Says where the step led, when it leads somewhere else now. */
type Way<S> = (old: S, now: S) => string[];

const wayInSequence = (before: SequenceStep[], nameOf: (id: string) => string): Way<SequenceStep> => (old, now) => {
  if (old.from === now.from && old.to === now.to && old.back === now.back) return [];
  if (old.back !== undefined) return [`It went back to step ${numberOf(before, old.back)}.`];
  const [from, to] = [nameOf(old.from ?? ""), nameOf(old.to ?? "")];
  return [from === to ? `${from} acted alone.` : `The arrow led from ${from} to ${to}.`];
};

const wayInFlow = (before: FlowStep[], after: FlowStep[]): Way<FlowStep> => (old, now) => {
  const textOf = (id: string | undefined): string => before.find((s) => s.id === id)?.text ?? id ?? "nothing";
  const [ledTo, leadsTo] = [nextOf(before, before.indexOf(old)), nextOf(after, after.indexOf(now))];
  // A new step after this one says already that something comes in between.
  const isOther = ledTo !== leadsTo && ((old.yes ?? old.next) !== (now.yes ?? now.next) || old.end !== now.end);
  return [
    ...(old.end !== undefined && old.end !== now.end ? [`It ended as ${old.end}.`] : isOther ? [`${old.no === undefined ? "It" : "“Yes”"} led to: ${textOf(ledTo)}`] : []),
    ...(old.no === now.no ? [] : old.no === undefined ? ["There was no “No”."] : [`“No” led to: ${textOf(old.no)}`]),
  ];
};

const compare = <S extends { id: string; text: string }>(now: S[], before: S[], way: Way<S>, placeOf: (s: S) => string): { marks: Map<string, StepMark>; removed: string[] } => {
  const old = new Map(before.map((s, place) => [s.id, { s, place }]));
  const common = now.filter((s) => old.has(s.id));
  const moved = new Set([...movedIn(common.map((s) => old.get(s.id)!.place))].map((i) => common[i]!.id));
  return {
    marks: new Map(now.map((s): [string, StepMark] => {
      const known = old.get(s.id)?.s;
      if (known === undefined) return [s.id, { mark: "New", before: null }];
      const said = [
        ...(known.text === s.text ? [] : [known.text]),
        ...way(known, s),
        ...(known.text === s.text && moved.has(s.id) ? [placeOf(known)] : []),
      ];
      return [s.id, said.length === 0 ? { mark: null, before: null } : { mark: "Changed", before: said.join(" ") }];
    })),
    removed: before.filter((s) => !now.some((n) => n.id === s.id)).map((s) => s.text),
  };
};

/** What is new, changed, moved or removed. Without earlier steps of the same kind of diagram, nothing has a mark. */
export const compareSteps = (now: Steps, before: Steps | null, titleOf: (part: string) => string): { marks: Map<string, StepMark>; removed: string[] } => {
  if (now.diagram === "sequence" && before?.diagram === "sequence") {
    const { outside, list } = before;
    const placeOf = (s: SequenceStep): string => {
      const number = numberOf(list, s.id);
      if (number !== null) return `This was step ${number}.`;
      const above = list.slice(0, list.indexOf(s)).filter((o) => o.back === undefined).length;
      return `This came after step ${above}.`;
    };
    return compare(now.list, list, wayInSequence(list, (id) => (outside.includes(id) ? id : titleOf(id))), placeOf);
  }
  if (now.diagram === "flow" && before?.diagram === "flow") {
    const { list } = before;
    return compare(now.list, list, wayInFlow(list, now.list), (s) => `This was step ${list.indexOf(s) + 1}.`);
  }
  return { marks: new Map(now.list.map((s) => [s.id, { mark: null, before: null }])), removed: [] };
};
