// Test program in place of Claude Code: node replay.ts <what to play> <arguments of Claude Code>.
// It plays a recorded file. "slow" works for a minute, "writes" makes the file new.txt when the arguments allow it,
// and with "signed-out" nobody is signed in. {"script": <file>, "folder": <empty folder>} plays the steps of a script,
// as the simulated agent does. The first building session of the script reaches the plan limit, for 2 seconds.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const [name = "", ...args] = process.argv.slice(2);

const play = (file: string): void => {
  const [first, ...lines] = readFileSync(new URL(`./recorded/${file}.jsonl`, import.meta.url), "utf8").trimEnd().split("\n");
  const { exit, stderr } = JSON.parse(first!) as { exit: number; stderr: string };
  for (const line of lines) console.log(line);
  process.stderr.write(stderr);
  process.exitCode = exit;
};

const valueOf = (option: string): string | undefined => (args.includes(option) ? args[args.indexOf(option) + 1] : undefined);

type Step = { role: string; task: string | null; attempt: number; when?: string; files?: Record<string, string>; result?: unknown; tokens?: number; delayMs?: number };
type Session = Pick<Step, "role" | "task" | "attempt">;

/** Which field of the result only this role has. */
const FIELDS = { shape: "questions", read: "answers", plan: "tasks", build: "standIns", review: "approved", answer: "answer", guide: "intro" };

/** The program does not learn its role, task and attempt from Maket. The schema, the folder and the earlier sessions tell them. */
const newSession = (folder: string): Session => {
  const { properties } = JSON.parse(valueOf("--json-schema")!) as { properties: object };
  const role = Object.entries(FIELDS).find(([, field]) => field in properties)![0];
  if (role === "shape" || role === "read" || role === "plan" || role === "answer" || role === "guide") return { role, task: null, attempt: 1 };
  // The folder is .../tasks/<task>/head.
  const task = basename(dirname(process.cwd()));
  const builds = readdirSync(folder).filter((file) => file.startsWith("session-")).map((file) => JSON.parse(readFileSync(join(folder, file), "utf8")) as Session)
    .filter((s) => s.role === "build" && s.task === task).length;
  return { role, task, attempt: role === "build" ? builds + 1 : builds };
};

/** Whether this is the first call. Two sessions can ask at the same moment. */
const isFirst = (file: string): boolean => {
  try {
    writeFileSync(file, "", { flag: "wx" });
    return true;
  } catch {
    return false;
  }
};

const playScript = async ({ script, folder }: { script: string; folder: string }): Promise<void> => {
  const prompt = readFileSync(0, "utf8");
  const say = (line: object): void => console.log(JSON.stringify(line));
  const resumed = valueOf("--resume");
  const file = join(folder, `session-${resumed ?? valueOf("--session-id")}`);
  if (resumed === undefined) writeFileSync(file, JSON.stringify({ ...newSession(folder), prompt }));
  const session = JSON.parse(readFileSync(file, "utf8")) as Session & { prompt: string };
  say({ type: "system", subtype: "init", session_id: basename(file).slice("session-".length) });
  if (session.role === "build" && isFirst(join(folder, "limited"))) {
    say({ type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: Math.ceil(Date.now() / 1000) + 2, rateLimitType: "five_hour" } });
    process.exitCode = 1;
    return;
  }

  const { script: steps } = (await import(pathToFileURL(script).href)) as { script: Step[] };
  const step = steps.find((s) => s.role === session.role && s.task === session.task && s.attempt === session.attempt && session.prompt.includes(s.when ?? ""))
    // A script needs no step for the reader. Then everything is clear.
    ?? (session.role === "read" ? { ...session, result: { answers: [], unclear: [] } } : undefined);
  if (step === undefined) throw new Error(`The script has no step for ${session.role} ${session.task} ${session.attempt}.`);
  await sleep(step.delayMs ?? 0);
  for (const [path, text] of Object.entries(step.files ?? {})) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  say({
    type: "result", subtype: "success", is_error: false, structured_output: step.result, permission_denials: [],
    model_usage_since_last_result: { model: { inputTokens: 0, cacheCreationInputTokens: 0, outputTokens: step.tokens ?? 0, costUSD: 0 } },
  });
};

if (args[0] === "--version") console.log("2.1.358 (Claude Code)");
else if (args[0] === "auth") {
  const loggedIn = name !== "signed-out";
  console.log(JSON.stringify({ loggedIn, ...(loggedIn ? { authMethod: "claude.ai", loginExpiresAt: "2027-01-08T00:00:00.000Z" } : {}) }));
  process.exitCode = loggedIn ? 0 : 1;
} else if (name.startsWith("{")) await playScript(JSON.parse(name) as { script: string; folder: string });
else if (name === "slow") setTimeout(() => play("finished"), 60_000);
else if (name === "writes") {
  if (valueOf("--tools")?.split(",").includes("Write")) writeFileSync("new.txt", "hello");
  play("finished");
} else play(name);
