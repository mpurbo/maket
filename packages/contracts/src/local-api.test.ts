import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { z } from "zod";
import { DashboardSchema } from "./index.ts";

// The contract local-api in Maket's own description says what the Build Dashboard gets from the server.

const folder = new URL("../../../maket/description/contracts/local-api/", import.meta.url);
const json = (path: string): unknown => JSON.parse(readFileSync(new URL(path, folder), "utf8"));

test("the schema of the contract local-api is the schema of the dashboard that the server sends", () => {
  assert.deepEqual(json("schema.json"), JSON.parse(JSON.stringify(z.toJSONSchema(DashboardSchema))));
});

test("each example of the contract local-api is a dashboard that the server could send", () => {
  const examples = readdirSync(new URL("examples/", folder)).filter((name) => name.endsWith(".json"));
  assert.ok(examples.length > 0);
  for (const name of examples) assert.deepEqual(DashboardSchema.parse(json(`examples/${name}`)), json(`examples/${name}`), name);
});
