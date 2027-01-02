import { posix } from "node:path";
import { parse } from "es-module-lexer";
import { firstOwner, isBelow } from "./files.ts";
import type { Project, Reader } from "./files.ts";

const CODE = [".ts", ".tsx", ".js", ".mjs", ".jsx"];

/** The names a file imports, in order. An import whose name is computed while the program runs is left out. */
export const importsOf = (source: string): string[] =>
  parse(source)[0].flatMap((i) =>
    i.type === "import-meta" || i.specifier === undefined || (i.type === "dynamic" && i.glob) ? [] : [i.specifier]);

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

const readPackage = async (p: Project, file: string): Promise<Package[]> => {
  try {
    const name: unknown = JSON.parse(await p.read(file))?.name;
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

/** Reads TypeScript and JavaScript. An import names a file, or a package of the same repository. */
export const typescript: Reader = {
  extensions: CODE,
  prepare: async (p) => {
    const known = new Set(p.files);
    const packages = (await Promise.all(p.files.filter((f) => posix.basename(f) === "package.json").map((f) => readPackage(p, f)))).flat();

    const ownerOfPackage = ({ dir }: Package): string | null =>
      firstOwner(p, [posix.join(dir, "package.json"), ...p.files.filter((f) => isBelow(f, dir))]);

    const target = (file: string, specifier: string): string | null => {
      if (/^\.\.?(\/|$)/.test(specifier)) {
        const path = posix.join(posix.dirname(file), specifier);
        return p.ownerOf(spellings(path).find((s) => known.has(s)) ?? path);
      }
      const found = packages.find((one) => one.name === packageName(specifier));
      return found === undefined ? null : ownerOfPackage(found);
    };

    return (file, source) => readImports(source)?.map((specifier) => target(file, specifier)) ?? null;
  },
};
