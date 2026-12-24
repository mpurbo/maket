import { z } from "zod";
import type { Files, PartPage, Problem } from "./description.ts";
import type { Event } from "./events.ts";
import { OutcomeSchema, RoleSchema } from "./sessions.ts";

export const CapabilitiesSchema = z.strictObject({ schema: z.boolean(), sandbox: z.boolean(), limits: z.boolean(), cost: z.boolean(), resume: z.boolean() });
export type Capabilities = z.infer<typeof CapabilitiesSchema>;

export const ReadinessSchema = z.discriminatedUnion("ready", [
  z.strictObject({ ready: z.literal(true) }),
  z.strictObject({ ready: z.literal(false), reason: z.string(), until: z.string().nullable() }),
]);
export type Readiness = z.infer<typeof ReadinessSchema>;

export const SessionRequestSchema = z.strictObject({
  id: z.string(),
  role: RoleSchema,
  task: z.string().nullable(),
  attempt: z.int(),
  cwd: z.string(),
  prompt: z.string(),
  resultSchema: z.unknown(),
  canWrite: z.boolean(),
  timeLimitMs: z.number(),
});
export type SessionRequest = z.infer<typeof SessionRequestSchema>;

export const SessionEventSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("started"), session: z.string() }),
  z.strictObject({ kind: z.literal("activity"), summary: z.string() }),
  z.strictObject({ kind: z.literal("usage"), tokens: z.number(), costUsd: z.number().exactOptional() }),
  z.strictObject({ kind: z.literal("limited"), until: z.string().exactOptional() }),
  z.strictObject({ kind: z.literal("denied"), action: z.string() }),
  z.strictObject({ kind: z.literal("ended"), outcome: OutcomeSchema, result: z.unknown().exactOptional(), reason: z.string().exactOptional() }),
]);
export type SessionEvent = z.infer<typeof SessionEventSchema>;

export interface Harness {
  describe(): Capabilities;
  check(): Promise<Readiness>;
  run(request: SessionRequest): AsyncIterable<SessionEvent>;
  resume(session: string, message: string): AsyncIterable<SessionEvent>;
  stop(session: string): Promise<void>;
}

export interface Store {
  append(events: Event[]): Promise<void>;
  read(): Promise<Event[]>;
}

export interface Workspace {
  description(from: "main" | "change"): Promise<Files>;
  /** Creates the branch maket/<change> from main. */
  openChange(change: string): Promise<void>;
  /** Returns the commit. */
  commitDescription(files: Files, message: string): Promise<string>;
  /** Gives a clean worktree at the head of the change. */
  prepareTask(task: string): Promise<{ dir: string }>;
  /** Commits everything, and returns the paths changed since the base. */
  commitTask(task: string, message: string): Promise<{ changed: string[] }>;
  /** Gives the base commit plus these files of the task. */
  baseOf(task: string, withPaths: string[]): Promise<{ dir: string }>;
  mergeTask(task: string, check: (dir: string) => Promise<Problem[]>): Promise<{ commit: string } | { problems: Problem[] }>;
  /** Fast-forwards main to the head of the change. */
  closeChange(): Promise<{ commit: string } | { problems: Problem[] }>;
  /** The worktree of the change's branch. */
  changeDir(): Promise<string>;
}

export const TestRunSchema = z.strictObject({
  finished: z.boolean(),
  tests: z.array(z.strictObject({ name: z.string(), passed: z.boolean() })),
  output: z.string(),
});
export type TestRun = z.infer<typeof TestRunSchema>;

type CommandInput = { dir: string; command: string; timeLimitMs: number };

export interface Checks {
  run(input: CommandInput): Promise<{ ok: boolean; output: string }>;
  tests(input: CommandInput): Promise<TestRun>;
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
