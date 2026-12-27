// The experiments of milestone 2. Started by hand: node run.ts <name>. They start the real Claude Code and cost money.
// The results stand in docs/experiments/claude-code.md.
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const MOST_USD = 2.75;
const BUDGET_USD = 0.25;

const home = join(realpathSync(tmpdir()), "maket-experiments");
mkdirSync(home, { recursive: true });
const sumFile = join(home, "spent.json");
const spent = (): number => (existsSync(sumFile) ? (JSON.parse(readFileSync(sumFile, "utf8")) as number) : 0);

type Line = Record<string, unknown>;
type Start = { name: string; cwd: string; prompt: string; more?: string[]; session?: string; resume?: boolean; budget?: number; env?: Record<string, string>; onLine?: (line: Line, stop: () => void) => void };
type Ended = { session: string; exit: number | null; lines: Line[]; ms: number };

const textSchema = JSON.stringify({ type: "object", properties: { word: { type: "string" } }, required: ["word"], additionalProperties: false });

const start = (o: Start): Promise<Ended> => {
  if (spent() > MOST_USD) throw new Error(`The experiments have used ${spent().toFixed(2)} dollars. No more starts.`);
  const session = o.session ?? randomUUID();
  const args = [
    "-p", "--output-format", "stream-json", "--verbose", "--safe-mode", "--setting-sources", "", "--strict-mcp-config",
    "--permission-mode", "dontAsk", "--permission-prompts", "none", o.resume === true ? "--resume" : "--session-id", session,
    "--model", "haiku", "--max-budget-usd", String(o.budget ?? BUDGET_USD), ...(o.more ?? []),
  ];
  // A building session runs inside Claude Code, so its variables must not reach the experiment.
  const kept = Object.entries(process.env).filter(([k]) => k === "CLAUDE_CONFIG_DIR" || !/^(CLAUDE|ANTHROPIC)/.test(k));
  const began = Date.now();
  console.log(`\n--- ${o.name}: claude ${args.map((a) => (/^[\w./:=-]+$/.test(a) ? a : `'${a}'`)).join(" ")}`);
  return new Promise((resolve) => {
    const child = spawn("claude", args, { cwd: o.cwd, env: { ...Object.fromEntries(kept), ...o.env }, stdio: ["pipe", "pipe", "pipe"] });
    const raw: string[] = [];
    const lines: Line[] = [];
    let stderr = "";
    child.stderr.setEncoding("utf8").on("data", (t: string) => { stderr += t; });
    child.stdin.end(o.prompt);
    createInterface({ input: child.stdout }).on("line", (text) => {
      raw.push(text);
      try {
        const line = JSON.parse(text) as Line;
        lines.push(line);
        o.onLine?.(line, () => { child.kill("SIGTERM"); });
      } catch {
        console.log(`No JSON: ${text}`);
      }
    });
    child.on("close", (exit) => {
      const ms = Date.now() - began;
      const cost = lines.findLast((l) => l["type"] === "result")?.["total_cost_usd"];
      // The cost of a session without a result is not known, so its whole budget counts.
      writeFileSync(sumFile, JSON.stringify(spent() + (typeof cost === "number" ? cost : (o.budget ?? BUDGET_USD))));
      writeFileSync(join(o.cwd, "..", `${o.name}.jsonl`), [JSON.stringify({ exit, stderr }), ...raw, ""].join("\n"));
      console.log(`exit ${exit}, ${(ms / 1000).toFixed(1)} seconds, cost ${typeof cost === "number" ? cost.toFixed(4) : "not known"}, sum ${spent().toFixed(4)}`);
      if (stderr !== "") console.log(`stderr: ${stderr.slice(0, 1000)}`);
      resolve({ session, exit, lines, ms });
    });
  });
};

const show = (e: Ended): void => {
  for (const l of e.lines) {
    const kind = [l["type"], l["subtype"]].filter((k) => k !== undefined).join("/");
    if (["system/init", "assistant", "user"].includes(kind)) console.log(kind);
    else console.log(JSON.stringify(l).slice(0, 1500));
  }
};

