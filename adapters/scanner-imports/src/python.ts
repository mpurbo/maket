import { posix } from "node:path";
import { firstOwner, isBelow } from "./files.ts";
import type { Project, Reader } from "./files.ts";

/** Python code without comments. Each text is replaced by an empty one, and a line that goes on after `\` is one line. */
const codeIn = (source: string): string => {
  let code = "";
  for (let at = 0; at < source.length;) {
    const char = source[at]!;
    if (char === "#") {
      const end = source.indexOf("\n", at);
      at = end < 0 ? source.length : end;
    } else if (char === '"' || char === "'") {
      const quotes = source.startsWith(char.repeat(3), at) ? char.repeat(3) : char;
      at += quotes.length;
      // A text in one line that is not closed ends with its line.
      while (at < source.length && !source.startsWith(quotes, at) && !(quotes === char && source[at] === "\n")) at += source[at] === "\\" ? 2 : 1;
      if (source.startsWith(quotes, at)) at += quotes.length;
      code += '""';
    } else {
      code += char;
      at += 1;
    }
  }
  return code.replace(/\\\n/g, " ");
};

/** `dots` counts the dots before the name. `names` holds what comes after `import`, when the line begins with `from`. */
type Import = { dots: number; module: string; names: string[] };

const IMPORT = /(?:^|[\n;:])[ \t]*import[ \t]+([^\n;]+)/g;
const FROM = /(?:^|[\n;:])[ \t]*from[ \t]*([. \t]*)([\p{L}\p{N}_.]*)[ \t]*import\b[ \t]*(\([^)]*\)|[^\n;]*)/gu;

/** The first word of each item, without what comes after `as`. */
const itemsOf = (list: string): string[] => list.replace(/[()]/g, "").split(",").map((item) => item.trim().split(/\s/)[0]!).filter((item) => item !== "");

const importsIn = (source: string): Import[] => {
  const code = codeIn(source.replaceAll("\r\n", "\n"));
  return [
    ...[...code.matchAll(IMPORT)].flatMap((m) => itemsOf(m[1]!)).map((module) => ({ dots: 0, module, names: [] })),
    ...[...code.matchAll(FROM)].map((m) => ({ dots: m[1]!.replace(/[^.]/g, "").length, module: m[2]!, names: itemsOf(m[3]!) })),
  ];
};

/** The folder of a file, and each folder above it up to the project. */
const foldersFrom = (file: string): string[] => {
  const folders = [posix.dirname(file)];
  while (folders.at(-1) !== ".") folders.push(posix.dirname(folders.at(-1)!));
  return folders;
};

const resolver = (p: Project) => {
  const files = p.files.filter((f) => f.endsWith(".py"));
  const known = new Set(files);
  // A folder without code is no package.
  const packages = new Set(files.flatMap(foldersFrom));

  /** The owner of what `path` and `name` mean in this order: a module in the package, the module, the package. Undefined when nothing exists. */
  const ownerAt = (path: string, name: string | null): string | null | undefined => {
    const inside = name === null ? [] : [posix.join(path, `${name}.py`), posix.join(path, name, "__init__.py")];
    const found = [...inside, `${path}.py`, posix.join(path, "__init__.py")].find((file) => known.has(file));
    if (found !== undefined) return p.ownerOf(found);
    return packages.has(path) ? firstOwner(p, files.filter((file) => isBelow(file, path))) : undefined;
  };

  return (file: string, { dots, module, names }: Import): (string | null)[] => {
    const path = module.replaceAll(".", "/");
    const starts = dots > 0 ? [posix.join(posix.dirname(file), "../".repeat(dots - 1))] : foldersFrom(file).flatMap((folder) => [folder, posix.join(folder, "src")]);
    return (names.length === 0 ? [null] : names).map((name) => {
      for (const start of starts) {
        // `join` keeps a slash at the end, and no path of a file has one there.
        const owner = ownerAt(posix.join(start, path).replace(/(?<=.)\/$/, ""), name);
        if (owner !== undefined) return owner;
      }
      return null;
    });
  };
};

/** Reads Python. An import names a file or a folder, from the folder of the file or from one above it. */
export const python: Reader = {
  extensions: [".py"],
  prepare: async (p) => {
    const resolve = resolver(p);
    return (file, source) => importsIn(source).flatMap((one) => resolve(file, one));
  },
};
