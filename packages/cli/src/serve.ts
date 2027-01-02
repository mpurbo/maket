import { rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createLocalChecks } from "@maket/checks-local";
import { PACKAGE_RULES } from "@maket/contracts";
import type { Harness } from "@maket/contracts";
import { apply, initial } from "@maket/engine";
import { createClaudeCodeHarness } from "@maket/harness-claude-code";
import type { ClaudeCodeSettings } from "@maket/harness-claude-code";
import { createFakeHarness } from "@maket/harness-fake";
import type { FakeStep } from "@maket/harness-fake";
import { createRunner } from "@maket/runner";
import { createTypeScriptScanner } from "@maket/scanner-typescript";
import { createEventNotifier, startServer } from "@maket/server";
import { createFileStore } from "@maket/store-file";
import { traceParent } from "@maket/views";
import { createGitProject, createGitWorkspace } from "@maket/workspace-git";
import { closeToOthers, ensureToken, exists, lockProject, PROGRAM, projectData, requireFolder } from "./config.ts";
import type { Env, LastStart } from "./config.ts";
import { createComputer } from "./computer.ts";
import { openRunData } from "./run-data.ts";
import { modelsByRole, readSettings } from "./settings.ts";
import { startTraces } from "./traces.ts";

const PUBLIC = fileURLToPath(new URL("../../web/public", import.meta.url));

/** Without a script, Claude Code is the agent. */
export type ServeOptions = { project: string; port: number; script: string | null; env: Env; print(text: string): void };

/** `messages` are for the person who starts Maket. */
type Agent = { harness: Harness; messages: string[] };

const stepsOf = async (file: string): Promise<FakeStep[]> => {
  if (!(await exists(file))) throw new Error(`The script ${resolve(file)} does not exist.`);
  const module = (await import(pathToFileURL(resolve(file)).href)) as { script?: unknown };
  if (!Array.isArray(module.script)) throw new Error(`The file ${file} must export a list named script.`);
  return module.script as FakeStep[];
};

const LIMITED = 'Agents may change files only in the folder of their task. The tests that Maket runs are not limited in this way. See "Choose where Maket runs" in README.md.';
const NOT_LIMITED = "The sandbox is off, so commands of agents can reach everything that this account can reach.";

/** The settings of the person in the words of the adapter. */
const claudeCodeSettings = async (env: Env): Promise<ClaudeCodeSettings> => {
  const { program, sandbox, tools, hosts, models, apiKey, traceUrl } = await readSettings(env);
  return { program, sandbox, tools, hosts, models: modelsByRole(models), apiKey, traceUrl };
};

/** Fails when a person must do something before an agent can start. A service that can't be reached is only waited for. */
const claudeCode = async (env: Env): Promise<Agent> => {
  const { sandbox } = await claudeCodeSettings(env);
  const harness = createClaudeCodeHarness({ settings: () => claudeCodeSettings(env), env });
  const now = await harness.check();
  if (!now.ready && now.cause !== "network") throw new Error(now.reason);
  return { harness, messages: [...(now.ready ? [] : [`${now.reason} Maket starts, and waits when an agent needs it.`]), sandbox ? LIMITED : NOT_LIMITED] };
};

/** Resolves when the person or the system asks the process to end. */
const untilStopped = (): Promise<void> =>
  new Promise((stopped) => {
    // The last one comes when the terminal window is closed. The agents would go on without it.
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.once(signal, () => stopped());
  });

