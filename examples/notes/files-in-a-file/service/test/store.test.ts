import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createFileStore } from "../src/store.ts";

test("[notes.list/3] a new store on the same file lists the notes that were saved before", () => {
  const folder = mkdtempSync(join(tmpdir(), "notes-"));
  try {
    const file = join(folder, "notes.json");
    createFileStore(file).add("Buy milk");
    const restarted = createFileStore(file);
    assert.deepEqual(restarted.all(), [{ id: "1", text: "Buy milk" }]);
    assert.deepEqual(restarted.add("Call Ana"), { id: "2", text: "Call Ana" });
    assert.deepEqual(createFileStore(file).all().map((n) => n.text), ["Buy milk", "Call Ana"]);
    assert.deepEqual(readdirSync(folder), ["notes.json"]);
  } finally {
    rmSync(folder, { recursive: true });
  }
});
