import assert from "node:assert/strict";
import { test } from "node:test";
import { agoText, silentText } from "../public/agents.js";

test("a report was given just now, seconds ago or minutes ago", () => {
  assert.deepEqual([-50, 0, 4999, 5000, 59_999, 60_000, 119_999, 120_000].map(agoText),
    ["just now", "just now", "just now", "5 seconds ago", "59 seconds ago", "1 minute ago", "1 minute ago", "2 minutes ago"]);
});

test("an agent is silent after 5 minutes without a report", () => {
  assert.deepEqual([silentText(299_999, 45), silentText(300_000, 45), silentText(400_000, 1)],
    [null, "No report for 5 minutes. Maket stops an agent after 45 minutes.", "No report for 6 minutes. Maket stops an agent after 1 minute."]);
});
