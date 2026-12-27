// Test program in place of Claude Code: node replay.ts <name of a recorded file> <arguments of Claude Code>.
import { readFileSync } from "node:fs";

const [name] = process.argv.slice(2);
const [first, ...lines] = readFileSync(new URL(`./recorded/${name}.jsonl`, import.meta.url), "utf8").trimEnd().split("\n");
const { exit, stderr } = JSON.parse(first!) as { exit: number; stderr: string };
for (const line of lines) console.log(line);
process.stderr.write(stderr);
process.exitCode = exit;
