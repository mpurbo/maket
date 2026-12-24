import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const IGNORED = "maket/build/";

const write = async (file: string, text: string): Promise<void> => {
  await mkdir(dirname(file), { recursive: true });
  // A reader never sees a half-written file.
  await writeFile(`${file}.new`, text);
  await rename(`${file}.new`, file);
};

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;

/** Files for debugging. Maket writes them and never reads them, so deleting them loses nothing. */
export const buildFolder = (repo: string) => {
  const file = (...names: string[]): string => join(repo, IGNORED, ...names);
  return {
    context: (session: string, prompt: string) => write(file("context", `${session}.md`), prompt),
    result: (session: string, result: unknown) => write(file("results", `${session}.json`), json(result)),
    tasks: (tasks: unknown) => write(file("tasks", "tasks.json"), json(tasks)),
  };
};

/** Makes git ignore the build folder in the project whose files are in `dir`. */
export const ignoreBuildFolder = async (dir: string): Promise<void> => {
  const path = join(dir, ".gitignore");
  const text = await readFile(path, "utf8").catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return "";
    throw e;
  });
  const known = text.split(/\r?\n/).map((l) => l.trim().replace(/^\//, "").replace(/\/$/, ""));
  if (known.includes("maket/build")) return;
  await writeFile(path, `${text}${text === "" || text.endsWith("\n") ? "" : "\n"}${IGNORED}\n`);
};
