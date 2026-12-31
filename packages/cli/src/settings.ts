import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { z } from "zod";
import type { Role } from "@maket/contracts";
import { dataHome, readText } from "./config.ts";
import type { Env } from "./config.ts";

const text = z.string().trim().min(1);

/** What `settings.json` may hold. The person who runs Maket writes it. Everything can be left out. */
const schemaFor = (home: string) => {
  const path = text.transform((p) => (p === "~" ? home : p.startsWith("~/") ? join(home, p.slice(2)) : p));
  return z.strictObject({
    // Another relative path would start in the folder of a task, where an agent can write.
    program: path.refine((p) => isAbsolute(p) || !p.includes("/"), "Write the full path, or only the name of the program").nullable().default(null),
    sandbox: z.boolean().default(true),
    tools: z.array(text).default([]),
    hosts: z.array(text).default([]),
    models: z.strictObject({ proposal: text.exactOptional(), reader: text.exactOptional(), plan: text.exactOptional(), build: text.exactOptional(), review: text.exactOptional(), answer: text.exactOptional(), guide: text.exactOptional() }).default({}),
    apiKey: z.boolean().default(false),
    spendingLimitUsd: z.number().positive().nullable().optional(),
    sharedFolder: path.refine((p) => isAbsolute(p), "Write the full path").nullable().default(null),
    batteryPercent: z.number().min(0).max(100).default(20),
    traceUrl: z.url().nullable().default(null),
  }).transform((s) => ({ ...s, spendingLimitUsd: s.spendingLimitUsd === undefined ? (s.apiKey ? DEFAULT_LIMIT_USD : null) : s.spendingLimitUsd }));
};

/** With an API key, each session costs money, so there is a limit even when nobody chose one. */
const DEFAULT_LIMIT_USD = 20;

/** `program` is null when the adapter knows the name. `spendingLimitUsd` is null when nothing limits the cost. */
export type Settings = z.output<ReturnType<typeof schemaFor>>;

/** The settings use the words of the owner, and the code its own names for the roles. */
export const modelsByRole = ({ proposal, reader, ...others }: Settings["models"]): Partial<Record<Role, string>> =>
  ({ ...others, ...(proposal === undefined ? {} : { shape: proposal }), ...(reader === undefined ? {} : { read: reader }) });

export const settingsFile = (env: Env): string => join(dataHome(env), "settings.json");

const problemOf = (issue: z.core.$ZodIssue): string => {
  if (issue.code === "unrecognized_keys") return issue.keys.map((key) => `There is no setting "${[...issue.path, key].join(".")}".`).join(" ");
  return `${issue.path.length === 0 ? "" : `"${issue.path.join(".")}": `}${issue.message}.`;
};

const parsed = (file: string, content: string): unknown => {
  try {
    return JSON.parse(content);
  } catch (e) {
    throw new Error(`The settings in ${file} are not valid JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
};

/** The defaults for what the file leaves out. A wrong file is an error that names the file and the field. */
export const readSettings = async (env: Env): Promise<Settings> => {
  const file = settingsFile(env);
  const content = await readText(file);
  const home = env["HOME"];
  const read = schemaFor(home === undefined || home === "" ? homedir() : home).safeParse(content === null ? {} : parsed(file, content));
  if (!read.success) throw new Error(`The settings in ${file} are wrong. ${read.error.issues.map(problemOf).join(" ")}`);
  return read.data;
};
