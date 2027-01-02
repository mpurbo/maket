import assert from "node:assert/strict";
import { test } from "node:test";
import type { Description, StructuralChange } from "@maket/contracts";
import { approval, contract, decided, inPhase, notes, part, proofsIn, proposalOf, question, snapshot, waitsFor } from "./fixture.ts";
import { structure } from "./structure.ts";

const all = proofsIn(notes);
const boxOf = (s: ReturnType<typeof structure>, id: string) => {
  const box = s.boxes.find((b) => b.id === id);
  assert.ok(box !== undefined, `No box ${id} in ${s.boxes.map((b) => b.id).join(", ")}`);
  return box;
};
const now = (d: Description) => structure({ main: d, shown: d, required: [], snapshot: snapshot({ change: null, proven: all }) });

// The proposal adds the part docs, removes the part cli, and changes the contract and one behaviour of the service.
const proposed: Description = {
  ...notes,
  parts: [part("service"), part("docs")],
  contracts: [contract({ consumers: ["docs"], schema: { type: "object" } })],
  features: notes.features.map((f) => ({
    ...f, behaviours: f.behaviours.filter((b) => !b.parts.includes("cli")).map((b) => (b.id === "notes.list/1" ? { ...b, text: "It works better." } : b)),
  })),
};
const changes: StructuralChange[] = [
  { kind: "part-added", id: "docs", breaks: false }, { kind: "part-removed", id: "cli", breaks: true }, { kind: "contract-changed", id: "notes-api", breaks: true },
];

test("while an approval waits, the boxes and rows show what the proposal does", () => {
  const s = structure({ main: notes, shown: proposed, required: ["notes.list/1"], snapshot: waitsFor([approval], changes, { proven: all }) });
  assert.deepEqual([s.shows, s.title], ["changes", "Structure"]);
  assert.deepEqual(["docs", "cli", "service"].map((id) => [boxOf(s, id).kind, boxOf(s, id).words]), [["New", "New"], ["Removed", "Removed"], ["Changed", "Changed, 1 feature"]]);
  assert.deepEqual(boxOf(s, "service").rows.map((r) => [r.contract, r.title, r.mark]), [["notes-api", "Notes API", "Changed"]]);
  assert.deepEqual(boxOf(s, "service").features, [{ title: "Add a note", words: "No change" }, { title: "List all notes", words: "Changed" }]);
  assert.deepEqual(boxOf(s, "cli").features.map((f) => f.words), ["Removed", "Removed"]);
  assert.deepEqual(s.lines.map((l) => [l.user, l.provider, l.contract, l.mark]), [["docs", "service", "notes-api", "Changed"]]);
});

test("a removed part is not shown when the proposal is approved, and the boxes show a status", () => {
  const s = structure({
    main: notes, shown: proposed, required: ["notes.list/1"],
    snapshot: waitsFor([{ ...approval, answer: "approve" }], changes, { proven: all, decisions: [decided({ verdict: "approved" })] }),
  });
  assert.deepEqual([s.shows, s.boxes.map((b) => b.id)], ["status", ["service", "docs"]]);
  assert.deepEqual([boxOf(s, "service").words, boxOf(s, "service").rows[0]!.mark], ["Building, 1 of 2 features", null]);
});

test("without an earlier description everything is new, and a part says how many features it brings", () => {
  const added: StructuralChange[] = [{ kind: "part-added", id: "cli", breaks: false }, { kind: "part-added", id: "service", breaks: false }, { kind: "contract-added", id: "notes-api", breaks: false }];
  const s = structure({ main: null, shown: notes, required: all, snapshot: waitsFor([question, approval], added) });
  assert.deepEqual(s.boxes.map((b) => b.words), ["New, 2 features", "New, 2 features"]);
  assert.equal(boxOf(s, "service").rows[0]!.mark, "New");
});

