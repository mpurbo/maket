import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { EventSchema } from "@maket/contracts";
import type { Event, FeatureStatus } from "@maket/contracts";
import { apply, initial, snapshot } from "@maket/engine";
import { pageView } from "@maket/views";
import { example, inputOf } from "../../views/src/fixture.ts";

// The engine calculates what is proven from the log, and the views make a status from it. This test needs both, so it is here.

const recorded = (name: string): Event[] =>
  readFileSync(new URL(`../../runner/src/logs/${name}.jsonl`, import.meta.url), "utf8").trimEnd().split("\n").map((line) => EventSchema.parse(JSON.parse(line)));

/** What milestone 3b calculated from each log, before a proof had the name of its part. It was the same for all three features. */
const EXPECTED: [string, FeatureStatus][] = [
  ["milestone-1-waiting", "No record"], ["milestone-1-one-answer", "No record"], ["milestone-1-complete", "Temporary solution"],
  ...["1b", "2", "3a", "3b"].flatMap((m): [string, FeatureStatus][] => [[`milestone-${m}-waiting`, "No record"], [`milestone-${m}-building`, "Building"], [`milestone-${m}-complete`, "Temporary solution"]]),
];

test("the recorded logs prove the same features as before", () => {
  for (const [name, expected] of EXPECTED) {
    const events = recorded(name);
    const s = snapshot(events.reduce((state, e) => apply(state, e.seq, e.data), initial));
    const required = s.change?.phase === "closed" ? [] : events.flatMap(({ data }) => (data.kind === "proposal-committed" ? data.behaviours : []));
    const statuses = example.features.map((f) => {
      const view = pageView(inputOf({ main: example, shown: example, snapshot: s, required }), `feature:${f.id}`);
      return view?.kind === "Feature" ? view.status : null;
    });
    assert.deepEqual(statuses, [expected, expected, expected], name);
  }
});
