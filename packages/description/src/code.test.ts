import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description, Files } from "@maket/contracts";
import { compareWithCode, parseDescription, rulesFor } from "@maket/description";
import { notesFiles } from "./fixture.ts";

const described = (changed: Files = {}): Description => {
  const r = parseDescription({ ...notesFiles, ...changed });
  assert.ok(r.ok, JSON.stringify(r));
  return r.value;
};
const withLine = (path: string, before: string, line: string): Files => ({ [path]: notesFiles[path]!.replace(before, `${line}\n${before}`) });
const scan = { imports: [{ file: "cli/src/main.ts", from: "cli", to: "service" }], notChecked: [] };

test("an import that the part's page does not list is one problem that names the file", () => {
  assert.deepEqual(compareWithCode(described(), scan), [
    { where: "cli/src/main.ts", what: "cli imports from service, but its page does not list service under uses" },
  ]);
});

test("an import that the part's page lists is no problem", () => {
  assert.deepEqual(compareWithCode(described(withLine("parts/cli/part.md", "commands:", "uses: [service]")), scan), []);
});

test("a rule reaches every task below the page that states it, and no other", () => {
  const rule = (id: string) => `rules: [{ id: ${id}, text: "The rule ${id}." }]`;
  const d = described({
    ...withLine("features/notes/feature.md", "title:", rule("feature")),
    ...withLine("features/notes/add.md", "title:", rule("page")),
    ...withLine("features/notes/list.md", "title:", rule("other-page")),
    ...withLine("parts/service/part.md", "title:", rule("part")),
    ...withLine("parts/cli/part.md", "title:", rule("other-part")),
    "parts/service/store/part.md": withLine("parts/service/part.md", "title:", rule("inner"))["parts/service/part.md"]!,
  });
  const ids = (part: string | null, behaviours: string[]) => rulesFor(d, { part, behaviours }).map((r) => r.id);
  assert.deepEqual(ids("store", ["notes.add/1", "notes.add/2"]), ["no-direct-access", "feature", "page", "part", "inner"]);
  assert.deepEqual(ids(null, ["notes.list/1"]), ["no-direct-access", "feature", "other-page"]);
});

test("the rule of the system reaches a task of the command line tool", () => {
  assert.ok(rulesFor(described(), { part: "cli", behaviours: ["notes.add/3"] }).some((r) => r.id === "no-direct-access"));
});
