import * as posix from "node:path/posix";
import type { Inline, TextBlock } from "@maket/contracts";

// Reads the Markdown that people write on a page. What it does not know stays as text, so nothing is hidden and nothing becomes HTML.

const ADDRESSES: [RegExp, (found: string[]) => string][] = [
  [/^system\.md$/, () => "#/overview"],
  [/^decisions\/[^/]+\.md$/, () => "#/overview"],
  [/^features\/([^/]+)\/feature\.md$/, ([id]) => `#/feature/${id}`],
  [/^features\/([^/]+)\/([^/]+)\.md$/, ([folder, page]) => `#/feature/${folder}.${page}`],
  [/^contracts\/([^/]+)\/contract\.md$/, ([id]) => `#/contract/${id}`],
  [/^parts\/(?:[^/]+\/)*([^/]+)\/part\.md$/, ([id]) => `#/part/${id}`],
];

/** The address of a page in the Build Dashboard, or null for a file without one. */
export const addressOf = (path: string): string | null => {
  for (const [pattern, address] of ADDRESSES) {
    const found = pattern.exec(path);
    if (found !== null) return address(found.slice(1).map(encodeURIComponent));
  }
  return null;
};

/** Where a link leads. Only pages and addresses with https count, so no link can run a script. */
const targetOf = (link: string, page: string): string | null => {
  if (/^https:\/\//i.test(link)) return link;
  const path = link.replace(/[?#].*$/, "");
  if (path === "" || /^([a-z][a-z\d+.-]*:|\/)/i.test(path)) return null;
  try {
    return addressOf(posix.join(posix.dirname(page), decodeURIComponent(path)));
  } catch {
    return null;
  }
};

const ESCAPED = /^\\([!-/:-@[-`{-~])/;
/** Text between equally many backticks. */
const CODE = /^(`+)(?!`)([^]*?[^`])\1(?!`)/;
/** A link or a picture: its text, and its target. */
const LINK = /^!?\[((?:[^[\]\\`]|\\[^]|`[^`]*`|\[[^[\]]*\])*)\]\(\s*(?:<([^<>]*)>|((?:[^\s()]|\([^\s()]*\))+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/;

const isWord = (sign: string | undefined): boolean => sign !== undefined && /[\p{L}\p{N}]/u.test(sign);
const isSpace = (sign: string | undefined): boolean => sign === undefined || /\s/.test(sign);

/** Where the text ends that begins behind `mark` at `start`, or -1. Marks inside code do not count. */
const endOf = (text: string, start: number, mark: string): number => {
  for (let i = start; i < text.length;) {
    const rest = text.slice(i);
    const skipped = ESCAPED.exec(rest) ?? CODE.exec(rest);
    if (skipped !== null) {
      i += skipped[0].length;
      continue;
    }
    const run = /^(\*+|_+)/.exec(rest)?.[0].length ?? 1;
    if (rest.startsWith(mark) && (mark.length === 2 || run !== 2) && i > start && !isSpace(text[i - 1]) && (mark === "**" || !isWord(text[i + mark.length]))) return i;
    i += run;
  }
  return -1;
};

type Style = Pick<Inline, "look" | "to">;

const read = (text: string, style: Style, page: string): Inline[] => {
  const found: Inline[] = [];
  const add = (pieces: Inline[]): void => {
    for (const p of pieces) {
      const last = found.at(-1);
      if (last !== undefined && last.look === p.look && last.to === p.to) last.text += p.text;
      else if (p.text !== "") found.push({ ...p });
    }
  };
  /** The marks that nothing closes from here on. Without this, a long line with many of them takes seconds. */
  const unclosed = new Set<string>();
  for (let i = 0; i < text.length;) {
    const rest = text.slice(i);
    const escaped = ESCAPED.exec(rest);
    const code = CODE.exec(rest);
    const link = LINK.exec(rest);
    const mark = /^(\*\*|__|\*|_)(?!\s)/.exec(rest)?.[1];
    const end = mark === undefined || unclosed.has(mark) || (mark !== "**" && isWord(text[i - 1])) ? -1 : endOf(text, i + mark.length, mark);
    if (mark !== undefined && end < 0 && (mark === "**" || !isWord(text[i - 1]))) unclosed.add(mark);
    if (escaped !== null) {
      add([{ ...style, text: escaped[1]! }]);
      i += escaped[0].length;
    } else if (code !== null) {
      // One space on each side only separates the text from its backticks.
      add([{ ...style, look: "code", text: code[2]!.replace(/^ ([^]*\S[^]*) $/, "$1") }]);
      i += code[0].length;
    } else if (link !== null) {
      const address = link[2] ?? link[3]!;
      const to = targetOf(address, page);
      add(read(link[1]!, { ...style, to }, page));
      // Nobody can open it, so the page says where it leads. Otherwise a proposal could change the address unseen.
      if (to === null && address !== link[1]) add([{ ...style, text: ` (${address})` }]);
      i += link[0].length;
    } else if (mark !== undefined && end >= 0) {
      add(read(text.slice(i + mark.length, end), mark.length === 2 ? { ...style, look: "strong" } : style, page));
      i = end + mark.length;
    } else {
      // Nothing begins at the next letters either, and a mark that is not closed stays whole.
      const length = /^([^\\`![*_]+|`+|\*+|_+)/.exec(rest)?.[0].length ?? 1;
      add([{ ...style, text: rest.slice(0, length) }]);
      i += length;
    }
  }
  return found;
};

/** One line of Markdown. `page` is the path of the page, for its relative links. */
export const inline = (markdown: string, page: string): Inline[] => read(markdown, { look: "plain", to: null }, page);

const FENCE = /^(\s*)(?:(?:[-*+]|\d+[.)])\s+)*(`{3,}|~{3,})([^`]*)$/;
const ITEM = /^(\s*)(?:([-*+])|(\d+)[.)])\s+(.*)$/;
const HEADING = /^ {0,3}#{1,6}\s+(.*)$/;
const DIVIDER = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

const cellsOf = (row: string, page: string): Inline[][] =>
  row.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => inline(cell.replaceAll("\\|", "|").trim(), page));

type Open = { kind: "paragraph"; text: string } | { kind: "list"; isNumbered: boolean; indent: number; items: string[] };

export const readText = (markdown: string, page: string): TextBlock[] => {
  const lines = markdown.split(/\r?\n/);
  const blocks: TextBlock[] = [];
  /** The paragraph or the list that the next line can belong to. */
  let open = null as Open | null;
  let isAfterEmpty = false;
  const close = (): void => {
    if (open?.kind === "paragraph") blocks.push({ kind: "paragraph", text: inline(open.text, page) });
    if (open?.kind === "list") blocks.push({ kind: "list", isNumbered: open.isNumbered, items: open.items.map((item) => inline(item, page)) });
    open = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const wasEmpty = isAfterEmpty;
    isAfterEmpty = line.trim() === "";
    if (isAfterEmpty) {
      if (open?.kind === "paragraph") close();
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence !== null) {
      close();
      const [, indent, mark] = fence;
      const isEnd = (l: string): boolean => l.trim().startsWith(mark!) && new RegExp(`^${mark![0]}+$`).test(l.trim());
      const end = lines.findIndex((l, n) => n > i && isEnd(l));
      const inside = lines.slice(i + 1, end < 0 ? undefined : end);
      // The indent of a list is not part of the code.
      const isInItem = ITEM.test(line);
      const cut = isInItem ? Math.min(...inside.filter((l) => l.trim() !== "").map((l) => /^\s*/.exec(l)![0].length)) : indent!.length;
      blocks.push({ kind: "code", text: inside.map((l) => (l.slice(0, cut).trim() === "" ? l.slice(cut) : l)).join("\n") });
      i = end < 0 ? lines.length : end;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading !== null) {
      close();
      blocks.push({ kind: "heading", text: inline(heading[1]!.trim(), page) });
      continue;
    }

    if (line.includes("|") && lines[i + 1]?.includes("|") === true && DIVIDER.test(lines[i + 1]!)) {
      close();
      const after = lines.findIndex((l, n) => n > i + 1 && !l.includes("|"));
      const rows = lines.slice(i + 2, after < 0 ? undefined : after);
      blocks.push({ kind: "table", head: cellsOf(line, page), rows: rows.map((row) => cellsOf(row, page)) });
      i += 1 + rows.length;
      continue;
    }

    const item = ITEM.exec(line);
    const list = open?.kind === "list" ? open : null;
    const isInside = list !== null && item !== null && item[1]!.length > list.indent;
    // A number that happens to stand at the start of a line belongs to the sentence.
    if (item !== null && (item[3] === undefined || item[3] === "1" || open === null || isInside || list?.isNumbered === true)) {
      const isNumbered = item[3] !== undefined;
      if (list !== null && (isInside || list.isNumbered === isNumbered)) list.items.push(item[4]!.trim());
      else {
        close();
        open = { kind: "list", isNumbered, indent: item[1]!.length, items: [item[4]!.trim()] };
      }
      continue;
    }

    const text = line.trim();
    if (list !== null && (!wasEmpty || /^\s/.test(line))) list.items.push(`${list.items.pop()} ${text}`);
    else if (open?.kind === "paragraph") open.text += ` ${text}`;
    else {
      close();
      open = { kind: "paragraph", text };
    }
  }
  close();
  return blocks;
};
