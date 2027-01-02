import { z } from "zod";
import type { Files, PartPage, Problem } from "./description.ts";
import type { Event } from "./events.ts";
import { CauseSchema, OutcomeSchema, RoleSchema } from "./sessions.ts";

export const CapabilitiesSchema = z.strictObject({ schema: z.boolean(), sandbox: z.boolean(), limits: z.boolean(), cost: z.boolean(), resume: z.boolean() });
export type Capabilities = z.infer<typeof CapabilitiesSchema>;

export const ReadinessSchema = z.discriminatedUnion("ready", [
  /** `isPlan` is true when a plan covers the sessions, so that they cost nothing more. */
  z.strictObject({ ready: z.literal(true), signInEndsAt: z.string().exactOptional(), isPlan: z.boolean().exactOptional() }),
  z.strictObject({ ready: z.literal(false), reason: z.string(), until: z.string().nullable(), cause: CauseSchema.exactOptional() }),
]);
export type Readiness = z.infer<typeof ReadinessSchema>;

/** Programs that need more than the usual sandbox: Swift must write to the temporary folder of the account, and the iOS simulator can't be used from a sandbox. */
export const ToolchainSchema = z.enum(["swift", "simulator"]);
export type Toolchain = z.infer<typeof ToolchainSchema>;

export const SessionRequestSchema = z.strictObject({
  id: z.string(),
  role: RoleSchema,
  task: z.string().nullable(),
  attempt: z.int(),
  cwd: z.string(),
  prompt: z.string(),
  resultSchema: z.unknown(),
  canWrite: z.boolean(),
  /** With false, the session gets no tools at all. Without this field it can read the files in its folder. */
  canRead: z.boolean().exactOptional(),
  /** What the commands of the part need. Only a session that can write has it. */
  toolchains: z.array(ToolchainSchema).exactOptional(),
  timeLimitMs: z.number(),
  /** The most that this start of the session may cost. */
  budgetUsd: z.number().exactOptional(),
  /** The span that the spans of the harness belong to, in the form of the header `traceparent`. */
  traceParent: z.string().exactOptional(),
});
export type SessionRequest = z.infer<typeof SessionRequestSchema>;

/** `command` opens the session for a person. `costUsd` and `tokens` count only this start of the session, also when it continues an earlier one. */
export const SessionEventSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("started"), session: z.string(), command: z.string().exactOptional() }),
  z.strictObject({ kind: z.literal("activity"), summary: z.string() }),
  z.strictObject({ kind: z.literal("usage"), tokens: z.number(), costUsd: z.number().exactOptional() }),
  z.strictObject({ kind: z.literal("limited"), until: z.string().exactOptional() }),
  z.strictObject({ kind: z.literal("denied"), action: z.string() }),
  z.strictObject({
    kind: z.literal("ended"), outcome: OutcomeSchema, result: z.unknown().exactOptional(), reason: z.string().exactOptional(),
    cause: CauseSchema.exactOptional(), until: z.string().exactOptional(),
  }),
]);
export type SessionEvent = z.infer<typeof SessionEventSchema>;

export interface Harness {
  describe(): Capabilities;
  check(): Promise<Readiness>;
  run(request: SessionRequest): AsyncIterable<SessionEvent>;
  /** Continues a session, also one that another process started. `request` is the one that started it. */
  resume(request: SessionRequest, session: string, message: string): AsyncIterable<SessionEvent>;
  stop(session: string): Promise<void>;
}

export interface Store {
  append(events: Event[]): Promise<void>;
  read(): Promise<Event[]>;
}

