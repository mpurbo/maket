import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { createComputer, readBattery } from "./computer.ts";
import { folder, program, until } from "./project.ts";

test("the battery is read from pmset", () => {
  assert.deepEqual(readBattery("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t19%; discharging; 1:02 remaining present: true"), { percent: 19, isOnPower: false });
  assert.deepEqual(readBattery("Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t100%; charged; 0:00 remaining present: true"), { percent: 100, isOnPower: true });
  assert.deepEqual(readBattery("Now drawing from 'AC Power'\n"), { percent: null, isOnPower: true });
});

/** A computer whose programs are these scripts. */
const computerWith = (programs: Record<string, string>, platform: NodeJS.Platform = "darwin") => {
  const dir = folder("computer");
  for (const [name, lines] of Object.entries(programs)) program(join(dir, name), lines);
  return { dir, computer: createComputer({ platform, env: { PATH: [dir, "/bin", "/usr/bin"].join(delimiter) } }) };
};

const ON_POWER = { percent: null, isOnPower: true };

test("without pmset, or on another system, the computer counts as one with power", async () => {
  const battery = `[ "$1 $2" = "-g batt" ] && echo "Now drawing from 'Battery Power'" && echo " -InternalBattery-0 12%; discharging"`;
  assert.deepEqual(await computerWith({ pmset: battery }).computer.power(), { percent: 12, isOnPower: false });
  assert.deepEqual(await computerWith({ pmset: "exit 1" }).computer.power(), ON_POWER);
  assert.deepEqual(await createComputer({ platform: "darwin", env: { PATH: "/nowhere" } }).power(), ON_POWER);
  assert.deepEqual(await computerWith({ pmset: battery }, "linux").computer.power(), ON_POWER);
});

test("the computer is kept awake for this process, until the end is asked for", async () => {
  const { dir, computer } = computerWith({ caffeinate: `echo "$$ $@" > "$(dirname "$0")/called"\nexec sleep 60` });
  const end = computer.keepAwake();
  const called = (): string => (existsSync(join(dir, "called")) ? readFileSync(join(dir, "called"), "utf8").trim() : "");
  await until(async () => called(), (text) => text !== "", "caffeinate");
  const [pid, ...words] = called().split(" ");
  assert.deepEqual(words, ["-s", "-w", String(process.pid)]);
  const isAlive = (): boolean => { try { return process.kill(Number(pid), 0); } catch { return false; } };
  assert.ok(isAlive());
  end();
  await until(async () => isAlive(), (alive) => !alive, "the end of caffeinate");
});

test("a computer that can't be kept awake does no harm", async () => {
  createComputer({ platform: "darwin", env: { PATH: "/nowhere" } }).keepAwake()();
  const { dir, computer } = computerWith({ caffeinate: `touch "$(dirname "$0")/called"` }, "linux");
  computer.keepAwake()();
  await new Promise((done) => setTimeout(done, 100));
  assert.equal(existsSync(join(dir, "called")), false);
});
