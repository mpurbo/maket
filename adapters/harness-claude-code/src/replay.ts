// Test program in place of Claude Code: node replay.ts <what to play> <arguments of Claude Code>.
// It plays a recorded file. "slow" works for a minute, and "writes" makes the file new.txt when the arguments allow it.
import { readFileSync, writeFileSync } from "node:fs";

const [name, ...args] = process.argv.slice(2);

const play = (file: string): void => {
  const [first, ...lines] = readFileSync(new URL(`./recorded/${file}.jsonl`, import.meta.url), "utf8").trimEnd().split("\n");
  const { exit, stderr } = JSON.parse(first!) as { exit: number; stderr: string };
  for (const line of lines) console.log(line);
  process.stderr.write(stderr);
  process.exitCode = exit;
};

if (args[0] === "--version") console.log("2.1.358 (Claude Code)");
else if (args[0] === "auth") console.log(JSON.stringify({ loggedIn: true, authMethod: "claude.ai", loginExpiresAt: "2027-01-08T00:00:00.000Z" }));
else if (name === "slow") setTimeout(() => play("finished"), 60_000);
else if (name === "writes") {
  if (args[args.indexOf("--tools") + 1]?.split(",").includes("Write")) writeFileSync("new.txt", "hello");
  play("finished");
} else play(name!);
