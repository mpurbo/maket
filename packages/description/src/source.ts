import type { Result, Source, SourceEntry } from "@maket/contracts";

// Divides a document of the owner into entries. What this file does not know stays an entry, so nothing in the document is lost.

const MAX_ENTRIES = 200;
const MAX_CHARACTERS = 200_000;

const HEADING = /^(#{1,6})(?:\s+(.*))?$/;
/** The spaces before an item, and the item: its mark, its number and its text. */
const ITEM = /^(?:[-*+•◦▪‣]|(\d{1,9})[.)])(?:\s+(.*))?$/;
const FENCE = /^(`{3,}|~{3,})([^`]*)$/;
const DIVIDER = /^([-*_])(?:\s*\1){2,}$/;
const TABLE_LINE = /^\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?$/;

/** A heading, or an entry with the headings above it. `lines` are joined with spaces. */
type Found = { kind: "heading"; level: number; text: string } | { kind: "entry"; lines: string[] };
type Entry = Extract<Found, { kind: "entry" }>;

const hasWords = (text: string): boolean => /[\p{L}\p{N}]/u.test(text);
const isTableLine = (line: string | undefined): boolean => line !== undefined && line.includes("|") && TABLE_LINE.test(line);

const cellsOf = (row: string): string =>
  row.replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim()).join(" | ");

/** A line without its quotation marks, and how far it is indented. */
const readLine = (line: string): { text: string; indent: number } => {
  const own = line.replaceAll("\t", "    ").replace(/^ {0,3}>[ >]*/, "");
  const text = own.trim();
  return { text, indent: own.length - own.trimStart().length };
};

/** Every heading and every entry, in the order of the document. */
const piecesOf = (document: string): Found[] => {
  const lines = document.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/).map(readLine);
  const found: Found[] = [];
  /** The items in which the next line can stand, the outermost first. */
  let items: { indent: number; isNumbered: boolean; entry: Entry }[] = [];
  /** The entry that the next line continues. It is null after an empty line, a table and a block of code. */
  let open: Entry | null = null;
  const add = (...texts: string[]): Entry => {
    const entry: Entry = { kind: "entry", lines: texts };
    found.push(entry);
    return entry;
  };

  /** Adds the block of code that begins in the line `start`, and gives the line in which it ends. */
  const addCode = (start: number, fence: string): number => {
    const end = lines.findIndex((l, n) => n > start && l.text.length >= fence.length && l.text === fence[0]!.repeat(l.text.length));
    const last = end < 0 ? lines.length : end;
    add(...lines.slice(start + 1, last).map((l) => l.text));
    open = null;
    return last;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const { text, indent } = lines[i]!;
    if (text === "") {
      open = null;
      continue;
    }

    const fence = FENCE.exec(text)?.[1];
    if (fence !== undefined) {
      i = addCode(i, fence);
      continue;
    }

    const heading = HEADING.exec(text);
    // A title with a line of "=" below it is a heading. With a line of "-" it stays an entry, because it can also be a sentence before a divider.
    const isTitle = open === null && /^=+$/.test(lines[i + 1]?.text ?? "");
    if (heading !== null || isTitle) {
      found.push({ kind: "heading", level: heading === null ? 1 : heading[1]!.length, text: heading === null ? text : (heading[2] ?? "").replace(/(^|\s)#+$/, "").trim() });
      [items, open] = [[], null];
      i += isTitle ? 1 : 0;
      continue;
    }

    if (DIVIDER.test(text)) {
      open = null;
      continue;
    }

    if (text.includes("|") && isTableLine(lines[i + 1]?.text)) {
      const rows: string[] = [];
      for (i += 2; i < lines.length && lines[i]!.text.includes("|"); i += 1) rows.push(cellsOf(lines[i]!.text));
      i -= 1;
      // Without a row, the head is all that the table says.
      for (const row of rows.some(hasWords) ? rows : [cellsOf(text)]) add(row);
      open = null;
      continue;
    }

    const item = ITEM.exec(text);
    const isNumbered = item?.[1] !== undefined;
    // A number that happens to stand at the start of a line belongs to the sentence.
    if (item !== null && (!isNumbered || open === null || item[1] === "1" || items.at(-1)?.isNumbered === true)) {
      open = add(item[2] ?? "");
      items = [...items.filter((other) => other.indent < indent), { indent, isNumbered, entry: open }];
      // A block of code can begin on the line of the item.
      const code = FENCE.exec(item[2] ?? "")?.[1];
      if (code !== undefined) {
        open.lines = [];
        i = addCode(i, code);
      }
      continue;
    }

    if (open !== null) {
      open.lines.push(text);
      continue;
    }
    // A paragraph after an empty line belongs to the innermost item that it stands below.
    items = items.filter((other) => other.indent < indent);
    const parent = items.at(-1);
    open = parent === undefined ? add(text) : parent.entry;
    if (parent !== undefined) open.lines.push(text);
  }
  return found;
};

/** The entries of a document in Markdown or plain text, numbered from 1. A heading is an entry only when nothing stands below it. */
export const sourceEntries = (document: string): SourceEntry[] => {
  const pieces = piecesOf(document).flatMap((p) => {
    const text = p.kind === "heading" ? p.text : p.lines.filter((line) => line !== "").join(" ");
    return hasWords(text) ? [{ text, level: p.kind === "heading" ? p.level : null }] : [];
  });
  let above: { level: number; text: string }[] = [];
  const entries: Omit<SourceEntry, "number">[] = [];
  for (const [i, { text, level }] of pieces.entries()) {
    if (level !== null) above = above.filter((h) => h.level < level);
    const next = pieces[i + 1];
    const isEmpty = level !== null && (next === undefined || (next.level !== null && next.level <= level));
    if (level === null || isEmpty) entries.push({ text, under: above.map((h) => h.text) });
    if (level !== null) above.push({ level, text });
  }
  return entries.map((e, i) => ({ number: i + 1, ...e }));
};

/** A name that a file can have in every system. Maket writes its own file coverage.md beside the document. */
const fileName = (name: string): string => {
  const safe = name.replace(/[^A-Za-z0-9._-]/g, "-").slice(-100);
  if (/^coverage\.md$/i.test(safe)) return "document-coverage.md";
  return safe === "" || safe.startsWith(".") ? `document${safe}` : safe;
};

const tooLong = (n: number, what: string, most: number): string =>
  `The document has ${n.toLocaleString("en-GB")} ${what}. Maket accepts at most ${most.toLocaleString("en-GB")}. Divide it, and send one part after the other.`;

/** Reads a document of the owner. The name becomes a file name. A problem is a sentence for the owner. */
export const readSource = (name: string, text: string): Result<Source> => {
  const refused = (what: string): Result<Source> => ({ ok: false, problems: [{ where: name, what }] });
  // The second sign stands for what is not valid UTF-8.
  if (/[\0\uFFFD]/.test(text)) return refused("Maket can read only text, such as Markdown.");
  if (text.length > MAX_CHARACTERS) return refused(tooLong(text.length, "characters", MAX_CHARACTERS));
  const entries = sourceEntries(text);
  if (entries.length === 0) return refused("The document has no text.");
  if (entries.length > MAX_ENTRIES) return refused(tooLong(entries.length, "entries", MAX_ENTRIES));
  return { ok: true, value: { name: fileName(name), text, entries } };
};
