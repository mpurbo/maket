import { ReadResultSchema } from "@maket/contracts";
import type { ConversationView, Covered, Event, EventData, Inline, NewItem, OwnerDecision, OwnerQuestion, PageChange, ShapeResult, Snapshot, Source, TextBlock } from "@maket/contracts";
import { listed } from "./coverage.ts";
import { endText, firstLine, isWaiting } from "./request.ts";
import { readText } from "./text.ts";
import { byRequest } from "./time.ts";

type Entry = ConversationView["entries"][number];
/** An entry, and the event with which it belongs in the order. */
type Placed = { seq: number; entry: Entry };
type Checked = Extract<EventData, { kind: "proposal-checked" }>;

const words = (text: string, to: string | null = null): Inline => ({ text, look: "plain", to });

/** A note is a sentence, or its pieces when one of them is a link. */
const entryOf = (e: Event, who: Entry["who"], title: string, { notes = [], ...o }: Partial<Omit<Entry, "notes">> & { notes?: (string | Inline[])[] } = {}): Placed =>
  ({ seq: e.seq, entry: { at: e.at, who, title, text: [], items: [], notes: notes.map((n) => (typeof n === "string" ? [words(n)] : n)), more: null, ...o } });

const paragraph = (text: string): TextBlock => ({ kind: "paragraph", text: [words(text)] });

/** What a person typed, exactly as it is. It is not read as Markdown, so nothing in it becomes a link. */
const typed = (text: string): TextBlock[] => text.split(/\r?\n/).filter((line) => line.trim() !== "").map(paragraph);

const entries = (n: number): string => `${n === 0 ? "no" : n} ${n < 2 ? "entry" : "entries"}`;

const sourceNote = (source: Source): Inline[] => [words("With the source document "), words(source.name, "#/coverage"), words(`, which has ${entries(source.entries.length)}.`)];

const requestEntry = (e: Event, text: string, source: Source | null): Placed => {
  const title = firstLine(text);
  return entryOf(e, "You", "Request", { text: [paragraph(title)], notes: source === null ? [] : [sourceNote(source)], more: text.trim() === title ? null : { label: "Show the full request", text } });
};

// Proposals

const MARKS: PageChange["mark"][] = ["New", "Changed", "Removed"];

/** One line for each kind and mark, such as "2 new parts: Notes service, Command line tool". */
const changeLines = (pages: PageChange[]): string[] => [...new Set(pages.map((p) => p.kind))].flatMap((kind) => MARKS.flatMap((mark) => {
  const found = pages.filter((p) => p.kind === kind && p.mark === mark);
  return found.length === 0 ? [] : [`${found.length} ${mark.toLowerCase()} ${kind.toLowerCase()}${found.length === 1 ? "" : "s"}: ${found.map((p) => p.title).join(", ")}`];
}));

/** What a proposal does with the entries of a source document, in one line. */
const coverageLines = (coverage: Covered[]): string[] => {
  const count = (status: Covered["status"]): number => coverage.filter((c) => c.status === status).length;
  const [later, dropped, background] = [count("later"), count("dropped"), count("not-a-requirement")];
  return coverage.length === 0 ? [] : [`Your source document: ${[
    `${entries(count("included"))} in the proposal`, ...(later === 0 ? [] : [`${later} later`]), ...(dropped === 0 ? [] : [`${dropped} dropped`]),
    ...(background === 0 ? [] : [`${background} ${background === 1 ? "not a requirement" : "not requirements"}`]),
  ].join(", ")}`];
};

/** What the agent returned in the check with this id. */
const resultOf = (own: Event[], check: string): ShapeResult | undefined =>
  own.flatMap(({ data }) => (data.kind === "effect-requested" && data.request.kind === "check-proposal" && data.request.id === check ? [data.request.result] : [])).at(-1);

/** The title in the header of a page that an agent wrote, or its path. The description that it belongs to may be gone, so only the log can say it. */
const titleIn = (result: ShapeResult, path: string): string => {
  const written = /^---\r?\n(?:[^]*?\n)?title:[ \t]*(.+?)[ \t]*\r?\n[^]*?---/.exec(result.files.find((f) => f.path === path)?.text ?? "")?.[1];
  if (written === undefined) return path;
  const [, single, double] = /^(?:'(.*)'|"(.*)")$/.exec(written) ?? [];
  return single?.replaceAll("''", "'") ?? double?.replaceAll('\\"', '"') ?? written;
};

/** The pages in which the reader found something that is not clear. */
const unclearPages = (result: unknown): string[] => {
  const read = ReadResultSchema.safeParse(result);
  return !read.success ? [] : [...new Set([...read.data.answers.filter((a) => a.answer === null), ...read.data.unclear].map((u) => u.page))];
};

/** What happened between the first valid version of a proposal and the one that the owner sees. */
const rewriteNotes = (own: Event[], valid: Event[]): string[] => {
  const first = valid[0]!;
  const isRewritten = own.some((e) => e.seq > first.seq && e.data.kind === "effect-requested" && e.data.request.kind === "run-session" && e.data.request.role === "shape");
  if (!isRewritten) return [];
  if (valid.length > 1) return ["An agent read the pages, and Maket asked for a clearer text."];
  const written = resultOf(own, (first.data as Checked).effect);
  const pages = own.flatMap(({ data }) => (data.kind === "session-ended" && data.effect.startsWith("read:") ? unclearPages(data.result) : []));
  const titles = written === undefined ? pages : pages.map((path) => titleIn(written, path));
  const about = titles.length === 0 ? "" : ` of ${listed([...new Set(titles)].map((t) => `“${t}”`))}`;
  return [`Maket asked for a clearer text${about}, but the new text had problems, so you see the text from before.`];
};

