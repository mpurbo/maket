import { execFile } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import type { Readiness } from "@maket/contracts";
import { environmentFor } from "./arguments.ts";
import type { ClaudeCodeSettings } from "./arguments.ts";

type Env = Record<string, string | undefined>;

/** The first version whose arguments and output this adapter knows. */
const OLDEST = "2.1.302";
const SERVICE = "https://api.anthropic.com/";
const REACH_MS = 5_000;
const PROGRAM_MS = 20_000;

/** What a program printed to standard output, or null when it can't be started. */
const outputOf = (file: string, args: string[], env: Env, timeout: number): Promise<{ code: number; out: string } | null> =>
  new Promise((resolve) => {
    execFile(file, args, { env, timeout }, (error, stdout) => {
      if (error === null) resolve({ code: 0, out: stdout });
      else resolve(typeof error.code === "number" ? { code: error.code, out: stdout } : null);
    });
  });

/** Whether anything answers at this address. `curl` is used because it knows the proxies of the environment. */
export const answers = async (url: string, env: Env): Promise<boolean> =>
  (await outputOf("curl", ["--silent", "--output", "/dev/null", "--max-time", String(REACH_MS / 1000), url], env, REACH_MS + 1000))?.code === 0;

const isOlder = (version: string, than: string): boolean => {
  const [a, b] = [version, than].map((v) => v.split(".").map(Number));
  const at = a!.findIndex((n, i) => n !== b![i]);
  return at >= 0 && a![at]! < b![at]!;
};

/** The cause `harness` needs a person. A lost network ends by itself. */
const notReady = (reason: string, cause: "harness" | "network" = "harness"): Readiness => ({ ready: false, reason, until: null, cause });

/** The way to sign in that belongs to a plan. */
const PLAN = "claude.ai";

/** The end of the sign-in and its kind from the answer of `auth status`, or null when nobody is signed in. Nothing else of the answer is used, because it holds an email address. */
const signInOf = (out: string): { endsAt: string | null; isPlan: boolean } | null => {
  try {
    const { loggedIn, loginExpiresAt, authMethod } = JSON.parse(out) as { loggedIn?: unknown; loginExpiresAt?: unknown; authMethod?: unknown };
    return loggedIn === true ? { endsAt: typeof loginExpiresAt === "string" ? loginExpiresAt : null, isPlan: authMethod === PLAN } : null;
  } catch {
    return null;
  }
};

const isReached = (reach: () => Promise<boolean>): Promise<boolean> =>
  Promise.race([reach().catch(() => false), sleep(REACH_MS, false, { ref: false })]);

export type ReadyInput = { settings: ClaudeCodeSettings; env: Env; reach?: (() => Promise<boolean>) | undefined; programArgs?: string[] | undefined };

/** Whether a session can start now: installed, new enough, signed in, and the service answers. */
export const readiness = async ({ settings, env: all, reach, programArgs = [] }: ReadyInput): Promise<Readiness> => {
  const file = settings.program ?? "claude";
  const env = environmentFor(all, settings, {});
  const version = /^(\d+\.\d+\.\d+)\b/.exec((await outputOf(file, [...programArgs, "--version"], env, PROGRAM_MS))?.out.trim() ?? "")?.[1];
  if (version === undefined) return notReady('Claude Code is not installed, or the setting "program" is wrong.');
  if (isOlder(version, OLDEST)) return notReady(`Claude Code has the version ${version}. Maket needs ${OLDEST} or later.`);

  let signIn: ReturnType<typeof signInOf> = null;
  if (settings.apiKey) {
    if ((env["ANTHROPIC_API_KEY"] ?? "") === "") return notReady("The settings ask for an API key, but ANTHROPIC_API_KEY is not set.");
  } else {
    signIn = signInOf((await outputOf(file, [...programArgs, "auth", "status"], env, PROGRAM_MS))?.out ?? "");
    if (signIn === null) return notReady("Claude Code is not signed in. Start claude in this account and sign in.");
  }

  if (!(await isReached(reach ?? (() => answers(SERVICE, all))))) return notReady("The service of Claude Code can't be reached.", "network");
  return { ready: true, ...(signIn === null || signIn.endsAt === null ? {} : { signInEndsAt: signIn.endsAt }), ...(signIn?.isPlan === true ? { isPlan: true } : {}) };
};
