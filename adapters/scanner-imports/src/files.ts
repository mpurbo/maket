import { readdir } from "node:fs/promises";
import { join, posix } from "node:path";
import type { PartPage } from "@maket/contracts";

/** The files of a project, and the parts that own them. Paths have forward slashes and begin at the folder of the project. */
export type Project = { files: string[]; ownerOf(file: string): string | null; read(file: string): Promise<string> };

/** `prepare` looks at the project once. Its function gives the parts that a file imports, or null when the file can't be read. An import from outside the project can be null or left out. */
export type Reader = { extensions: string[]; prepare(p: Project): Promise<(file: string, source: string) => (string | null)[] | null> };

/** Folders with built code and installed packages. */
const SKIPPED = new Set(["node_modules", ".git", ".build", ".derived", ".swiftpm", "DerivedData", "Pods", ".venv", "venv", "__pycache__"]);

/** All files below `dir`, as sorted paths. Links are not followed. */
export const filesBelow = async (dir: string, below = ""): Promise<string[]> => {
  const entries = await readdir(join(dir, below), { withFileTypes: true });
  const found = await Promise.all(entries.filter((e) => !SKIPPED.has(e.name)).map((e) => {
    const path = posix.join(below, e.name);
    return e.isDirectory() ? filesBelow(dir, path) : e.isFile() ? [path] : [];
  }));
  return found.flat().sort();
};

export const matches = (file: string, pattern: string): boolean => pattern === file || posix.matchesGlob(file, pattern);

/** The part with the longest pattern that matches `file`. */
export const ownerIn = (parts: PartPage[]) => (file: string): string | null =>
  parts
    .flatMap((p) => p.paths.map((pattern) => ({ id: p.id, pattern })))
    .filter(({ pattern }) => matches(file, pattern))
    .reduce<{ id: string; pattern: string } | null>((best, m) => (best === null || m.pattern.length > best.pattern.length ? m : best), null)
    ?.id ?? null;

export const isBelow = (file: string, folder: string): boolean => folder === "." || file.startsWith(`${folder}/`);

/** The owner of the first of these files that has one. */
export const firstOwner = (p: Project, files: string[]): string | null => {
  for (const file of files) {
    const owner = p.ownerOf(file);
    if (owner !== null) return owner;
  }
  return null;
};
