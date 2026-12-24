import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const file = (path: string): string => fileURLToPath(new URL(`../${path}`, import.meta.url));
const run = promisify(execFile);

test("[notes.add/4] a note added from the terminal appears in the list", async () => {
  // Port 0 lets the system choose a free port. The service prints its address.
  const service = spawn(process.execPath, [file("service/src/main.ts")], { env: { ...process.env, NOTES_PORT: "0" }, stdio: ["ignore", "pipe", "inherit"] });
  try {
    const [line] = (await once(createInterface(service.stdout), "line")) as [string];
    const url = /http:\S+/.exec(line)?.[0];
    assert.ok(url !== undefined, `The service did not print its address: ${line}`);

    const notes = async (...args: string[]): Promise<string> =>
      (await run(process.execPath, [file("cli/src/main.ts"), ...args], { env: { ...process.env, NOTES_URL: url } })).stdout;
    assert.equal(await notes("add", "Buy milk"), "1\n");
    assert.equal(await notes("add", "Call Ana"), "2\n");
    assert.equal(await notes("list"), "1 Buy milk\n2 Call Ana\n");
  } finally {
    service.kill();
  }
});
