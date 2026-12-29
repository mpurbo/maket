import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { OLD_WORDS } from "./project.ts";

const ROOT = join(import.meta.dirname, "../../..");

const filesIn = (folder: string): string[] =>
  readdirSync(join(ROOT, folder), { recursive: true, encoding: "utf8" }).map((file) => join(folder, file));

/** What a person reads in a page: no header, and no names between backticks. */
const prose = (page: string): string => page.replace(/^---\n.*?\n---\n/s, "").replace(/```.*?```/gs, "").replace(/`[^`\n]*`/g, "");

test("the texts for people use the terms", () => {
  const pages = ["README.md", "docs/terms.md", ...filesIn("maket/description").filter((file) => file.endsWith(".md"))];
  // In these files, text between backticks is shown too. One field of the API has a name of the log, which nobody sees.
  const dashboard = filesIn("packages/web/public").filter((file) => /\.(html|js|css|svg)$/.test(file));
  assert.ok(pages.length > 20 && dashboard.length >= 4);

  const read = (file: string): string => readFileSync(join(ROOT, file), "utf8");
  // The column "Replaces" of the table of terms names the old words.
  const texts = [...pages.map((file) => [file, prose(read(file)).replace(/^(\|.*\|)[^|\n]*\|$/gm, file === "docs/terms.md" ? "$1" : "$&")]), ...dashboard.map((file) => [file, read(file).replaceAll("tokensByRole.shape", "")])];
  const found = texts.flatMap(([file, text]) => text!.split("\n").flatMap((line) => {
    const old = OLD_WORDS.exec(line);
    return old === null ? [] : [`${file}: "${old[0]}" in: ${line.trim()}`];
  }));
  assert.deepEqual(found, []);
});

test("each part has a title that is not an old word", () => {
  const titles = filesIn("maket/description").filter((file) => file.endsWith("part.md"))
    .map((file) => /^title: (.*)$/m.exec(readFileSync(join(ROOT, file), "utf8"))![1]!);
  assert.deepEqual(titles.filter((title) => OLD_WORDS.test(title)), []);
  assert.ok(titles.includes("Simulated agent") && titles.includes("Build Dashboard"));
});
