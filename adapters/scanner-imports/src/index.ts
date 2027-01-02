import { readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import type { Scanner, ScanReport } from "@maket/contracts";
import { filesBelow, matches, ownerIn } from "./files.ts";
import type { Project, Reader } from "./files.ts";
import { python } from "./python.ts";
import { swift } from "./swift.ts";
import { typescript } from "./typescript.ts";

export type { Project, Reader } from "./files.ts";

/** Code in a language without a reader. A part that has some is not checked completely. */
const OTHER_CODE = [".kt", ".kts", ".java", ".go", ".rs", ".c", ".cc", ".cpp", ".m", ".mm", ".cs", ".rb", ".php", ".dart"];

const isOneOf = (extensions: string[]) => (file: string): boolean => extensions.includes(posix.extname(file));

export const createScanner = (readers: Reader[] = [typescript, swift, python]): Scanner => ({
  scan: async (dir, parts): Promise<ScanReport> => {
    const files = await filesBelow(dir);
    const ownerOfFile = ownerIn(parts);
    const owners = new Map(files.map((file) => [file, ownerOfFile(file)]));
    const project: Project = { files, ownerOf: (file) => (owners.has(file) ? owners.get(file)! : ownerOfFile(file)), read: (file) => readFile(join(dir, file), "utf8") };

    const read = (await Promise.all(readers.map(async ({ extensions, prepare }) => {
      const own = files.filter(isOneOf(extensions)).flatMap((file) => {
        const from = project.ownerOf(file);
        return from === null ? [] : [{ file, from }];
      });
      if (own.length === 0) return [];
      const importedBy = await prepare(project);
      return Promise.all(own.map(async ({ file, from }) => ({ file, from, to: importedBy(file, await project.read(file)) })));
    }))).flat().sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));

    const isKnown = isOneOf(readers.flatMap((r) => r.extensions));
    const isOther = (file: string): boolean => isOneOf(OTHER_CODE)(file) && !isKnown(file);
    const unread = new Set([...read.filter((r) => r.to === null).map((r) => r.from), ...files.filter(isOther).map(project.ownerOf)]);
    const hasCode = (paths: string[]): boolean => files.some((f) => isKnown(f) && paths.some((pattern) => matches(f, pattern)));

    return {
      imports: read.flatMap(({ file, from, to }) => [...new Set(to ?? [])].flatMap((id) => (id === null || id === from ? [] : [{ file, from, to: id }]))),
      notChecked: parts.filter((p) => unread.has(p.id) || !hasCode(p.paths)).map((p) => p.id),
    };
  },
});
