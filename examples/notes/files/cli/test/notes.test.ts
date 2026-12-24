import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { notes } from "../src/notes.ts";

type Example = { request: { method: string; path: string; body: unknown }; response: { status: number; body: unknown } };

/** An example of the contract, which the service replays against its real output. */
const example = (name: string): Example =>
  JSON.parse(readFileSync(new URL(`../../maket/description/contracts/notes-api/examples/${name}.json`, import.meta.url), "utf8")) as Example;

/** A server that answers as the example says, and fails for every other request. */
const serviceThatAnswers = async ({ request, response }: Example): Promise<{ url: string; close(): void }> => {
  const server = createServer((req, res) => {
    let text = "";
    req.setEncoding("utf8").on("data", (chunk: string) => { text += chunk; }).on("end", () => {
      const sent = { method: req.method, path: req.url, body: text === "" ? null : JSON.parse(text) };
      const isExpected = JSON.stringify(sent) === JSON.stringify(request);
      res.writeHead(isExpected ? response.status : 500, { "content-type": "application/json" });
      res.end(JSON.stringify(isExpected ? response.body : { error: `Not the request of the example: ${JSON.stringify(sent)}` }));
    });
  });
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: () => {
      server.close();
      server.closeAllConnections();
    },
  };
};

const withService = async (name: string, body: (url: string) => Promise<void>): Promise<void> => {
  const service = await serviceThatAnswers(example(name));
  try {
    await body(service.url);
  } finally {
    service.close();
  }
};

test("[notes.add/3] `notes add` sends the text and prints the new id", () =>
  withService("add", async (url) => {
    assert.deepEqual(await notes(["add", "Buy", "milk"], url), { code: 0, text: "1" });
  }));

test("[notes.add/3] `notes add` without text prints why the service refused it", () =>
  withService("add-empty", async (url) => {
    assert.deepEqual(await notes(["add"], url), { code: 1, text: "The text is empty." });
  }));

test("[notes.list/2] `notes list` prints one note per line", () =>
  withService("list", async (url) => {
    assert.deepEqual(await notes(["list"], url), { code: 0, text: "1 Buy milk\n2 Call Ana" });
  }));
