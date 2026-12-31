import { spawn } from "node:child_process";
import { groupIsGone } from "./processes.ts";

// A program of its own. It starts one command that keeps running, and ends it when the pipe to Maket closes.
// The pipe also closes when Maket was killed, and then nobody else could end the command.

const command = spawn("/bin/sh", ["-c", process.argv[2]!], { detached: true, stdio: ["ignore", "inherit", "inherit"] });

const end = async (): Promise<never> => {
  if (command.pid !== undefined) await groupIsGone(command.pid);
  process.exit();
};

command.on("error", () => void end());
command.on("exit", () => void end());
process.stdin.on("end", () => void end()).on("error", () => void end()).resume();
for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"] as const) process.on(signal, () => void end());
