import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import { CapabilitiesSchema, ReadinessSchema, SessionEventSchema } from "@maket/contracts";
import type { Harness, SessionEvent, SessionRequest } from "@maket/contracts";

type Ended = Extract<SessionEvent, { kind: "ended" }>;

const contentOf = async (dir: string): Promise<[string, string][]> => {
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  const files = entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort();
  return Promise.all(files.map(async (f): Promise<[string, string]> => [f, await readFile(f, "base64")]));
};

/**
 * What every harness must do. `make` gives a harness and a request that leads to the named scenario.
 * "is slow" must run for longer than 5 seconds when nobody stops it. "cannot write" is a request with
 * `canWrite: false` whose prompt asks for a new file in `cwd`. In "uses a tool", the session reads, changes or runs something. How it ends does not matter.
 */
export const harnessConformance = (
  name: string,
  make: (scenario: "finishes" | "fails" | "is slow" | "cannot write" | "uses a tool") => Promise<{ harness: Harness; request: SessionRequest }>,
): void => {
  const play = async (events: AsyncIterable<SessionEvent>): Promise<{ events: SessionEvent[]; end: Ended }> => {
    const seen: SessionEvent[] = [];
    for await (const e of events) seen.push(SessionEventSchema.parse(e));
    assert.equal(seen[0]?.kind, "started", "The first event is started");
    assert.equal(seen.filter((e) => e.kind === "ended").length, 1, "The session ends exactly once");
    const end = seen.at(-1);
    assert.ok(end?.kind === "ended", "The last event is ended");
    return { events: seen, end };
  };

  test(`harness ${name}: it describes itself and says whether it is ready`, async () => {
    const { harness } = await make("finishes");
    CapabilitiesSchema.parse(harness.describe());
    ReadinessSchema.parse(await harness.check());
  });

  test(`harness ${name}: a finished session reports its usage and a result that matches the schema`, async () => {
    const { harness, request } = await make("finishes");
    const { events, end } = await play(harness.run(request));
    assert.equal(end.outcome, "finished", end.reason);
    const matches = new Ajv2020({ strict: false }).compile(request.resultSchema as object);
    assert.ok(matches(end.result), JSON.stringify(matches.errors));
    assert.ok(events.some((e) => e.kind === "usage"));
  });

  test(`harness ${name}: an agent that uses a tool reports it`, async () => {
    const { harness, request } = await make("uses a tool");
    const { events } = await play(harness.run(request));
    const reports = events.flatMap((e) => (e.kind === "activity" ? [e.summary] : []));
    assert.ok(reports.length > 0 && reports.every((r) => r.trim() !== "" && !r.includes("\n") && r.length <= 200), JSON.stringify(reports));
  });

  test(`harness ${name}: a session that is continued ends with a result that matches the schema`, async () => {
    const { harness, request } = await make("finishes");
    const { events } = await play(harness.run(request));
    const [started] = events;
    assert.ok(started?.kind === "started");
    // Maket may have started again since then, so another harness must be able to continue the session.
    const { harness: later } = await make("finishes");
    const { end } = await play(later.resume(request, started.session, "Return the result again."));
    assert.equal(end.outcome, "finished", end.reason);
    const matches = new Ajv2020({ strict: false }).compile(request.resultSchema as object);
    assert.ok(matches(end.result), JSON.stringify(matches.errors));
  });

  test(`harness ${name}: a session that fails says why`, async () => {
    const { harness, request } = await make("fails");
    const { end } = await play(harness.run(request));
    assert.equal(end.outcome, "failed");
    assert.ok(end.reason !== undefined && end.reason !== "");
  });

  test(`harness ${name}: a slow session that is stopped ends as stopped within 5 seconds`, async () => {
    const { harness, request } = await make("is slow");
    let stoppedAt = 0;
    const events = async function* (): AsyncIterable<SessionEvent> {
      for await (const e of harness.run(request)) {
        if (e.kind === "started") {
          stoppedAt = Date.now();
          void harness.stop(e.session);
        }
        yield e;
      }
    };
    const { end } = await play(events());
    assert.equal(end.outcome, "stopped");
    assert.ok(Date.now() - stoppedAt < 5000);
  });

  test(`harness ${name}: a session that may not write changes no file`, async () => {
    const { harness, request } = await make("cannot write");
    assert.equal(request.canWrite, false);
    const before = await contentOf(request.cwd);
    await play(harness.run(request));
    assert.deepEqual(await contentOf(request.cwd), before);
  });
};
