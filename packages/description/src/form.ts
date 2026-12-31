import * as posix from "node:path/posix";
import type { Behaviour, Description, Files, Problem, Rule, Steps, Words } from "@maket/contracts";
import { GUIDE } from "./guide.ts";
import { readGuide } from "./parse.ts";
import { featurePath, partPath } from "./tree.ts";

/** A page with more words below its header probably needs a detail page. */
export const MAX_WORDS = 400;
/** Shorter sentences repeat without harm, such as "The server answers." */
const MIN_SENTENCE = 8;

export type Form = { problems: Problem[]; warnings: Problem[] };

/** A page as a person reads it. `texts` holds what is written in its header. */
type Page = { path: string; texts: string[]; body: string };

type Header = { title: string; purpose?: string; rules?: Rule[]; behaviours?: Behaviour[]; steps?: Steps };

const pagesOf = (d: Description): Page[] => {
  const page = (path: string, h: Header & { body: string }): Page => ({
    path, body: h.body,
    texts: [h.title, ...(h.purpose === undefined ? [] : [h.purpose]), ...[...(h.rules ?? []), ...(h.behaviours ?? []), ...(h.steps?.list ?? [])].map((x) => x.text)],
  });
  return [
    page("system.md", d.system),
    ...d.features.map((f) => page(featurePath(f), f)),
    ...d.parts.map((p) => page(partPath(d, p), p)),
    ...d.contracts.map((c) => page(`contracts/${c.id}/contract.md`, c)),
    ...d.decisions.map((x) => page(`decisions/${x.id}.md`, x)),
  ];
};

/** The text without its code blocks, and the language of each block. */
const withoutBlocks = (text: string): { text: string; languages: string[] } => {
  const languages: string[] = [];
  const kept: string[] = [];
  let fence: string | null = null;
  for (const line of text.split(/\r?\n/)) {
    const found = /^\s*(?:[-*+>]\s+|\d+[.)]\s+)*(`{3,}|~{3,})\s*([^\s`]*)/.exec(line);
    if (fence !== null) {
      if (found !== null && found[1]!.startsWith(fence) && found[2] === "") fence = null;
      continue;
    }
    if (found === null) {
      kept.push(line);
      continue;
    }
    fence = found[1]!;
    languages.push(found[2]!.toLowerCase());
    // The block separates the texts before and after it.
    kept.push("");
  }
  return { text: kept.join("\n"), languages };
};

const CODE = /(`+)(?!`)[^\n]*?[^`\n]\1(?!`)/g;
const withoutCode = (text: string): string => text.replace(CODE, " ");

/** The paragraphs, list items, headings and table cells of a text. `text` has no code blocks. */
const passages = (text: string): string[] => {
  const found: string[] = [];
  let isOpen = false;
  for (const line of text.split("\n")) {
    const row = /^\s*\|(.*?)\|?\s*$/.exec(line);
    const [, marker, content] = /^\s*((?:>\s*|[-*+]\s+|\d+[.)]\s+|#+\s+)*)(.*)$/.exec(line)!;
    if (row !== null) {
      found.push(...row[1]!.split("|"));
      isOpen = false;
    } else if (content!.trim() === "") isOpen = false;
    else {
      if (isOpen && marker === "") found.push(`${found.pop()!} ${content}`);
      else found.push(content!);
      isOpen = !/#/.test(marker!);
    }
  }
  return found;
};

/** `leadsToPage` says whether the sentence has a link to another page. */
type Sentence = { text: string; leadsToPage: boolean };

/** An address with a scheme, such as https:, leads out of the description. "#" leads to a heading of the same page. */
const isOutside = (link: string): boolean => /^([a-z][a-z\d+.-]*:|\/\/|#)/i.test(link);

/** The sentences of a text, as a person sees them: without the signs for bold text and links. Code stays, so that two commands are not the same. */
const sentencesOf = (text: string): Sentence[] => passages(withoutBlocks(text).text).flatMap((passage) => {
  const code: string[] = [];
  // Signs between backticks end no sentence.
  const masked = passage.replace(CODE, (c) => `\u0000${code.push(c) - 1}\u0000`);
  return masked
    // The sign behind a link to a page stays until the sentences are divided.
    .replace(/!?\[([^\]]*)\]\(\s*<?([^)]*)\)/g, (_, shown: string, link: string) => (isOutside(link) ? shown : `${shown}\u0001`))
    .replace(/\*+|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?]["'”’)\u0001]*) /)
    .map((s) => s.trim())
    .filter((s) => s.replace(/\u0000\d+\u0000/g, "").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length >= MIN_SENTENCE)
    .map((s) => ({ text: s.replaceAll("\u0001", "").replace(/\u0000(\d+)\u0000/g, (_, n: string) => code[Number(n)]!), leadsToPage: s.includes("\u0001") }));
});

const keyOf = (sentence: Sentence): string => sentence.text.toLowerCase().replace(/[.!?:;]+$/, "");

const sentencesOn = (p: Page): Sentence[] => [...p.texts, p.body].flatMap(sentencesOf);

const repeatedSentences = (pages: Page[], foreign: string): Map<string, string[]> => {
  const given = new Set(sentencesOf(foreign).map(keyOf));
  const read = pages.map((p) => ({ path: p.path, sentences: sentencesOn(p) }));
  const on = new Map<string, Set<string>>();
  for (const { path, sentences } of read) for (const s of sentences) on.set(keyOf(s), (on.get(keyOf(s)) ?? new Set()).add(path));
  return new Map(read.map(({ path, sentences }) => {
    const keys = sentences.map(keyOf);
    return [path, sentences.filter((_, i) => keys.indexOf(keys[i]!) === i).flatMap((s) => {
      const key = keyOf(s);
      // Each fact stands on one page, and the others link to it. So such a sentence can be the same on two pages.
      const other = s.leadsToPage ? undefined : [...on.get(key)!].find((o) => o !== path);
      return [
        ...(other === undefined ? [] : [`This sentence is also on ${other}: "${s.text}"`]),
        ...(keys.filter((k) => k === key).length < 2 ? [] : [`This sentence is twice on the page: "${s.text}"`]),
        ...(given.has(key) ? [`This sentence comes from the instructions for the agent: "${s.text}"`] : []),
      ];
    })];
  }));
};

const targetOf = (from: string, link: string): string => {
  const path = link.replace(/[?#].*$/, "");
  try {
    return posix.join(posix.dirname(from), decodeURIComponent(path));
  } catch {
    return path;
  }
};

/** Everything that a person reads on the page, without its code blocks. */
const prose = (p: Page): string => [...p.texts, withoutBlocks(p.body).text].join("\n\n");

const LINK = /\[[^\]]*\]\(\s*<?([^\s)>]+)>?[^)]*\)/g;

