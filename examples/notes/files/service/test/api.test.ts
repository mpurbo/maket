import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { answer } from "../src/api.ts";
import type { Request, Response } from "../src/api.ts";
import { startService } from "../src/server.ts";
import { createMemoryStore } from "../src/store.ts";
import type { Store } from "../src/store.ts";

type Example = { request: Request; response: Response };

/** An example of the contract, which the command line tool tests against too. */
const example = (name: string): Example =>
  JSON.parse(readFileSync(new URL(`../../maket/description/contracts/notes-api/examples/${name}.json`, import.meta.url), "utf8")) as Example;

const storeWith = (...texts: string[]): Store => {
  const store = createMemoryStore();
  for (const text of texts) store.add(text);
  return store;
};

test("[notes.add/1] a note with text is saved, and the answer is 201 with its id", () => {
  const { request, response } = example("add");
  const store = storeWith();
  assert.deepEqual(answer(store, request), response);
  assert.deepEqual(store.all(), [{ id: "1", text: "Buy milk" }]);
});

test("[notes.add/2] a note without text gets 400, and nothing is saved", () => {
  const { request, response } = example("add-empty");
  const store = storeWith();
  assert.deepEqual(answer(store, request), response);
  assert.deepEqual(store.all(), []);
});

test("[notes.list/1] the list holds all notes, oldest first", () => {
  const { request, response } = example("list");
  assert.deepEqual(answer(storeWith("Buy milk", "Call Ana"), request), response);
});

test("[notes.add/1] [notes.list/1] the service answers the same over HTTP", async () => {
  const service = await startService(storeWith(), 0);
  try {
    const add = example("add");
    const added = await fetch(`${service.url}/notes`, { method: "POST", body: JSON.stringify(add.request.body) });
    assert.equal(added.status, add.response.status);
    assert.deepEqual(await added.json(), add.response.body);
    const listed = await fetch(`${service.url}/notes`);
    assert.equal(listed.status, 200);
    assert.deepEqual(await listed.json(), [{ id: "1", text: "Buy milk" }]);
  } finally {
    await service.close();
  }
});
