import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { storeConformance } from "@maket/conformance";
import type { Event } from "@maket/contracts";
import { createFileStore } from "./index.ts";

const root = mkdtempSync(join(tmpdir(), "maket-store-"));
after(() => rmSync(root, { recursive: true, force: true }));

const newFile = async (): Promise<string> => join(await mkdtemp(join(root, "s-")), "runs", "events.jsonl");
const event = (seq: number): Event => ({ seq, at: "2026-12-24T10:00:00.000Z", cause: null, data: { kind: "viewer-looked", by: "owner" } });
const lines = (...events: Event[]): string => events.map((e) => `${JSON.stringify(e)}\n`).join("");

const fileWith = async (text: string): Promise<string> => {
  const file = join(await mkdtemp(join(root, "s-")), "events.jsonl");
  await writeFile(file, text);
  return file;
};

storeConformance(async () => createFileStore(await newFile()));

test("a second store on the same file continues", async () => {
  const file = await newFile();
  await createFileStore(file).append([event(1)]);
  await createFileStore(file).append([event(2)]);
  assert.deepEqual(await createFileStore(file).read(), [event(1), event(2)]);
});

test("an incomplete last line is ignored", async () => {
  const file = await fileWith(`${lines(event(1), event(2))}{"seq":3,`);
  assert.deepEqual(await createFileStore(file).read(), [event(1), event(2)]);
});

test("appending after an incomplete last line replaces that line", async () => {
  const file = await fileWith(`${lines(event(1), event(2))}{"seq":3,`);
  await createFileStore(file).append([event(3)]);
  assert.equal(await readFile(file, "utf8"), lines(event(1), event(2), event(3)));
});

test("a broken line is refused with its number", async () => {
  const file = await fileWith(`{"seq":1\n${lines(event(2), event(3))}`);
  await assert.rejects(createFileStore(file).read(), /line 1\b/);
});

test("a complete last line that does not match the schema is refused with its number", async () => {
  const file = await fileWith(`${lines(event(1))}{"seq":2}\n`);
  await assert.rejects(createFileStore(file).read(), /line 2\b/);
});