test("a part changes with its page, with a part inside it and with a behaviour that is removed", () => {
  const nested: Description = { ...notes, parts: [part("cli"), part("service"), part("store", "service")] };
  const marks = (shown: Description): string[] => structure({ main: nested, shown, required: [], snapshot: waitsFor([approval]) }).boxes.map((b) => b.words);
  assert.deepEqual(marks(nested), ["No change", "No change"]);
  assert.deepEqual(marks({ ...nested, parts: [{ ...part("cli"), body: "New words" }, part("service"), part("store", "service")] }), ["Changed", "No change"]);
  assert.deepEqual(marks({ ...nested, parts: [part("cli"), part("service"), { ...part("store", "service"), stack: "Rust" }] }), ["No change", "Changed"]);
  assert.deepEqual(marks({ ...nested, parts: [part("cli"), part("service")] }), ["No change", "Changed"]);
  assert.deepEqual(marks({ ...nested, features: nested.features.map((f) => ({ ...f, behaviours: f.behaviours.filter((b) => b.id !== "notes.add/2") })) }), ["No change", "Changed, 1 feature"]);
  assert.deepEqual(marks({ ...nested, features: nested.features.filter((f) => f.id !== "notes.list") }), ["Changed", "Changed"]);
});

test("when only a question waits, the boxes show a status", () => {
  assert.equal(structure({ main: null, shown: notes, required: all, snapshot: waitsFor([question]) }).shows, "status");
});

test("while a later proposal is written, the title says that the structure will be replaced", () => {
  const s = structure({ main: null, shown: notes, required: all, snapshot: inPhase("shaping", { round: 2, proposal: proposalOf() }) });
  assert.equal(s.title, "Structure of proposal 1, which will be replaced");
});

test("while a proposal is read or rewritten, the title says that it is not ready", () => {
  for (const step of ["reading", "rewriting"] as const) {
    const s = structure({ main: null, shown: notes, required: all, snapshot: inPhase("shaping", { proposal: proposalOf({ step }) }) });
    assert.equal(s.title, "Structure of proposal 1, which is not ready yet");
  }
});

test("a contract without a producer and one without users each have an external box and one line", () => {
  const d: Description = { ...notes, contracts: [contract({ id: "clock", title: "Clock", producer: null }), contract({ id: "public", title: "Public API", consumers: [] })] };
  const s = now(d);
  assert.deepEqual(s.lines.map((l) => [l.user, l.provider, l.contract]), [["cli", "ext:clock", "clock"], ["ext:public", "service", "public"]]);
  const [clock, outside] = [boxOf(s, "ext:clock"), boxOf(s, "ext:public")];
  assert.deepEqual([clock.title, clock.isExternal, clock.kind, clock.words, clock.rows], ["Clock", true, "External system", "External system", []]);
  assert.deepEqual([outside.title, outside.words], ["External system", "External system"]);
  assert.ok(clock.x > boxOf(s, "cli").x && outside.x < boxOf(s, "service").x);
  assert.deepEqual([clock.provides, outside.uses], [[{ title: "Clock", to: ["The cli"] }], [{ title: "Public API", from: "The service" }]]);
  assert.match(JSON.stringify(clock.text), /Maket does not build or change it/);

  const added = structure({ main: notes, shown: d, required: [], snapshot: waitsFor([approval], [{ kind: "contract-added", id: "clock", breaks: false }]) });
  assert.deepEqual([boxOf(added, "ext:clock").kind, boxOf(added, "ext:clock").words, boxOf(added, "ext:public").words], ["New", "New external system", "External system"]);
});

test("parts inside a part are shown as that part, and a contract inside one part is not drawn", () => {
  const d: Description = {
    ...notes,
    parts: [part("cli"), part("backend"), part("service", "backend"), part("store", "service")],
    contracts: [contract(), contract({ id: "store-api", producer: "store", consumers: ["service"] }), contract({ id: "log", title: "Log", producer: "cli", consumers: ["service", "store"] })],
  };
  const s = now(d);
  assert.deepEqual(s.boxes.map((b) => [b.id, b.rows.map((r) => r.contract)]), [["cli", ["log"]], ["backend", ["notes-api"]]]);
  assert.deepEqual(s.lines.map((l) => [l.user, l.provider, l.contract]), [["cli", "backend", "notes-api"], ["backend", "cli", "log"]]);
  assert.deepEqual([boxOf(s, "cli").uses, boxOf(s, "cli").provides], [[{ title: "Notes API", from: "The backend" }], [{ title: "Log", to: ["The backend"] }]]);
});

test("the details of a part hold its text and its features with their status", () => {
  const s = now({ ...notes, parts: [part("cli"), { ...part("service"), body: "\nKeeps the notes.\n" }] });
  assert.deepEqual(boxOf(s, "service").text, [{ kind: "paragraph", text: [{ text: "Keeps the notes.", look: "plain", to: null }] }]);
  assert.deepEqual(boxOf(s, "service").features, [{ title: "Add a note", words: "Complete" }, { title: "List all notes", words: "Complete" }]);
});

