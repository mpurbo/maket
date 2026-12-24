import { mkdir, open, readFile } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import { dirname } from "node:path";
import { EventSchema } from "@maket/contracts";
import type { Event, Store } from "@maket/contracts";

const NEWLINE = 10;

const isMissing = (e: unknown): boolean => e instanceof Error && "code" in e && e.code === "ENOENT";

const readOrEmpty = async (file: string): Promise<string> => {
  try {
    return await readFile(file, "utf8");
  } catch (e) {
    if (isMissing(e)) return "";
    throw e;
  }
};

/** How many bytes the complete lines have. A crash can leave an incomplete line after them. */
const completeSize = async (handle: FileHandle): Promise<number> => {
  const { size } = await handle.stat();
  const chunk = Buffer.alloc(64 * 1024);
  for (let end = size; end > 0; ) {
    const start = Math.max(0, end - chunk.length);
    const { bytesRead } = await handle.read(chunk, 0, end - start, start);
    const newline = chunk.subarray(0, bytesRead).lastIndexOf(NEWLINE);
    if (newline >= 0) return start + newline + 1;
    end = start;
  }
  return 0;
};

const parseLine = (file: string, line: string, index: number): Event => {
  const refuse = (why: string): never => {
    throw new Error(`The log ${file} can't be read, because line ${index + 1} is not a valid event: ${why}`);
  };
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch (e) {
    return refuse((e as Error).message);
  }
  const parsed = EventSchema.safeParse(value);
  return parsed.success ? parsed.data : refuse(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
};

/** An append-only log with one JSON event per line. A line is complete when it ends with a newline. */
export const createFileStore = (file: string): Store => ({
  append: async (events) => {
    if (events.length === 0) return;
    await mkdir(dirname(file), { recursive: true });
    // "a+" creates the file when it is missing, and can read and shorten it.
    const handle = await open(file, "a+");
    try {
      const size = await completeSize(handle);
      await handle.truncate(size);
      try {
        await handle.appendFile(events.map((e) => `${JSON.stringify(e)}\n`).join(""));
        await handle.sync();
      } catch (e) {
        // For example a full disk. Without this, a part of the events would stay in the log.
        await handle.truncate(size);
        throw e;
      }
    } finally {
      await handle.close();
    }
  },
  read: async () => (await readOrEmpty(file)).split("\n").slice(0, -1).map((line, i) => parseLine(file, line, i)),
});