export interface Workspace {
  description(from: "main" | "change"): Promise<Files>;
  /** Creates the branch maket/<change> from main. A branch that exists already is kept. */
  openChange(change: string): Promise<void>;
  /** Makes the description of the change equal to `files`, commits everything in the folder of the change and returns the commit. `sources` are written too: path below maket/sources -> text. Other files there stay. */
  commitDescription(files: Files, message: string, sources?: Files): Promise<string>;
  /** Gives a clean worktree at the head of the change. */
  prepareTask(task: string): Promise<{ dir: string }>;
  /** The folder of a prepared task, with everything written there since. */
  taskDir(task: string): Promise<string>;
  /** Commits everything, and returns the paths changed since the base. */
  commitTask(task: string, message: string): Promise<{ changed: string[] }>;
  /** What the committed task changes, as a diff in the format of git. */
  taskDiff(task: string): Promise<string>;
  /** Gives the base commit plus these files of the task. */
  baseOf(task: string, withPaths: string[]): Promise<{ dir: string }>;
  /** Gives `commit`, which is older than the task, plus the files that changed between it and the committed task, where `isWanted` accepts the path. */
  earlierBase(task: string, commit: string, isWanted: (path: string) => boolean): Promise<{ dir: string }>;
  /** Runs `check` on the merged files. Its problems leave the change as it was. A task that is merged already is not merged again. */
  mergeTask(task: string, check: (dir: string) => Promise<Problem[]>): Promise<{ commit: string } | { problems: Problem[] }>;
  /** Fast-forwards main to the head of the change. */
  closeChange(): Promise<{ commit: string } | { problems: Problem[] }>;
  /** The folder that holds the head of the change. */
  changeDir(): Promise<string>;
  /** The head of the change in a new folder, without anything that git does not know. The next call removes the folder. */
  cleanCopy(): Promise<{ dir: string }>;
  /** Copies the files of main to a folder with the name of the project in the folder `shared`. A folder there that Maket did not make is not changed. */
  copyMain(shared: string): Promise<{ folder: string } | { problem: string }>;
}

export const TestRunSchema = z.strictObject({
  finished: z.boolean(),
  tests: z.array(z.strictObject({ name: z.string(), passed: z.boolean() })),
  output: z.string(),
  /** The command succeeded, but wrote no report. This is right only when there are no tests yet. */
  isWithoutReport: z.literal(true).exactOptional(),
});
export type TestRun = z.infer<typeof TestRunSchema>;

type CommandInput = { dir: string; command: string; timeLimitMs: number };

/** How the steps of a guide went. `index` counts from 0, and `output` is what the step printed that failed. */
export type Followed = { ok: true } | { ok: false; index: number; why: "ended" | "failed" | "late" | "other text"; output: string };

export interface Checks {
  run(input: CommandInput): Promise<{ ok: boolean; output: string }>;
  tests(input: CommandInput): Promise<TestRun>;
  /**
   * Runs the steps of a guide in this order. A step is good when it ends without an error and prints `expect`.
   * One that `stays` is good when it has printed `expect` and still runs. It ends after the last step, or when Maket ends.
   */
  follow(input: { dir: string; steps: { run: string; expect: string | null; stays: boolean }[]; timeLimitMs: number }): Promise<Followed>;
  /** Ends every command that runs, with its children. No command starts afterwards. */
  stopAll(): Promise<void>;
}

/** `from` and `to` are part ids. `notChecked` holds the parts whose imports could not be read. */
export const ScanReportSchema = z.strictObject({
  imports: z.array(z.strictObject({ file: z.string(), from: z.string(), to: z.string() })),
  notChecked: z.array(z.string()),
});
export type ScanReport = z.infer<typeof ScanReportSchema>;

export interface Scanner {
  scan(dir: string, parts: PartPage[]): Promise<ScanReport>;
}

export interface Notifier {
  notify(text: string): Promise<void>;
}

/** The computer on which Maket runs. */
export interface Computer {
  /** `percent` is null when there is no battery. */
  power(): Promise<{ percent: number | null; isOnPower: boolean }>;
  /** Keeps the computer awake while it has power. Gives the function that ends it. */
  keepAwake(): () => void;
}
