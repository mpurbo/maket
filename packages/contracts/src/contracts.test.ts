import assert from "node:assert/strict";
import { test } from "node:test";
import { EventSchema, resultSchemas, TaskSchema } from "@maket/contracts";
import type { Event } from "@maket/contracts";

test("an event survives JSON and the schema", () => {
  const event: Event = { seq: 1, at: "2026-12-24T10:00:00.000Z", cause: null, data: { kind: "change-requested", change: "c1", text: "Save notes", by: "owner" } };
  assert.deepEqual(EventSchema.parse(JSON.parse(JSON.stringify(event))), event);
});

test("an unknown key is refused", () => {
  assert.equal(TaskSchema.safeParse({ id: "t", title: "T", part: "service", behaviours: [], paths: [], needs: [], steps: 1, extra: 1 }).success, false);
});

test("each role has a JSON Schema for its result", () => {
  assert.deepEqual(Object.keys(resultSchemas).sort(), ["build", "plan", "review", "shape"]);
  assert.equal((resultSchemas.review as { type: string }).type, "object");
});
