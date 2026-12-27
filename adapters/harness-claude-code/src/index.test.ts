import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import type { SessionEvent } from "@maket/contracts";
import { play } from "./index.ts";
import { startProgram } from "./process.ts";

const REPLAY = fileURLToPath(new URL("./replay.ts", import.meta.url));
const replay = (name: string) => startProgram({ file: process.execPath, args: [REPLAY, name], cwd: process.cwd(), env: {}, input: "" });

test("the output of a program becomes the events of a session, and the program has ended before the last one", async () => {
  for (const [name, outcome] of [["finished", "finished"], ["limit-event", "interrupted"], ["crash", "interrupted"]] as const) {
    const program = replay(name);
    let hasEnded = false;
    void program.ended.then(() => { hasEnded = true; });
    const events: SessionEvent[] = [];
    for await (const e of play(program, { kind: "started", session: "s-1" }, () => false)) {
      events.push(e);
      if (e.kind === "ended") assert.ok(hasEnded, name);
    }
    assert.deepEqual(events[0], { kind: "started", session: "s-1" });
    const end = events.at(-1);
    assert.ok(end?.kind === "ended");
    assert.equal(end.outcome, outcome, name);
  }
});