test("a system without parts gives an empty diagram", () => {
  const s = structure({ main: null, shown: { ...notes, parts: [], contracts: [], features: [] }, required: [], snapshot: snapshot({ change: null }) });
  assert.deepEqual([s.width, s.height, s.boxes, s.lines], [0, 0, [], []]);
});

test("a single answer of milestone 1 does not hide what the proposal changes", () => {
  const s = structure({ main: null, shown: notes, required: all, snapshot: waitsFor([question, { ...approval, answer: "approve" }]) });
  assert.equal(s.shows, "changes");
});

test("a part that moves into another part is removed from the diagram's top level, and its old contract stays until the approval", () => {
  const moved: Description = { ...notes, parts: [part("service"), part("cli", "service")], contracts: [] };
  const removed: StructuralChange[] = [{ kind: "part-removed", id: "cli", breaks: true }, { kind: "contract-removed", id: "notes-api", breaks: true }];
  const s = structure({ main: notes, shown: moved, required: [], snapshot: waitsFor([approval], removed) });
  assert.deepEqual([boxOf(s, "cli").words, s.lines.map((l) => [l.user, l.provider, l.mark])], ["Removed", [["cli", "service", "Removed"]]]);
});

test("a name that leads nowhere is left out, and the rest is drawn", () => {
  // The description in main can be read, but nobody has checked it.
  const d: Description = {
    ...notes, parts: [part("cli"), part("service"), part("lost", "nowhere")],
    contracts: [contract({ consumers: ["cli", "unknown", "lost"] }), contract({ id: "a", producer: "unknown" }), contract({ id: "b", consumers: ["unknown"] })],
  };
  const s = now(d);
  assert.deepEqual([s.boxes.map((b) => b.id), s.lines.map((l) => [l.user, l.provider])], [["cli", "service"], [["cli", "service"]]]);
});

test("only one contract: its provider and its users", () => {
  const d: Description = {
    ...notes, parts: [...notes.parts, part("phone"), part("docs")],
    contracts: [contract(), contract({ id: "sync-api", title: "Sync API", consumers: ["phone"] }), contract({ id: "clock", title: "Clock", producer: null, consumers: ["service"], stability: "external" })],
  };
  const only = (id: string) => structure({ main: d, shown: d, required: [], snapshot: snapshot({ change: null, proven: all }), only: id });
  const one = only("notes-api");
  assert.deepEqual([one.boxes.map((b) => b.id), one.lines.map((l) => [l.user, l.provider])], [["cli", "service"], [["cli", "service"]]]);
  assert.deepEqual(boxOf(one, "service").rows.map((r) => r.contract), ["notes-api"]);
  assert.deepEqual(only("clock").boxes.map((b) => [b.id, b.isExternal]), [["service", false], ["ext:clock", true]]);
  assert.deepEqual(only("nothing").boxes, []);
});

test("[request.decide/9] the text of a part is formatted, and its links lead to pages", () => {
  const linked = { ...notes, parts: notes.parts.map((p) => (p.id === "cli" ? { ...p, body: "It uses the [service](../service/part.md) with `http`.\n" } : p)) };
  const box = structure({ main: null, shown: linked, required: [], snapshot: snapshot() }).boxes.find((b) => b.id === "cli")!;
  assert.deepEqual(box.text, [{ kind: "paragraph", text: [
    { text: "It uses the ", look: "plain", to: null }, { text: "service", look: "plain", to: "#/part/service" }, { text: " with ", look: "plain", to: null }, { text: "http", look: "code", to: null }, { text: ".", look: "plain", to: null },
  ] }]);
});

test("a part that gets a behaviour of another one is changed, and the other one is not", () => {
  const withParts = (...parts: string[]): Description => ({ ...notes, features: notes.features.map((f) => ({ ...f, behaviours: f.behaviours.map((b) => (b.id === "notes.add/1" ? { ...b, parts } : b)) })) });
  const s = structure({ main: notes, shown: withParts("service", "cli"), required: ["notes.add/1@cli"], snapshot: waitsFor([approval], [], { proven: all }) });
  assert.deepEqual([boxOf(s, "cli").kind, boxOf(s, "service").kind], ["Changed", "No change"]);
});
