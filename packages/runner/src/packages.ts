import type { NewPackage, Problem } from "@maket/contracts";

const LISTS = ["dependencies", "devDependencies", "optionalDependencies"];

/** A package of the project itself, or a version that the project keeps in another file. */
const isOwn = (version: string): boolean => /^(workspace|file|link|catalog):/.test(version);
/** An address, a git repository, or the short form `owner/repository`. */
const isElsewhere = (version: string): boolean => !isOwn(version) && !version.startsWith("npm:") && /[:/]/.test(version);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The packages that the text of a package.json lists: name -> version. A broken file lists none. */
const packagesIn = (text: string | null): Map<string, string> => {
  let content: unknown;
  try {
    content = JSON.parse(text ?? "{}");
  } catch {
    return new Map();
  }
  if (!isObject(content)) return new Map();
  const lists = LISTS.map((list) => content[list]).filter(isObject);
  return new Map(lists.flatMap((list) => Object.entries(list)).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
};

/** The packages that the new text of a package.json lists and the old one does not. Another version or list does not make a package new. */
export const newPackages = (before: string | null, after: string, file: string): NewPackage[] => {
  const known = packagesIn(before);
  return [...packagesIn(after)].filter(([name, version]) => !known.has(name) && !isOwn(version)).map(([name, version]) => ({ name, version, file }));
};

/** The packages that now come from another place than the registry. Also a package that was there before can get such a version. */
export const fromElsewhere = (before: string | null, after: string, file: string): Problem[] => {
  const known = packagesIn(before);
  return [...packagesIn(after)].filter(([name, version]) => isElsewhere(version) && known.get(name) !== version)
    .map(([name]) => ({ where: file, what: `The package ${name} does not come from the registry.` }));
};
