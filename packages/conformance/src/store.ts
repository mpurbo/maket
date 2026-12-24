import assert from "node:assert/strict";
import { test } from "node:test";
import type { Event, Store } from "@maket/contracts";

const event = (seq: number, text: string): Event =>
  ({ seq, at: "2026-12-24T10:00:00.000Z", cause: null, data: { kind: "change-requested", change: `c${seq}`, text, by: "owner" } });

/** What every store must do. `make` gives a new, empty store. */
export const storeConformance = (make: () => Promise<Store>): void => {
  test("store: a new store is empty", async () => {
    assert.deepEqual(await (await make()).read(), []);
  });

  test("store: what was appended is read back in order", async () => {
    const store = await make();
    const events = [event(1, "Save notes"), event(2, "Two\nlines, \u2028 and \"quotes\""), event(3, "List notes")];
    await store.append(events.slice(0, 2));
    await store.append(events.slice(2));
    assert.deepEqual(await store.read(), events);
  });

  test("store: an empty list changes nothing", async () => {
    const store = await make();
    await store.append([]);
    assert.deepEqual(await store.read(), []);
  });
};