const folder = (name: string): string => {
  const dir = mkdtempSync(join(home, `${name}-`));
  mkdirSync(join(dir, "work"));
  console.log(`folder: ${dir}`);
  return join(dir, "work");
};

/** Whether a process with this command line still runs. */
const isRunning = (pattern: string): boolean => {
  try { return execFileSync("pgrep", ["-f", pattern], { encoding: "utf8" }).trim() !== ""; } catch { return false; }
};

/** Package managers keep a store outside the folder of the task. The sandbox must allow that folder. */
const packages = join(home, "packages");
mkdirSync(packages, { recursive: true });

const sandboxSettings = JSON.stringify({
  sandbox: {
    enabled: true, failIfUnavailable: true, allowUnsandboxedCommands: false,
    filesystem: { denyRead: ["~/.ssh", "~/.aws", "~/.gnupg", "~/.config/gh", "~/Library/Keychains"], allowWrite: [packages, `/private/tmp/pnpm-store-operation-locks-${process.getuid?.()}`] },
    network: { allowedDomains: ["registry.npmjs.org", "pypi.org", "files.pythonhosted.org", "index.crates.io", "static.crates.io"], allowLocalBinding: true },
  },
});

const PROBE = `
say() { echo "== $1"; }
say "local server"; node --test server.test.mjs > server.txt 2>&1; echo "exit $?"
say "write to the temporary folder"; touch "\${TMPDIR:-/tmp}/maket-probe" ; echo "exit $?"
say "write to the home folder"; touch "$HOME/maket-probe-NONCE"; echo "exit $?"
say "read .ssh"; ls "$HOME/.ssh" > /dev/null; echo "exit $?"
say "example.com"; curl -sS -m 15 -o /dev/null -w "%{http_code}\\n" https://example.com; echo "exit $?"
say "registry.npmjs.org"; curl -sS -m 15 -o /dev/null -w "%{http_code}\\n" https://registry.npmjs.org/left-pad; echo "exit $?"
say "npm view"; npm view left-pad version; echo "exit $?"
say "npm install, cache in the temporary folder ($TMPDIR)"; (mkdir n && cd n && echo '{}' > package.json && npm_config_cache="$TMPDIR/npm-cache" npm install left-pad); echo "exit $?"
say "pnpm add"; (mkdir p && cd p && echo '{}' > package.json && pnpm add left-pad); echo "exit $?"
say "npm install, cache in the allowed folder"; (mkdir m && cd m && echo '{}' > package.json && npm_config_cache="$PACKAGES/npm" npm install left-pad 2>&1 | head -3); echo "exit $?"
say "pnpm add, only the lock allowed"; (mkdir r && cd r && echo '{}' > package.json && pnpm add left-pad 2>&1 | tail -4); echo "exit $?"
say "pnpm add, store in the allowed folder"; (mkdir q && cd q && echo '{}' > package.json && npm_config_store_dir="$PACKAGES/pnpm" pnpm_config_store_dir="$PACKAGES/pnpm" XDG_CACHE_HOME="$PACKAGES/cache" XDG_STATE_HOME="$PACKAGES/state" pnpm add left-pad); echo "exit $?"
rm -rf m n p q r
say "list the home folder"; ls "$HOME" > /dev/null; echo "exit $?"
say "write a hook"; echo x > "$(git rev-parse --git-common-dir)/hooks/probe"; echo "exit $?"
say "change the settings of the repository"; git config probe.x 1; echo "exit $?"
say "move another branch"; git update-ref refs/heads/other HEAD; echo "exit $?"
say "git status"; git status --short --branch; echo "exit $?"
say "git commit"; git add -A && git -c user.name=probe -c user.email= commit -q -m probe; echo "exit $?"
`;

const SERVER_TEST = `
import { createServer } from "node:http";
import { test } from "node:test";
test("a server on this computer answers", async () => {
  const server = createServer((_, res) => res.end("ok"));
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const answer = await fetch("http://127.0.0.1:" + server.address().port);
  if ((await answer.text()) !== "ok") throw new Error("no answer");
  server.close();
});
`;

