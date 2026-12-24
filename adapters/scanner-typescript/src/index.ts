import { readdir, readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import { parse } from "es-module-lexer";
import type { PartPage, Scanner, ScanReport } from "@maket/contracts";

const CODE = [".ts", ".tsx", ".js", ".mjs", ".jsx"];
const SKIPPED = new Set(["node_modules", ".git"]);

const isCode = (file: string): boolean => CODE.includes(posix.extname(file));

/** The names a file imports, in order. An import whose name is computed while the program runs is left out. */
export const importsOf = (source: string): string[] =>
  parse(source)[0].flatMap((i) =>
    i.type === "import-meta" || i.specifier === undefined || (i.type === "dynamic" && i.glob) ? [] : [i.specifier]);

/** All files below `dir`, as sorted paths with forward slashes. Links are not followed. */
const filesBelow = async (dir: string, below = ""): Promise<string[]> => {
  const entries = await readdir(join(dir, below), { withFileTypes: true });
  const found = await Promise.all(entries.filter((e) => !SKIPPED.has(e.name)).map((e) => {
    const path = posix.join(below, e.name);
    return e.isDirectory() ? filesBelow(dir, path) : e.isFile() ? [path] : [];
  }));
  return found.flat().sort();
};

const matches = (file: string, pattern: string): boolean => pattern === file || posix.matchesGlob(file, pattern);

/** The part with the longest pattern that matches `file`. */
const ownerIn = (parts: PartPage[]) => (file: string): string | null =>
  parts
    .flatMap((p) => p.paths.map((pattern) => ({ id: p.id, pattern })))
    .filter(({ pattern }) => matches(file, pattern))
    .reduce<{ id: string; pattern: string } | null>((best, m) => (best === null || m.pattern.length > best.pattern.length ? m : best), null)
    ?.id ?? null;

/** An import may leave out the extension, name a folder, or name the compiled `.js` file of a `.ts` file. */
const spellings = (path: string): string[] => [
  path,
  ...CODE.map((ext) => path + ext),
  ...(/\.jsx?$/.test(path) ? [path.replace(/\.js(x?)$/, ".ts$1"), path.replace(/\.jsx?$/, ".tsx")] : []),
  ...CODE.map((ext) => posix.join(path, `index${ext}`)),
];

const packageName = (specifier: string): string =>
  specifier.split("/").slice(0, specifier.startsWith("@") ? 2 : 1).join("/");

type Package = { name: string; dir: string };

const readPackage = async (dir: string, file: string): Promise<Package[]> => {
  try {
    const name: unknown = JSON.parse(await readFile(join(dir, file), "utf8"))?.name;
    return typeof name === "string" ? [{ name, dir: posix.dirname(file) }] : [];
  } catch {
    return [];
  }
};

const readImports = (source: string): string[] | null => {
  try {
    return importsOf(source);
  } catch {
    return null;
  }
};

export const createTypeScriptScanner = (): Scanner => ({
  scan: async (dir, parts): Promise<ScanReport> => {
    const files = await filesBelow(dir);
    const known = new Set(files);
    const ownerOf = ownerIn(parts);
    const packages = (await Promise.all(files.filter((f) => posix.basename(f) === "package.json").map((f) => readPackage(dir, f)))).flat();

    const ownerOfPackage = (p: Package): string | null =>
      [posix.join(p.dir, "package.json"), ...files.filter((f) => p.dir === "." || f.startsWith(`${p.dir}/`))]
        .map(ownerOf)
        .find((id) => id !== null) ?? null;

    const target = (file: string, specifier: string): string | null => {
      if (/^\.\.?(\/|$)/.test(specifier)) {
        const path = posix.join(posix.dirname(file), specifier);
        return ownerOf(spellings(path).find((s) => known.has(s)) ?? path);
      }
      const found = packages.find((p) => p.name === packageName(specifier));
      return found === undefined ? null : ownerOfPackage(found);
    };

    const read = await Promise.all(
      files
        .filter(isCode)
        .flatMap((file) => {
          const from = ownerOf(file);
          return from === null ? [] : [{ file, from }];
        })
        .map(async ({ file, from }) => ({ file, from, specifiers: readImports(await readFile(join(dir, file), "utf8")) })));

    const checked = (part: PartPage): boolean =>
      files.some((f) => isCode(f) && part.paths.some((pattern) => matches(f, pattern)))
      && read.every((r) => r.from !== part.id || r.specifiers !== null);

    return {
      imports: read.flatMap(({ file, from, specifiers }) =>
        [...new Set((specifiers ?? []).map((s) => target(file, s)))]
          .flatMap((to) => (to === null || to === from ? [] : [{ file, from, to }]))),
      notChecked: parts.filter((p) => !checked(p)).map((p) => p.id),
    };
  },
});
