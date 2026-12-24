import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { z } from "zod";
import { OverviewSchema } from "./index.ts";

// The contract local-api in Maket's own description says what the page gets from the server.

const folder = new URL("../../../maket/description/contracts/local-api/", import.meta.url);
const json = (path: string): unknown => JSON.parse(readFileSync(new URL(path, folder), "utf8"));

test("the schema of the contract local-api is the schema of the overview that the server sends", () => {
  assert.deepEqual(json("schema.json"), JSON.parse(JSON.stringify(z.toJSONSchema(OverviewSchema))));
});

test("each example of the contract local-api is an overview that the server could send", () => {
  const examples = readdirSync(new URL("examples/", folder)).filter((name) => name.endsWith(".json"));
  assert.ok(examples.length > 0);
  for (const name of examples) assert.deepEqual(OverviewSchema.parse(json(`examples/${name}`)), json(`examples/${name}`), name);
});
