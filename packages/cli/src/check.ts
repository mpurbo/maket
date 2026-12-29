import { readdir, readFile, stat } from "node:fs/promises";
import { join, posix } from "node:path";
import type { Files, Problem } from "@maket/contracts";
import { checkDescription, checkForm, compareWithCode, parseDescription } from "@maket/description";
import { createTypeScriptScanner } from "@maket/scanner-typescript";

const DESCRIPTION = "maket/description";

const isFolder = (dir: string): Promise<boolean> => stat(dir).then((s) => s.isDirectory(), () => false);

/** The texts of the description in a folder: path below maket/description -> text. */
const readPages = async (dir: string, below = ""): Promise<Files> => {
  const entries = await readdir(join(dir, below), { withFileTypes: true });
  const found = await Promise.all(entries.map(async (e): Promise<Files> => {
    const path = posix.join(below, e.name);
    if (e.isDirectory()) return readPages(dir, path);
    return e.isFile() ? { [path]: await readFile(join(dir, path), "utf8") } : {};
  }));
  return Object.assign({}, ...found) as Files;
};

/** `notes` holds problems in how the pages are written. They stop nothing. */
export type Checked = { problems: Problem[]; notes: Problem[]; notChecked: string[] };

/** Reads and checks the description of a project, and compares it with the imports in the code. */
export const checkProject = async (project: string): Promise<Checked> => {
  const only = (where: string, what: string): Checked => ({ problems: [{ where, what }], notes: [], notChecked: [] });
  if (!(await isFolder(project))) return only(project, "This folder does not exist");
  if (!(await isFolder(join(project, DESCRIPTION)))) return only(project, `This project has no description. Maket expects it in ${DESCRIPTION}`);

  const files = await readPages(join(project, DESCRIPTION));
  const parsed = parseDescription(files);
  if (!parsed.ok) return { problems: parsed.problems, notes: [], notChecked: [] };
  const { problems, warnings } = checkForm(files, parsed.value);
  const scan = await createTypeScriptScanner().scan(project, parsed.value.parts);
  return { problems: [...checkDescription(parsed.value), ...compareWithCode(parsed.value, scan)], notes: [...problems, ...warnings], notChecked: scan.notChecked };
};
