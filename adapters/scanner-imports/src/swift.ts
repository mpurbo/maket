import { posix } from "node:path";
import { firstOwner, isBelow } from "./files.ts";
import type { Reader } from "./files.ts";

/** The `#` before a text, which can be none. */
const BEFORE_TEXT = /#*(?=")/y;

/** Swift code without comments. A text is replaced by an empty one, or kept when `keepsTexts` is true. */
const codeIn = (source: string, keepsTexts = false): string => {
  let at = 0;
  let code = "";

  const skipComment = (): void => {
    let depth = 0;
    do {
      const two = source.slice(at, at + 2);
      depth += two === "/*" ? 1 : two === "*/" ? -1 : 0;
      at += two === "/*" || two === "*/" ? 2 : 1;
    } while (depth > 0 && at < source.length);
  };

  /** `at` stands on the first quotation mark, after the `#` of the text. */
  const skipText = (hashes: string): void => {
    const quotes = source.startsWith('"""', at) ? '"""' : '"';
    at += quotes.length;
    while (at < source.length && !source.startsWith(quotes + hashes, at)) {
      // A text in one line that is not closed ends with its line.
      if (quotes === '"' && source[at] === "\n") return;
      const isEscape = source.startsWith(`\\${hashes}`, at);
      at += isEscape ? 1 + hashes.length : 1;
      if (!isEscape) continue;
      const isCode = source[at] === "(";
      at += 1;
      if (isCode) read(true);
    }
    at += quotes.length + hashes.length;
  };

  /** Reads to the end, or, inside a text, to the bracket that closes this piece of code. */
  const read = (isInText: boolean): void => {
    let open = 0;
    while (at < source.length) {
      BEFORE_TEXT.lastIndex = at;
      const text = BEFORE_TEXT.exec(source);
      if (text !== null) {
        const from = at;
        at += text[0].length;
        skipText(text[0]);
        if (!isInText) code += keepsTexts ? source.slice(from, at) : '""';
      } else if (source.startsWith("//", at)) {
        const end = source.indexOf("\n", at);
        at = end < 0 ? source.length : end;
      } else if (source.startsWith("/*", at)) {
        skipComment();
        if (!isInText) code += " ";
      } else {
        const char = source[at]!;
        at += 1;
        if (!isInText) code += char;
        else if (char === "(") open += 1;
        else if (char === ")" && open-- === 0) return;
      }
    }
  };

  read(false);
  return code;
};

const IMPORT = /(?:^|[\n;])\s*(?:(?:@\w+(?:\s*\([^)]*\))?|public|package|internal|private|fileprivate|open)\s+)*import\s+(?:(?:typealias|struct|class|enum|protocol|let|var|func|actor)\s+)?`?([\p{L}\p{N}_]+)/gu;

const modulesIn = (source: string): string[] => [...codeIn(source).matchAll(IMPORT)].map((m) => m[1]!);

type Module = { name: string; folder: string };

/** The targets of a manifest that name their own folder. A dependency such as `.target(name: "Store")` names none. */
const targetsWithPath = (manifest: string): { name: string; path: string }[] => {
  const code = codeIn(manifest, true);
  return [...code.matchAll(/\.(?:target|executableTarget|testTarget|systemLibrary|macro|plugin)\s*\(/g)].flatMap((start) => {
    const said: Record<string, string> = {};
    let depth = 1;
    for (const [token, field, value] of code.slice(start.index + start[0].length).matchAll(/\b(name|path)\s*:\s*"([^"]*)"|"(?:\\.|[^"\\])*"|[()[\]]/g)) {
      if (field !== undefined) { if (depth === 1) said[field] = value!; }
      else if (token === "(" || token === "[") depth += 1;
      else if (token === ")" || token === "]") depth -= 1;
      if (depth === 0) break;
    }
    return said["name"] === undefined || said["path"] === undefined ? [] : [{ name: said["name"], path: said["path"] }];
  });
};

/** The modules of a package: each folder in `Sources` and `Tests`, and each target with its own path. */
const modulesOf = (dir: string, manifest: string, files: string[]): Module[] => {
  const named = targetsWithPath(manifest).map(({ name, path }) => ({ name, folder: posix.join(dir, path).replace(/(?<=.)\/$/, "") }));
  const usual = new Set(["Sources", "Tests"].flatMap((top) => {
    const folder = posix.join(dir, top);
    return files.filter((f) => isBelow(f, folder)).map((f) => f.slice(folder.length + 1).split("/")).flatMap(([name, ...rest]) => (rest.length === 0 ? [] : [posix.join(folder, name!)]));
  }));
  return [...named, ...[...usual].map((folder) => ({ name: posix.basename(folder), folder })).filter(({ name }) => !named.some((n) => n.name === name))];
};

const isManifest = (file: string): boolean => posix.basename(file) === "Package.swift";

/** Reads Swift. An import names a module, and the `Package.swift` beside it says in which folder a module is. */
export const swift: Reader = {
  extensions: [".swift"],
  prepare: async (p) => {
    const manifests = p.files.filter(isManifest);
    const modules = (await Promise.all(manifests.map(async (file) => modulesOf(posix.dirname(file), await p.read(file), p.files)))).flat()
      // A file belongs to the innermost module.
      .sort((a, b) => b.folder.length - a.folder.length);
    const filesOf = new Map<Module, string[]>(modules.map((m) => [m, []]));
    const moduleOf = new Map<string, Module>();
    for (const file of p.files.filter((f) => !isManifest(f))) {
      const module = modules.find((m) => isBelow(file, m.folder));
      if (module === undefined) continue;
      filesOf.get(module)!.push(file);
      moduleOf.set(file, module);
    }

    /** Swift needs no import between two files of one module, so nobody can see what two parts in it use of each other. */
    const isShared = (m: Module): boolean => new Set(filesOf.get(m)!.filter((f) => f.endsWith(".swift")).map(p.ownerOf).filter((owner) => owner !== null)).size > 1;
    const shared = new Set(modules.filter(isShared));
    const owners = new Map<string, string | null>();
    for (const m of modules) if ((owners.get(m.name) ?? null) === null) owners.set(m.name, firstOwner(p, filesOf.get(m)!));

    return (file, source) => {
      const module = moduleOf.get(file);
      return module !== undefined && shared.has(module) ? null : modulesIn(source).map((name) => owners.get(name) ?? null);
    };
  },
};
