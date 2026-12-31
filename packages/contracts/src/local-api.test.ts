import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { z } from "zod";
import { AgentsViewSchema, ConversationViewSchema, CoverageViewSchema, DashboardSchema, GuideViewSchema, HealthSchema, LocalApiSchema, PageViewSchema } from "./index.ts";

// The contract local-api in Maket's own description says what the Build Dashboard gets from the server.

const folder = new URL("../../../maket/description/contracts/local-api/", import.meta.url);
const json = (path: string): unknown => JSON.parse(readFileSync(new URL(path, folder), "utf8"));

test("the schema of the contract local-api is the schema of what the server sends", () => {
  assert.deepEqual(json("schema.json"), JSON.parse(JSON.stringify(z.toJSONSchema(LocalApiSchema, { reused: "ref" }))));
});

test("each example of the contract local-api is something that the server could send", () => {
  const examples = readdirSync(new URL("examples/", folder)).filter((name) => name.endsWith(".json"));
  const [dashboards, pages, health] = [examples.filter((n) => n.startsWith("notes-")), examples.filter((n) => n.startsWith("page-")), examples.filter((n) => n === "health.json")];
  assert.deepEqual([dashboards.length > 0, pages, health.length, dashboards.length + pages.length + 5], [true, ["page-contract.json", "page-feature.json"], 1, examples.length]);
  for (const [names, schema] of [[examples, LocalApiSchema], [dashboards, DashboardSchema], [pages, PageViewSchema], [health, HealthSchema], [["conversation.json"], ConversationViewSchema], [["coverage.json"], CoverageViewSchema], [["agents.json"], AgentsViewSchema], [["guide.json"], GuideViewSchema]] as const) {
    for (const name of names) assert.deepEqual(schema.parse(json(`examples/${name}`)), json(`examples/${name}`), name);
  }
});
