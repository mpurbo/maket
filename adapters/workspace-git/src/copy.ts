import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { chmod, lstat, mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, join, sep } from "node:path";
import { gitFor } from "./git.ts";
import { createGitProject, MAIN } from "./project.ts";

/** This file in a copy holds the id of its project. Maket replaces only a folder that has it. */
const MARK = ".maket-copy";

/** Writes the files of an archive. `-p` keeps the modes that git gives them, whatever this account does with its own files. */
const unpack = (archive: Buffer, dir: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn("tar", ["-xpf", "-", "-C", dir], { stdio: ["pipe", "ignore", "pipe"] });
    const err: Buffer[] = [];
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`The files could not be written: ${Buffer.concat(err).toString("utf8").trim()}`))));
    // tar can end before it has read everything. Its exit code says what happened.
    child.stdin.on("error", () => {});
    child.stdin.end(archive);
  });

/** Whether something is at this path, and whether it is a copy of this project. A link is not followed. */
const look = async (path: string, id: string): Promise<"nothing" | "ours" | "other"> => {
  const found = await lstat(path).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return null;
    throw e;
  });
  if (found === null) return "nothing";
  const mark = found.isDirectory() ? await readFile(join(path, MARK), "utf8").catch(() => null) : null;
  return mark?.trim() === id ? "ours" : "other";
};

/** The project can hold a file, a link or a folder with this name, so it is removed first. */
const writeMark = async (dir: string, id: string): Promise<void> => {
  await rm(join(dir, MARK), { recursive: true, force: true });
  await writeFile(join(dir, MARK), `${id}\n`, { flag: "wx" });
  await chmod(join(dir, MARK), 0o644);
};

const copy = async (repo: string, shared: string): Promise<{ folder: string } | { problem: string }> => {
  if (!(await stat(shared).then((s) => s.isDirectory(), () => false))) return { problem: `The shared folder ${shared} does not exist.` };
  // An agent can make the project look like a copy, and replacing it can't be undone.
  const [own, target] = [await realpath(repo), await realpath(shared)];
  if (join(target, basename(own)) === own || `${target}${sep}`.startsWith(`${own}${sep}`)) return { problem: `The shared folder ${shared} holds the project itself, or is inside it. Choose another one.` };
  const project = createGitProject(repo);
  const known = await project.id();
  const id = known ?? randomUUID();
  if (known === null) await project.setId(id);

  const name = basename(own);
  const folder = join(shared, name);
  if ((await look(folder, id)) === "other") return { problem: `${folder} was not made by Maket for this project, so it was not changed. Move it, or choose another shared folder.` };

  // An earlier copy can have ended before it was complete.
  for (const left of (await readdir(shared)).filter((n) => n.startsWith(`${name}.`) && /^\.(new|old)-\d+$/.test(n.slice(name.length)))) {
    if ((await look(join(shared, left), id)) === "ours") await rm(join(shared, left), { recursive: true, force: true });
  }

  const [fresh, old] = [join(shared, `${name}.new-${process.pid}`), join(shared, `${name}.old-${process.pid}`)];
  await mkdir(fresh);
  try {
    // At once, so that the next copy knows this folder when this one is interrupted.
    await writeMark(fresh, id);
    await unpack(await gitFor(repo)(repo, ["-c", "tar.umask=0022", "archive", "--format=tar", MAIN]), fresh);
    await writeMark(fresh, id);
    await chmod(fresh, 0o755);
    // Between these two steps there is no copy. A reader never sees a half one.
    const hasOld = (await look(folder, id)) === "ours";
    if (hasOld) await rename(folder, old);
    await rename(fresh, folder).catch(async (e: unknown) => {
      if (hasOld) await rename(old, folder);
      throw e;
    });
  } catch (e) {
    await rm(fresh, { recursive: true, force: true });
    throw e;
  }
  // The new copy is complete. The next copy removes what stays here.
  await rm(old, { recursive: true, force: true }).catch(() => {});
  return { folder };
};

/** Writes the files of main to a folder with the name of the project in the shared folder. It never throws. */
export const copyMain = (repo: string, shared: string): Promise<{ folder: string } | { problem: string }> =>
  copy(repo, shared).catch((e: unknown) => ({ problem: e instanceof Error ? e.message : String(e) }));
