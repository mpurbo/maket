import { rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createLocalChecks } from "@maket/checks-local";
import type { Harness } from "@maket/contracts";
import { apply, initial } from "@maket/engine";
import { createFakeHarness } from "@maket/harness-fake";
import type { FakeStep } from "@maket/harness-fake";
import { createRunner } from "@maket/runner";
import { createTypeScriptScanner } from "@maket/scanner-typescript";
import { createEventNotifier, startServer } from "@maket/server";
import { createFileStore } from "@maket/store-file";
import { createGitProject, createGitWorkspace } from "@maket/workspace-git";
import { ensureToken, lockProject, PROGRAM, projectData, requireFolder } from "./config.ts";
import type { LastStart } from "./config.ts";
import { openRunData } from "./run-data.ts";

const PUBLIC = fileURLToPath(new URL("../../web/public", import.meta.url));

type Env = Record<string, string | undefined>;
export type ServeOptions = { project: string; port: number; script: string; env: Env; print(text: string): void };

const stepsOf = async (file: string): Promise<FakeStep[]> => {
  const module = (await import(pathToFileURL(resolve(file)).href)) as { script?: unknown };
  if (!Array.isArray(module.script)) throw new Error(`The file ${file} must export a list named script.`);
  return module.script as FakeStep[];
};

/** Resolves when the person or the system asks the process to end. */
const untilStopped = (): Promise<void> =>
  new Promise((stopped) => {
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => stopped());
  });

/** Runs the engine for one project until it is stopped. It continues from the log of the project. */
export const serve = async (o: ServeOptions): Promise<void> => {
  const harness: Harness = createFakeHarness(await stepsOf(o.script));
  await requireFolder(o.project);
  const data = await projectData(o.project, o.env);
  // This fails now, before anything is written, when the folder can't be used.
  await createGitWorkspace({ repo: o.project, dataDir: data.dir }).description("main");
  // Before anything reads the log: two engines on one project would damage it.
  const unlock = await lockProject(data.lockFile);
  const cleanUps: (() => Promise<unknown>)[] = [unlock];
  try {
    const store = createFileStore(data.log);
    const { notice } = await openRunData(data, createGitProject(o.project), await store.read());
    // The workspace must know the request that was open when Maket stopped.
    const change = (await store.read()).reduce((s, e) => apply(s, e.seq, e.data), initial).change?.id;
    const workspace = createGitWorkspace({ repo: o.project, dataDir: data.dir, ...(change === undefined ? {} : { change }) });
    const notifications = createEventNotifier();
    const runner = createRunner({
      repo: o.project,
      now: () => new Date(),
      ports: {
        harness: { shape: harness, plan: harness, build: harness, review: harness },
        workspace, store, checks: createLocalChecks(), scanner: createTypeScriptScanner(), notifier: notifications,
      },
    });
    const token = await ensureToken(data.tokenFile);
    // The port is taken before the run continues, so that a port in use stops Maket before it does any work.
    const server = await startServer({
      runner, port: o.port, token, publicDir: PUBLIC, notifications,
      isSimulated: true, notice, program: PROGRAM, project: o.project,
    }).catch((e: unknown) => {
      if (e instanceof Error && "code" in e && e.code === "EADDRINUSE") throw new Error(`The port ${o.port} is in use. Choose another one with --port.`);
      throw e;
    });
    cleanUps.push(() => server.close());
    cleanUps.push(() => runner.stop());
    await runner.start();
    await writeFile(data.addressFile, `${server.url}\n`);
    cleanUps.push(() => rm(data.addressFile, { force: true }));
    await writeFile(data.startFile, `${JSON.stringify({ script: resolve(o.script), port: o.port } satisfies LastStart)}\n`);

    o.print(`Maket runs for ${o.project}`);
    if (notice !== null) o.print(notice);
    o.print(`Open the Build Dashboard: ${server.url}/?token=${token}`);
    o.print("Stop it with Ctrl+C. When you start it again, it continues where it stopped.");

    await untilStopped();
    o.print("Maket is stopping.");
  } finally {
    // The last thing first. Nothing may keep the process alive, or hold the project, after a failure.
    for (const cleanUp of cleanUps.reverse()) await cleanUp().catch(() => {});
  }
};
