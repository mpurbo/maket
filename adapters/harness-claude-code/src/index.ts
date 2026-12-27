import { setTimeout as sleep } from "node:timers/promises";
import type { SessionEvent } from "@maket/contracts";
import type { Started } from "./process.ts";
import { begin, readEnd, readLine } from "./stream.ts";

/** How long a program may take to end by itself after it gave its result. */
const LAST_MS = 5_000;

/** The events of a session. The program has ended before the last one, so that nothing changes a file afterwards. */
export const play = async function* (program: Started, started: SessionEvent, wasStopped: () => boolean): AsyncIterable<SessionEvent> {
  try {
    yield started;
    let reading = begin;
    for await (const line of program.lines) {
      const read = readLine(reading, line);
      reading = read.reading;
      if (read.isOver) {
        // At a limit the program would wait and try again.
        if (!reading.isLimited) await Promise.race([program.ended, sleep(LAST_MS, undefined, { ref: false })]);
        await program.stop();
      }
      yield* read.events;
      if (read.isOver) return;
    }
    yield* readEnd(reading, { ...(await program.ended), wasStopped: wasStopped() });
  } finally {
    await program.stop();
  }
};
