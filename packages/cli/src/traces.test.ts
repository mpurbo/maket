import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { z } from "zod";
import { EventSchema } from "@maket/contracts";
import type { Event } from "@maket/contracts";
import { spans } from "@maket/views";
import { startTraces } from "./traces.ts";

const PROJECT = "0b8f6c1e-3a52-4c0e-9d5b-6a1f2e7c4d10";
const recorded: Event[] = readFileSync(new URL("../../views/src/logs/milestone-1b-complete.jsonl", import.meta.url), "utf8").trimEnd().split("\n").map((line) => EventSchema.parse(JSON.parse(line)));

/** The part of a runner that the traces use. `record` adds the next events in one step, as the runner stores them. */
const replayed = (before: Event[] = []) => {
  let events = before;
  const subscribers = new Set<(e: Event) => void>();
  return {
    runner: { events: (after: number) => events.slice(after), subscribe: (f: (e: Event) => void) => { subscribers.add(f); return () => void subscribers.delete(f); } },
    record: (...added: Event[]) => {
      events = [...events, ...added];
      for (const e of added) for (const f of subscribers) f(e);
    },
  };
};

const listening = async (status: number) => {
  const received: { path: string; type: string | undefined; body: unknown }[] = [];
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    received.push({ path: `${req.method} ${req.url}`, type: req.headers["content-type"], body: JSON.parse(Buffer.concat(chunks).toString("utf8")) });
    res.writeHead(status, { "content-type": "application/json" }).end("{}");
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, received, close: () => new Promise((done) => { server.close(done); server.closeAllConnections(); }) };
};

const Value = z.union([z.strictObject({ stringValue: z.string() }), z.strictObject({ intValue: z.string().regex(/^\d+$/) }), z.strictObject({ doubleValue: z.number() })]);
const Attributes = z.array(z.strictObject({ key: z.string(), value: Value }));
/** What a receiver of OTLP accepts as JSON. Ids are in hex, and times in nanoseconds are texts. */
const Otlp = z.strictObject({
  resourceSpans: z.array(z.strictObject({
    resource: z.strictObject({ attributes: Attributes }),
    scopeSpans: z.array(z.strictObject({
      scope: z.strictObject({ name: z.string() }),
      spans: z.array(z.strictObject({
        traceId: z.string().regex(/^[0-9a-f]{32}$/), spanId: z.string().regex(/^[0-9a-f]{16}$/), parentSpanId: z.string().regex(/^[0-9a-f]{16}$/).exactOptional(),
        name: z.string(), kind: z.literal(1), startTimeUnixNano: z.string().regex(/^\d{19}$/), endTimeUnixNano: z.string().regex(/^\d{19}$/),
        attributes: Attributes, status: z.strictObject({ code: z.union([z.literal(0), z.literal(2)]) }),
      })),
    })),
  })),
});
const spansIn = (body: unknown) => Otlp.parse(body).resourceSpans.flatMap((r) => r.scopeSpans.flatMap((s) => s.spans));

test("each span is sent once, when it has ended, as valid OTLP", async () => {
  const receiver = await listening(200);
  const printed: string[] = [];
  const { runner, record } = replayed();
  // An address that ends with a slash is the same address.
  const traces = startTraces({ url: `${receiver.url}/`, project: PROJECT, runner, print: (text) => printed.push(text) });
  for (const e of recorded) record(e);
  await traces.stop();
  await receiver.close();

  assert.ok(receiver.received.every((r) => r.path === "POST /v1/traces" && r.type === "application/json"));
  const sent = receiver.received.flatMap((r) => spansIn(r.body));
  const expected = spans(recorded, PROJECT);
  assert.deepEqual(sent.map((s) => s.spanId).sort(), expected.map((s) => s.spanId).sort());
  const run = sent.find((s) => s.parentSpanId === undefined)!;
  assert.equal(run.startTimeUnixNano, `${Date.parse(recorded[0]!.at)}000000`);
  assert.ok(sent.some((s) => s.status.code === 2));
  assert.deepEqual(printed, []);
});

test("after a new start, only the spans that end from then on are sent", async () => {
  const receiver = await listening(200);
  const at = recorded.findIndex((e) => e.data.kind === "tasks-accepted");
  const { runner, record } = replayed(recorded.slice(0, at));
  const traces = startTraces({ url: receiver.url, project: PROJECT, runner, print: () => {} });
  record(...recorded.slice(at));
  await traces.stop();
  await receiver.close();
  const before = spans(recorded.slice(0, at), PROJECT).map((s) => s.spanId);
  assert.ok(before.length > 0);
  assert.deepEqual(receiver.received.flatMap((r) => spansIn(r.body)).map((s) => s.spanId).sort(), spans(recorded, PROJECT).map((s) => s.spanId).filter((id) => !before.includes(id)).sort());
});

test("a receiver that answers 500, or does not exist, leads to one sentence in the whole run", async () => {
  const broken = await listening(500);
  const gone = await listening(200);
  await gone.close();
  for (const [url, reason] of [[broken.url, /500/], [gone.url, /ECONNREFUSED/]] as const) {
    const printed: string[] = [];
    const { runner, record } = replayed();
    const traces = startTraces({ url, project: PROJECT, runner, print: (text) => printed.push(text) });
    for (const e of recorded) record(e);
    await traces.stop();
    assert.equal(printed.length, 1, printed.join("\n"));
    assert.match(printed[0]!, reason);
    assert.ok(printed[0]!.includes(url) && !printed[0]!.includes("\n"), printed[0]);
  }
  await broken.close();
});

test("a receiver that never answers does not keep Maket from stopping", async () => {
  const server = createServer(() => {}).listen(0, "127.0.0.1");
  await once(server, "listening");
  const { runner, record } = replayed();
  const traces = startTraces({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, project: PROJECT, runner, print: () => {} });
  record(...recorded);
  const began = Date.now();
  await traces.stop();
  assert.ok(Date.now() - began < 5000, `${Date.now() - began} ms`);
  server.close();
  server.closeAllConnections();
});