const keptText = (items: NewItem[]): string => {
  const kept = items.flatMap((i) => (i.kept === undefined ? [] : [`“${i.kept}”`]));
  return kept.length === 0 ? "" : ` Your answer${kept.length === 1 ? "" : "s"} ${listed(kept)} ${kept.length === 1 ? "is" : "are"} kept.`;
};

/** The proposal of one round, as the owner saw it, or nothing while it is not shown. `own` holds the events of the round. */
const proposalEntry = (own: Event[], round: number, hasSource: boolean): Placed[] => {
  const shown = own.find(({ data }) => (data.kind === "phase-changed" && data.phase === "waiting-for-owner") || (data.kind === "effect-requested" && data.request.kind === "commit-proposal"));
  const valid = own.filter((e) => e.data.kind === "proposal-checked" && e.data.problems.length === 0);
  const last = valid.at(-1)?.data as Checked | undefined;
  if (shown === undefined || last === undefined) return [];
  const questions = last.items.filter((i) => i.kind === "question" && i.kept === undefined);
  return [entryOf(shown, "Agent", `Proposal ${round}`, {
    text: round === 1 ? [] : [paragraph(`It replaces proposal ${round - 1}.${keptText(last.items)}`)],
    items: [...changeLines(last.pages ?? []), ...(hasSource ? coverageLines(resultOf(own, last.effect)?.coverage ?? []) : []), ...questions.map((q) => `The agent asks: ${q.text}`)],
    notes: rewriteNotes(own, valid),
  })];
};

// What the owner decided and asked

/** Milestone 1 stored each answer alone, and the last one completed the decision. */
const isPartOfDecision = ({ data }: Event): boolean =>
  data.kind === "decision-sent" || (data.kind === "item-answered" && /^(question|approval):/.test(data.item));

const decisionEntry = (own: Event[], d: OwnerDecision): Placed[] => {
  const sent = own.findLast(isPartOfDecision);
  if (sent === undefined) return [];
  const answers = d.answers.map((a) => `${a.text} ${a.choice}`);
  if (d.verdict === "approved") return [entryOf(sent, "You", "Approved", { items: [...answers, `You approved proposal ${d.proposal}.`] })];
  return [entryOf(sent, "You", d.verdict === null ? "Answers" : "Changes requested", { items: answers, text: d.text === null ? [] : typed(d.text) })];
};

/** What stands instead of an answer. Only while its proposal waits can the owner decide, or ask again. */
const missingAnswer = (s: Snapshot, { state, proposal }: OwnerQuestion): string => {
  const isOpen = isWaiting(s) && s.proposal?.number === proposal;
  if (state === "open") return `An agent writes the answer.${isOpen ? " You can already decide, or wait for it." : ""}`;
  return `No agent could answer this.${isOpen ? " You can ask again." : ""}`;
};

const questionEntries = (all: Event[], s: Snapshot): Placed[] => {
  const sent = all.filter((e) => e.data.kind === "question-asked");
  return s.ownerQuestions.flatMap((q, i): Placed[] => {
    const event = sent[i];
    if (event === undefined) return [];
    const id = `answer:${s.change!.id}:${q.number}:`;
    const about = all.findLast(({ data }) => (data.kind === "effect-requested" ? data.request.id : "effect" in data ? data.effect : "").startsWith(id)) ?? event;
    return [
      entryOf(event, "You", `Question about proposal ${q.proposal}`, { text: typed(q.text) }),
      // A link in an answer is read as one on the overview.
      entryOf(about, "Agent", "Answer", q.state === "answered" ? { text: readText(q.answer ?? "", "system.md"), notes: [`Proposal ${q.proposal} stayed the same.`] } : { notes: [missingAnswer(s, q)] }),
    ];
  });
};

/** The events of each round. A round begins when an agent begins to write a proposal. */
const roundsOf = (all: Event[]): Event[][] => {
  const starts = all.flatMap(({ data }, i) => (data.kind === "phase-changed" && data.phase === "shaping" ? [i] : []));
  return starts.map((from, i) => all.slice(from, starts[i + 1]));
};

const endEntry = (all: Event[], s: Snapshot): Placed[] => {
  const phase = s.change!.phase;
  const over = all.findLast((e) => e.data.kind === "phase-changed" && e.data.phase === phase);
  if (over === undefined || (phase !== "closed" && phase !== "stopped")) return [];
  return [entryOf(over, "Maket", phase === "closed" ? "Complete" : "Stopped", { text: [paragraph(endText(s, all))], items: s.stopped?.problems ?? [] })];
};

/** Everything that the owner and the agents wrote about the last request, the oldest first. Null before the first request. */
export const conversation = (events: Event[], s: Snapshot, project: string): ConversationView | null => {
  const all = byRequest(events).at(-1);
  if (s.change === null || all === undefined) return null;
  const rounds = roundsOf(all);
  const placed = [
    requestEntry(all[0]!, s.change.text, s.source),
    ...rounds.flatMap((own, i) => proposalEntry(own, i + 1, s.source !== null)),
    ...s.decisions.flatMap((d) => decisionEntry(rounds[d.proposal - 1] ?? [], d)),
    ...questionEntries(all, s),
    ...endEntry(all, s),
  ];
  return {
    kind: "Conversation", project, request: { id: s.change.id, title: firstLine(s.change.text) }, canDecide: isWaiting(s),
    // Entries of the same event keep the order from above.
    entries: placed.sort((a, b) => a.seq - b.seq).map((p) => p.entry),
  };
};
