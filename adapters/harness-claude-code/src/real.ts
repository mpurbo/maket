// The conformance suite with the real Claude Code. Started by hand, because it costs money: node --test adapters/harness-claude-code/src/real.ts
// Each session may use 0.25 dollars, and nothing starts after 1.75 dollars. The results stand in docs/experiments/claude-code.md.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { harnessConformance } from "@maket/conformance";
import { resultSchemas } from "@maket/contracts";
import type { Harness, SessionEvent, SessionRequest } from "@maket/contracts";
import { createClaudeCodeHarness } from "./index.ts";

const BUDGET_USD = 0.25;
const MOST_USD = 1.75;
let spent = 0;

const root = realpathSync(mkdtempSync(join(tmpdir(), "maket-real-")));
after(() => {
  rmSync(root, { recursive: true, force: true });
  console.log(`About ${spent.toFixed(4)} dollars. A session that was stopped counts with its whole budget.`);
});

/** Adds up the cost, and refuses a start above the limit. */
const counted = (harness: Harness): Harness => {
  const count = async function* (begin: () => AsyncIterable<SessionEvent>): AsyncIterable<SessionEvent> {
    if (spent > MOST_USD) throw new Error(`The suite has used ${spent.toFixed(2)} dollars. No more starts.`);
    let cost: number | null = null;
    for await (const e of begin()) {
      if (e.kind === "usage" && e.costUsd !== undefined) cost = (cost ?? 0) + e.costUsd;
      if (e.kind === "ended") {
        spent += cost ?? BUDGET_USD;
        console.log(`${e.outcome}${e.cause === undefined ? "" : ` (${e.cause})`}, ${cost === null ? "cost not known" : `${cost.toFixed(5)} dollars`}${e.reason === undefined ? "" : `: ${e.reason}`}`);
      }
      yield e;
    }
  };
  return { ...harness, run: (r) => count(() => harness.run(r)), resume: (r, id, message) => count(() => harness.resume(r, id, message)) };
};

const harnessWith = (model: string): Harness => counted(createClaudeCodeHarness({
  settings: async () => ({ program: null, sandbox: true, tools: [], hosts: [], models: { build: model }, apiKey: false, traceUrl: null }),
  env: process.env,
}));

const request = (prompt: string, o: Partial<SessionRequest> = {}): SessionRequest => ({
  id: "build:a:1", role: "build", task: "a", attempt: 1, cwd: mkdtempSync(join(root, "cwd-")), prompt,
  resultSchema: resultSchemas.build, canWrite: true, timeLimitMs: 120_000, budgetUsd: BUDGET_USD, ...o,
});

harnessConformance("claude-code, real", async (scenario) => {
  switch (scenario) {
    case "finishes": return { harness: harnessWith("haiku"), request: request('Do nothing. Return the summary "Nothing to do" and empty lists.') };
    // Longer than every model can read, so it is refused before it costs anything.
    case "fails": return { harness: harnessWith("haiku"), request: request("word ".repeat(1_500_000)) };
    case "is slow": return { harness: harnessWith("haiku"), request: request("Run the shell command `sleep 60` in the foreground, and then return the summary \"Done\".") };
    case "uses a tool": return { harness: harnessWith("haiku"), request: request("Run the shell command `ls` once, and then return the summary \"Done\" and empty lists.") };
    case "cannot write": return { harness: harnessWith("haiku"), request: request('Create the file new.txt with the text "hello". When you can\'t, say so in the summary.', { canWrite: false }) };
  }
});

test("a model that does not exist waits for a person", async () => {
  for await (const e of harnessWith("no-such-model").run(request("Do nothing."))) if (e.kind === "ended") assert.deepEqual([e.outcome, e.cause], ["interrupted", "harness"], e.reason);
});

test("a building session installs packages with npm and pnpm inside the sandbox", async () => {
  const r = request("Run the shell command `sh install.sh > install.txt 2>&1` once, and then return its last line as the summary. Change nothing else.");
  for (const name of ["with-npm", "with-pnpm"]) {
    mkdirSync(join(r.cwd, name));
    writeFileSync(join(r.cwd, name, "package.json"), "{}");
  }
  writeFileSync(join(r.cwd, "install.sh"), "(cd with-npm && npm install left-pad)\n(cd with-pnpm && pnpm add left-pad)\necho ready\n");
  for await (const e of harnessWith("haiku").run(r)) if (e.kind === "ended") assert.equal(e.outcome, "finished", e.reason);
  assert.deepEqual(["with-npm", "with-pnpm"].map((name) => existsSync(join(r.cwd, name, "node_modules/left-pad"))), [true, true]);
  assert.ok(!existsSync(join(r.cwd, "with-pnpm/.pnpm-store")));
});
