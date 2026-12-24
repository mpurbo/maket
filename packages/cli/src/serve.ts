import { mkdir, rm, writeFile } from "node:fs/promises";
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
import { createGitWorkspace } from "@maket/workspace-git";
import { ensureToken, projectData } from "./config.ts";

const PUBLIC = fileURLToPath(new URL("../../web/public", import.meta.url));

type Env = Record<string, string | undefined>;
export type ServeOptions = { project: string; port: number; fake: string; env: Env; print(text: string): void };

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
  const harness: Harness = createFakeHarness(await stepsOf(o.fake));
  const data = await projectData(o.project, o.env);
  await mkdir(data.dir, { recursive: true });
  const store = createFileStore(data.log);
  // The workspace must know the change that was open when Maket stopped.
  const change = (await store.read()).reduce((s, e) => apply(s, e.seq, e.data), initial).change?.id;
  const workspace = createGitWorkspace({ repo: o.project, dataDir: data.dir, ...(change === undefined ? {} : { change }) });
  // This fails now, and not during the first change, when the folder can't be used.
  await workspace.description("main");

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
  await runner.start();
  const server = await startServer({ runner, port: o.port, token, publicDir: PUBLIC, notifications });
  await writeFile(data.addressFile, `${server.url}\n`);

  o.print(`Maket runs for ${o.project}`);
  o.print(`Open this address in your browser: ${server.url}/?token=${token}`);
  o.print("Stop it with Ctrl+C. When you start it again, it continues where it stopped.");

  await untilStopped();
  o.print("Maket is stopping.");
  await rm(data.addressFile, { force: true });
  await server.close();
  await runner.stop();
};