/** Runs the engine for one project until it is stopped. It continues from the log of the project. */
export const serve = async (o: ServeOptions): Promise<void> => {
  await requireFolder(o.project);
  // Wrong settings are an error now. Later they are not, because the work of hours must not end then.
  const { traceUrl, ...settings } = await readSettings(o.env);
  let { batteryPercent } = settings;
  const { harness, messages }: Agent = o.script === null ? await claudeCode(o.env) : { harness: createFakeHarness(await stepsOf(o.script)), messages: [] };
  const data = await projectData(o.project, o.env);
  // This fails now when the folder can't be used. It is the first step that writes something.
  await createGitWorkspace({ repo: o.project, dataDir: data.dir }).description("main");
  await closeToOthers(data);
  // Before anything reads the log: two engines on one project would damage it.
  const unlock = await lockProject(data.lockFile);
  const cleanUps: (() => Promise<unknown>)[] = [unlock];
  try {
    const store = createFileStore(data.log);
    await createGitProject(o.project).ignoreBuildFolder();
    const { notice } = await openRunData(data, createGitProject(o.project), await store.read());
    // The workspace must know the request that was open when Maket stopped.
    const change = (await store.read()).reduce((s, e) => apply(s, e.seq, e.data), initial).change?.id;
    const workspace = createGitWorkspace({ repo: o.project, dataDir: data.dir, ...(change === undefined ? {} : { change }) });
    const id = (await createGitProject(o.project).id()) ?? "";
    const notifications = createEventNotifier();
    // Only for tests. Several of them follow the same guide at the same time, and each one needs its own port.
    const checkEnv = JSON.parse(o.env["MAKET_CHECK_ENV"] ?? "{}") as Record<string, string>;
    const afterResetMs = Number(o.env["MAKET_AFTER_RESET_MS"] ?? NaN);
    const runner = createRunner({
      repo: o.project,
      now: () => new Date(),
      limits: Number.isNaN(afterResetMs) ? {} : { afterResetMs },
      ports: {
        harness: { shape: harness, read: harness, plan: harness, build: harness, review: harness, answer: harness, guide: harness },
        workspace, store, checks: createLocalChecks({ folder: data.checksDir, env: { ...PACKAGE_RULES, ...checkEnv } }), scanner: createTypeScriptScanner(), notifier: notifications,
        computer: createComputer({ env: o.env }),
      },
      batteryPercent: async () => {
        ({ batteryPercent } = await readSettings(o.env).catch(() => ({ batteryPercent })));
        return batteryPercent;
      },
      // Wrong settings are told when the next agent starts.
      paidByUse: () => readSettings(o.env).then(({ apiKey, spendingLimitUsd }) => (apiKey ? { limitUsd: spendingLimitUsd } : null), () => null),
      // The simulated agent builds an example that is only for trying Maket.
      hasWarning: o.script === null,
      sharedFolder: async () => (await readSettings(o.env)).sharedFolder,
      ...(traceUrl === null ? {} : { traceParent: (change: string, seq: number) => traceParent(id, change, seq) }),
    });
    const token = await ensureToken(data.tokenFile);
    // The port is taken before the run continues, so that a port in use stops Maket before it does any work.
    const server = await startServer({
      runner, port: o.port, token, limitUsd: async () => (await readSettings(o.env)).spendingLimitUsd, publicDir: PUBLIC, notifications,
      isSimulated: o.script !== null, notice, program: PROGRAM, project: o.project,
    }).catch((e: unknown) => {
      if (e instanceof Error && "code" in e && e.code === "EADDRINUSE") throw new Error(`The port ${o.port} is in use. Choose another one with --port.`);
      throw e;
    });
    cleanUps.push(() => server.close());
    if (traceUrl !== null) {
      const traces = startTraces({ url: traceUrl, project: id, runner, print: o.print });
      cleanUps.push(() => traces.stop());
    }
    cleanUps.push(() => runner.stop());
    await runner.start();
    await writeFile(data.addressFile, `${server.url}\n`);
    cleanUps.push(() => rm(data.addressFile, { force: true }));
    await writeFile(data.startFile, `${JSON.stringify({ script: o.script === null ? null : resolve(o.script), port: o.port } satisfies LastStart)}\n`);

    o.print(`Maket runs for ${o.project}`);
    for (const message of [...(notice === null ? [] : [notice]), ...messages]) o.print(message);
    o.print(`Open the Build Dashboard: ${server.url}/?token=${token}`);
    o.print("Stop it with Ctrl+C. When you start it again, it continues where it stopped.");

    await untilStopped();
    o.print("Maket is stopping.");
  } finally {
    // The last thing first. Nothing may keep the process alive, or hold the project, after a failure.
    for (const cleanUp of cleanUps.reverse()) await cleanUp().catch(() => {});
  }
};
