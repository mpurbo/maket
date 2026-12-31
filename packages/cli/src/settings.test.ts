import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { folder, write } from "./project.ts";
import { modelsByRole, readSettings, settingsFile } from "./settings.ts";
import type { Settings } from "./settings.ts";

const HOME = "/home/ana";
const defaults: Settings = {
  program: null, sandbox: true, tools: [], hosts: [], models: {}, apiKey: false, spendingLimitUsd: null, sharedFolder: null, batteryPercent: 20, traceUrl: null,
};

/** The settings that this text gives, and the file that holds it. */
const read = (text: string): { file: string; settings: Promise<Settings> } => {
  const env = { MAKET_HOME: folder("settings"), HOME };
  write(env.MAKET_HOME, "settings.json", text);
  return { file: settingsFile(env), settings: readSettings(env) };
};
const settingsOf = (value: object): Promise<Settings> => read(JSON.stringify(value)).settings;

test("without a file the defaults count", async () => {
  const home = folder("settings");
  assert.equal(settingsFile({ MAKET_HOME: home }), join(home, "settings.json"));
  assert.deepEqual(await readSettings({ MAKET_HOME: home, HOME }), defaults);
  assert.deepEqual(await settingsOf({}), defaults);
});

test("the file replaces only the defaults that it names", async () => {
  const given = { hosts: ["example.com"], models: { build: "large", reader: "small", review: "small", answer: "small" }, sandbox: false };
  assert.deepEqual(await settingsOf(given), { ...defaults, ...given });
});

test("the models of the proposal and the reader go to their roles", () => {
  assert.deepEqual(modelsByRole({ proposal: "a", reader: "b", plan: "c", build: "d", review: "e", answer: "f", guide: "g" }), { shape: "a", read: "b", plan: "c", build: "d", review: "e", answer: "f", guide: "g" });
  assert.deepEqual(modelsByRole({}), {});
});

test("with an API key the spending limit is 20 dollars until the file says something else", async () => {
  assert.equal((await settingsOf({ apiKey: true })).spendingLimitUsd, 20);
  assert.equal((await settingsOf({ apiKey: true, spendingLimitUsd: 5 })).spendingLimitUsd, 5);
  assert.equal((await settingsOf({ apiKey: true, spendingLimitUsd: null })).spendingLimitUsd, null);
  assert.equal((await settingsOf({ spendingLimitUsd: 5 })).spendingLimitUsd, 5);
});

test("a wrong value, an unknown field and broken JSON name the file and the field", async () => {
  for (const [text, field] of [
    ['{"sandbox": "no"}', "sandbox"], ['{"models": {"build": 5}}', "models.build"], ['{"models": {"shape": "large"}}', "models.shape"], ['{"sandboxed": true}', "sandboxed"],
    ['{"hosts": ["a", 1]}', "hosts.1"], ['{"batteryPercent": 120}', "batteryPercent"], ['{"spendingLimitUsd": 0}', "spendingLimitUsd"], ['{"traceUrl": "here"}', "traceUrl"],
    // Such a path would depend on the folder of a task, where an agent can write.
    ['{"program": "bin/agent"}', "program"], ['{"sharedFolder": "shared"}', "sharedFolder"],
    ['{"sandbox": ', "JSON"], ["", "JSON"], ["[]", "object"],
  ] as const) {
    const { file, settings } = read(text);
    await assert.rejects(settings, (e: Error) => e.message.includes(file) && e.message.includes(field), text);
  }
});

test("a home folder in a path is resolved", async () => {
  const settings = await settingsOf({ program: "~/bin/agent", sharedFolder: "~/shared" });
  assert.deepEqual([settings.program, settings.sharedFolder], ["/home/ana/bin/agent", "/home/ana/shared"]);
  // A name alone is found through PATH.
  assert.equal((await settingsOf({ program: "agent" })).program, "agent");
  assert.equal((await settingsOf({ program: "/opt/agent" })).program, "/opt/agent");
});