const lostLinks = (p: Page, files: Files): string[] =>
  [...withoutCode(prose(p)).matchAll(LINK)].map((m) => m[1]!)
    .filter((link) => !isOutside(link) && !Object.hasOwn(files, targetOf(p.path, link)))
    .map((link) => `The link to ${link} leads nowhere`);

/** Finds words that are not part of a longer word. A space also stands for the end of a line. */
const wordPattern = (words: string): RegExp =>
  new RegExp(`(?<![\\p{L}\\p{N}_-])${words.trim().split(/\s+/).map((w) => w.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&")).join("\\s+")}(?![\\p{L}\\p{N}_-])`, "giu");

const replacedWords = (p: Page, { preferred }: Words): string[] => {
  const text = withoutCode(prose(p));
  return preferred.filter((w) => w.write.trim() !== "").flatMap(({ write, insteadOf }) => {
    // The preferred words may contain the other ones: "Build Dashboard" and "dashboard".
    const rest = text.replace(wordPattern(write), " ");
    return insteadOf.filter((word) => word.trim() !== "" && wordPattern(word).test(rest)).map((word) => `Write "${write}" and not "${word}"`);
  });
};

const DRAWN_ELSEWHERE = ["mermaid", "plantuml", "dot", "d2"];
const KNOWN = [
  /^system\.md$/, /^words\.yaml$/, /^features\/[^/]+\/[^/]+\.md$/, /^parts\/.+\/part\.md$/, /^decisions\/[^/]+\.md$/,
  /^guide\/guide\.md$/, /^contracts\/[^/]+\/(contract\.md|schema\.json|examples\/[^/]+\.json)$/,
];

/** Why the Build Dashboard does not show the guide. */
const unreadGuide = (files: Files): string[] => {
  const read = files[GUIDE] === undefined ? null : readGuide(files[GUIDE]);
  return read === null || read.ok ? [] : [`The Build Dashboard does not show this guide, and Maket replaces it after the next build. ${read.problems.map((p) => p.what).join(". ")}`];
};

/** Problems in how pages are written. `foreign` is a text whose sentences may not stand on a page. */
export const checkForm = (files: Files, d: Description, foreign = ""): Form => {
  const pages = new Map(pagesOf(d).map((p) => [p.path, p]));
  const repeated = repeatedSentences([...pages.values()], foreign);
  const withDetails = new Set(d.features.filter((f) => f.behaviours.length > 0 && d.features.some((o) => o.parent === f.id)).map(featurePath));

  const problems = Object.keys(files).sort().flatMap((path) => {
    const page = pages.get(path);
    const placeholders = page === undefined && path !== "words.yaml" ? [] : withoutCode(withoutBlocks(files[path]!).text).match(/\{\{[^{}\n]*\}\}/g) ?? [];
    return [
      ...(page === undefined ? [] : [
        ...lostLinks(page, files),
        ...repeated.get(path)!,
        ...replacedWords(page, d.words),
        ...(withDetails.has(path) ? ["A page with detail pages has no behaviours of its own. Move them to a detail page"] : []),
        ...withoutBlocks(page.body).languages.filter((l) => DRAWN_ELSEWHERE.includes(l)).map(() => "The Build Dashboard does not draw this diagram. Write the steps in the header"),
      ]),
      ...(path === GUIDE ? unreadGuide(files) : []),
      ...(KNOWN.some((k) => k.test(path)) ? [] : ["Maket does not know this file, so nobody would see it"]),
      ...[...new Set(placeholders)].map((p) => `The page still has the placeholder ${p}`),
    ].map((what) => ({ where: path, what }));
  });

  const warnings = [...pages.values()].flatMap(({ path, body }) => {
    const count = body.split(/\s+/).filter((w) => w !== "").length;
    return count <= MAX_WORDS ? [] : [{ where: path, what: `The page has ${count} words. With more than ${MAX_WORDS}, it probably needs a detail page` }];
  });
  return { problems, warnings };
};
