import type { FlowStep, SequenceStep, Steps } from "@maket/contracts";

/** A box of a flow has two lines. */
const MAX_TEXT = 90;

const checkSequence = (outside: string[], list: SequenceStep[], parts: string[]): string[] => {
  const names = new Set([...parts, ...outside]);
  return list.flatMap((s, i) => {
    const hasArrow = s.from !== undefined && s.to !== undefined;
    const isBack = s.back !== undefined && s.from === undefined && s.to === undefined;
    if (hasArrow === (s.back !== undefined) || (!hasArrow && !isBack)) return [`The step ${s.id} needs from and to, or only back.`];
    if (isBack) {
      const isEarlier = list.slice(0, i).some((e) => e.id === s.back && e.back === undefined);
      return isEarlier ? [] : [`The step ${s.id} goes back to ${s.back}, which is not an earlier step with an arrow.`];
    }
    return [...new Set([s.from!, s.to!])].filter((n) => !names.has(n)).map((n) => `The step ${s.id} names ${n}, which is neither a part nor a name under outside.`);
  });
};

/** The ids of the steps that can come after the step at `i`. */
const targetsOf = (list: FlowStep[], i: number): string[] => {
  const s = list[i]!;
  if (s.end !== undefined) return [];
  const following = list[i + 1]?.id;
  return [s.yes ?? s.next ?? following, s.no].filter((id) => id !== undefined);
};

const checkFlow = (list: FlowStep[]): string[] => {
  const ids = new Set(list.map((s) => s.id));
  const own = list.flatMap((s, i): string[] => [
    ...(s.text.length > MAX_TEXT ? [`The text of the step ${s.id} has ${s.text.length} characters. A box has space for ${MAX_TEXT}.`] : []),
    ...(s.end !== undefined && [s.next, s.yes, s.no].some((t) => t !== undefined) ? [`The step ${s.id} is an end, so nothing follows it.`]
      : s.no !== undefined && s.next !== undefined ? [`The step ${s.id} is a question, so it has yes and no, and not next.`]
      : s.yes !== undefined && s.no === undefined ? [`The step ${s.id} has yes but not no.`]
      : s.end === undefined && (s.yes ?? s.next) === undefined && i === list.length - 1 ? [`Nothing follows the step ${s.id}. Give it an end, or say what is next.`]
      : []),
    ...[...new Set(targetsOf(list, i))].filter((t) => !ids.has(t)).map((t) => `The step ${s.id} leads to ${t}, which does not exist.`),
  ]);

  const targets = new Map(list.map((s, i) => [s.id, targetsOf(list, i)]));
  const reached = new Set([list[0]!.id]);
  // A set also gives what is added while it is read.
  for (const id of reached) for (const t of targets.get(id) ?? []) reached.add(t);
  const all = new Set([...targets.values()].flat());
  const unreached = [...ids].filter((id) => !reached.has(id))
    .map((id) => (all.has(id) ? `No way from the first step leads to ${id}.` : `No step leads to ${id}.`));
  return [...own, ...unreached];
};

/** Why these steps can't be drawn, one sentence for each reason. An empty list means that they can. */
export const checkSteps = (steps: Steps, parts: string[]): string[] => {
  const ids = steps.list.map((s) => s.id);
  if (ids.length === 0) return ["There are no steps."];
  const twice = [...new Set(ids.filter((id, i) => ids.indexOf(id) < i))];
  // With two steps of one id, nobody can say to which of them another step leads.
  if (twice.length > 0) return twice.map((id) => `Two steps have the id ${id}.`);
  return steps.diagram === "sequence" ? checkSequence(steps.outside, steps.list, parts) : checkFlow(steps.list);
};