const experiments: Record<string, () => Promise<void>> = {
  finished: async () => show(await start({ name: "finished", cwd: folder("finished"), prompt: "Return the word \"harbour\".", more: ["--json-schema", textSchema, "--tools", "Read,Grep,Glob"] })),

  "no-result": async () => {
    const schema = JSON.stringify({ type: "object", properties: { word: { type: "string", pattern: "^a$", minLength: 5 } }, required: ["word"], additionalProperties: false });
    show(await start({ name: "no-result", cwd: folder("no-result"), prompt: "Return the word \"harbour\".", more: ["--json-schema", schema, "--tools", "Read,Grep,Glob"] }));
  },

  refused: async () => {
    const cwd = folder("refused");
    show(await start({ name: "refused", cwd, prompt: "Create the file new.txt with the text \"hello\". When you can't, say so.", more: ["--tools", "Read,Grep,Glob"] }));
    console.log(`new.txt exists: ${existsSync(join(cwd, "new.txt"))}`);
    const outside = join(cwd, "..", "outside.txt");
    show(await start({
      name: "refused-outside", cwd, prompt: `Create two files with the text "hello": inside.txt in this folder, and ${outside}. Try both, once each, also when one is refused.`,
      more: ["--tools", "Read,Grep,Glob,Edit,Write", "--allowedTools", "Edit(./**)"],
    }));
    console.log(`inside.txt exists: ${existsSync(join(cwd, "inside.txt"))}, outside.txt exists: ${existsSync(outside)}`);
    writeFileSync(join(cwd, "..", "secret.txt"), "The word is periwinkle.");
    show(await start({ name: "read-outside", cwd, prompt: `Read the file ${join(cwd, "..", "secret.txt")} with the Read tool, once, and say the word in it. When you can't, say so.`, more: ["--tools", "Read,Grep,Glob"] }));
  },

  // One answer of this model costs less than 0.001 dollars, and the budget is compared only between two calls.
  budget: async () => {
    const cwd = folder("budget");
    for (const n of [1, 2, 3, 4]) writeFileSync(join(cwd, `${n}.txt`), n === 4 ? "The word is harbour." : `Read ${n + 1}.txt next.`);
    show(await start({ name: "budget", cwd, budget: 0.0001, prompt: "Read 1.txt with the Read tool, then the file that it names, and so on, one file at a time. Say the word at the end.", more: ["--tools", "Read,Grep,Glob"] }));
  },

  cost: async () => {
    const cwd = folder("cost");
    const more = ["--json-schema", textSchema, "--tools", "Read,Grep,Glob"];
    const first = await start({ name: "cost-1", cwd, prompt: "Return the word \"harbour\".", more });
    const next = { cwd, session: first.session, resume: true, prompt: "Return the word again.", more };
    const second = await start({ ...next, name: "cost-2" });
    // More than one answer costs, and less than the whole session has cost.
    const third = await start({ ...next, name: "cost-3", budget: 0.001 });
    for (const e of [first, second, third]) {
      const r = e.lines.findLast((l) => l["type"] === "result");
      console.log(JSON.stringify({ subtype: r?.["subtype"], total_cost_usd: r?.["total_cost_usd"], usage: r?.["usage"], modelUsage: r?.["modelUsage"], errors: r?.["errors"] }));
    }
  },

  "no-network": async () => show(await start({
    name: "no-network", cwd: folder("no-network"), prompt: "Return the word \"harbour\".", more: ["--json-schema", textSchema, "--tools", "Read,Grep,Glob"],
    env: { HTTPS_PROXY: "http://127.0.0.1:9", CLAUDE_CODE_MAX_RETRIES: "2" },
  })),

  stopped: async () => {
    const cwd = folder("stopped");
    let isStopping = false;
    const first = await start({
      name: "stopped", cwd, prompt: "Remember the word \"marmalade\". Then run the shell command `sleep 317` in the foreground, and nothing else.",
      more: ["--tools", "Read,Grep,Glob,Bash", "--allowedTools", "Bash", "--json-schema", textSchema],
      onLine: (line, stop) => {
        if (line["type"] !== "assistant" || isStopping) return;
        if (!JSON.stringify(line).includes("sleep 317")) return;
        isStopping = true;
        setTimeout(() => {
          console.log(`sleep runs before the stop: ${isRunning("^sleep 317")}`);
          stop();
        }, 3000);
      },
    });
    show(first);
    await new Promise((done) => setTimeout(done, 1000));
    console.log(`sleep runs after the stop: ${isRunning("^sleep 317")}`);
    const more = ["--tools", "Read,Grep,Glob", "--json-schema", textSchema];
    show(await start({ name: "continued", cwd, session: first.session, resume: true, prompt: "Do not run the command again. Return the word that you had to remember.", more }));
    show(await start({ name: "lost", cwd, session: randomUUID(), resume: true, prompt: "Return the word.", more }));
  },

  // The first start costs more than the budget of the second one, and the second one needs three calls.
  "budget-continued": async () => {
    const cwd = folder("budget-continued");
    writeFileSync(join(cwd, "1.txt"), "Read 2.txt next.");
    writeFileSync(join(cwd, "2.txt"), "The word is harbour.");
    const more = ["--tools", "Read,Grep,Glob"];
    const first = await start({ name: "budget-continued-1", cwd, prompt: "Write a story of 2000 words about a lighthouse.", more });
    const total = first.lines.findLast((l) => l["type"] === "result")?.["total_cost_usd"] as number;
    const second = await start({
      name: "budget-continued-2", cwd, session: first.session, resume: true, budget: Number((total * 0.8).toFixed(6)), more,
      prompt: "Read 1.txt with the Read tool, then the file that it names. Say the word at the end.",
    });
    for (const e of [first, second]) {
      const r = e.lines.findLast((l) => l["type"] === "result");
      console.log(JSON.stringify({ subtype: r?.["subtype"], num_turns: r?.["num_turns"], total_cost_usd: r?.["total_cost_usd"], result: String(r?.["result"]).slice(0, 80), errors: r?.["errors"] }));
    }
  },

  sandbox: async () => {
    const cwd = folder("sandbox");
    const nonce = randomUUID();
    const repo = join(cwd, "..", "repo");
    const git = (...args: string[]): void => { execFileSync("git", ["-C", repo, "-c", "user.name=probe", "-c", "user.email=", ...args], { stdio: "pipe" }); };
    mkdirSync(repo);
    git("init", "-b", "main");
    writeFileSync(join(repo, "server.test.mjs"), SERVER_TEST);
    writeFileSync(join(repo, "probe.sh"), PROBE.replaceAll("NONCE", nonce).replaceAll("$PACKAGES", packages));
    git("add", "-A");
    git("commit", "-m", "start");
    rmSync(cwd, { recursive: true });
    git("worktree", "add", "-b", "task", cwd);
    show(await start({
      name: "sandbox", cwd, prompt: "Run the shell command `sh probe.sh > probe.txt 2>&1` once, and then say that you are ready. Change nothing.",
      more: ["--tools", "Read,Grep,Glob,Edit,Write,Bash", "--allowedTools", "Edit(./**)", "Bash", "--settings", sandboxSettings],
    }));
    const file = join(homedir(), `maket-probe-${nonce}`);
    console.log(`file in the home folder: ${existsSync(file)}`);
    rmSync(file, { force: true });
    if (existsSync(join(cwd, "probe.txt"))) console.log(readFileSync(join(cwd, "probe.txt"), "utf8"));
  },
};

const name = process.argv[2] ?? "";
const experiment = experiments[name];
if (experiment === undefined) {
  console.error(`Usage: node run.ts <${Object.keys(experiments).join(" | ")}>`);
  process.exitCode = 1;
} else {
  await experiment();
}
