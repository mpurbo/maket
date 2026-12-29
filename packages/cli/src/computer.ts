import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import type { Computer } from "@maket/contracts";
import type { Env } from "./config.ts";

type Power = Awaited<ReturnType<Computer["power"]>>;

/** What is said when nothing is known. Maket then works as on a computer without a battery. */
const ON_POWER: Power = { percent: null, isOnPower: true };
const LIMIT_MS = 10_000;

/** Reads the output of `pmset -g batt`. */
export const readBattery = (pmset: string): Power => {
  const percent = /(\d+)%/.exec(pmset)?.[1];
  return { percent: percent === undefined ? null : Number(percent), isOnPower: !/drawing from '(Battery|UPS) Power'/.test(pmset) };
};

/** This computer. Only macOS has the programs that are used here. */
export const createComputer = ({ env, platform = process.platform }: { env: Env; platform?: NodeJS.Platform }): Computer => ({
  power: async () => {
    if (platform !== "darwin") return ON_POWER;
    return promisify(execFile)("pmset", ["-g", "batt"], { env, timeout: LIMIT_MS }).then(({ stdout }) => readBattery(stdout), () => ON_POWER);
  },
  keepAwake: () => {
    if (platform !== "darwin") return () => {};
    // With -s the computer stays awake only while it has power. With -w this ends with Maket, also after a crash.
    const child = spawn("caffeinate", ["-s", "-w", String(process.pid)], { env, stdio: "ignore" });
    child.on("error", () => {});
    child.unref();
    // Without a process id it never started. On macOS, `kill` of Node.js 22 then stops the process group of Maket itself.
    return () => { if (child.pid !== undefined) child.kill(); };
  },
});
