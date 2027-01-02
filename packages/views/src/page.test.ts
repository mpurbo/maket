import assert from "node:assert/strict";
import { test } from "node:test";
import { PageViewSchema } from "@maket/contracts";
import type { Description, PageView } from "@maket/contracts";
import { approval, buildTask, contract, example, getProposal, inPhase, inputOf, part, proofsIn, proposalOf, snapshot, standIn, task, waitsFor } from "./fixture.ts";
import type { DashboardInput } from "./dashboard.ts";
import { pageView } from "./index.ts";

const all = proofsIn(example);
const input = inputOf({ main: example, shown: example, snapshot: snapshot({ change: null, proven: all, standIns: [standIn], notChecked: ["service"] }) });
type Kind = PageView["kind"];
const viewOf = <K extends Kind>(kind: K, id: string, i: DashboardInput = input): Extract<PageView, { kind: K }> => {
  const view = pageView(i, id);
  assert.ok(view !== null && view.kind === kind, `${id} is ${view?.kind}`);
  assert.deepEqual(PageViewSchema.parse(view), view);
  return view as Extract<PageView, { kind: K }>;
};
const textOf = (line: { text: string }[]): string => line.map((i) => i.text).join("");
const [cli, service] = [{ title: "Command line tool", to: "#/part/cli" }, { title: "Notes service", to: "#/part/service" }];
const add = { title: "Add a note", to: "#/feature/notes.add" };
const api = { title: "Notes API", to: "#/contract/notes-api", provider: service, users: [cli] };

test("a feature shows its behaviours, their parts and their status", () => {
  const view = viewOf("Feature", "feature:notes.add");
  assert.deepEqual([view.title, view.project, view.mark, view.file, view.status], ["Add a note", "Notes", null, "maket/description/features/notes/add.md", "Temporary solution"]);
  assert.deepEqual(view.behaviours.map((b) => [b.number, b.parts, b.status]), [
    ["1", [{ part: service, status: "Temporary solution" }], "Temporary solution"], ["2", [{ part: service, status: "Complete" }], "Complete"], ["3", [{ part: cli, status: "Complete" }], "Complete"], ["4", [], "Complete"],
  ]);
  assert.deepEqual(view.behaviours[2]!.text[0], { text: "notes add <text>", look: "code", to: null });
  assert.ok(view.behaviours.every((b) => b.feature.to === add.to && b.mark === null && b.before === null));
  assert.deepEqual([view.parent, view.contracts, view.temporary.map((t) => t.id), view.details, view.diagram], [{ title: "Notes", to: "#/feature/notes" }, [api], ["memory-store"], [], null]);
  assert.deepEqual(viewOf("Feature", "feature:notes.list").temporary, []);
});

test("a feature with detail pages has the status of everything below it, and names the pages", () => {
  const view = viewOf("Feature", "feature:notes");
  assert.deepEqual([view.status, view.behaviours, view.temporary.length], ["Temporary solution", [], 1]);
  assert.deepEqual(view.details, [{ ...add, parts: [cli, service], status: "Temporary solution" }, { title: "List all notes", to: "#/feature/notes.list", parts: [cli, service], status: "Complete" }]);
  assert.deepEqual(view.text, [{ kind: "paragraph", text: [{ text: "A person adds notes from the terminal and lists them later.", look: "plain", to: null }] }]);
  const alone = { ...example, features: [{ ...example.features[0]!, id: "alone", title: "Alone" }] };
  assert.equal(viewOf("Feature", "feature:alone", { ...input, main: alone, shown: alone }).status, null);
});

test("a contract shows what is sent and what is answered", () => {
  const view = viewOf("Contract", "contract:notes-api");
  assert.deepEqual(view.examples[0], { title: "Add", sends: 'POST /notes\n\n{\n  "text": "Buy milk"\n}', answers: '201\n\n{\n  "id": "1"\n}' });
  assert.deepEqual([view.examples[1]!.title, view.examples[2]!.sends], ["Add empty", "GET /notes"]);
  assert.deepEqual([view.provider, view.users, view.features.map((f) => f.title)], [service, [cli], ["Add a note", "List all notes"]]);
  assert.deepEqual([view.structure.boxes.length, JSON.parse(view.schema)], [2, example.contracts[0]!.schema]);
});

test("an example of another form is shown as it is, and nothing in it is lost", () => {
  const examples = [{ name: "event", value: { text: "x" } }, { name: "headers", value: { request: { method: "GET", path: "/", headers: { a: 1 } }, response: { status: 200, time: 5 } } }, { name: "words", value: { request: "ping", response: "pong" } }];
  const d = { ...example, contracts: [contract({ examples, producer: null })] };
  const view = viewOf("Contract", "contract:notes-api", { ...input, main: d, shown: d });
  assert.deepEqual(view.examples[0], { title: "Event", sends: null, answers: '{\n  "text": "x"\n}' });
  assert.deepEqual([JSON.parse(view.examples[1]!.sends!), JSON.parse(view.examples[1]!.answers)], [{ method: "GET", path: "/", headers: { a: 1 } }, { status: 200, time: 5 }]);
  assert.deepEqual([view.examples[2]!.sends, view.examples[2]!.answers, view.provider], ['"ping"', '"pong"', null]);
});

test("a part shows the behaviours of all features that it builds, each with its feature", () => {
  const view = viewOf("Part", "part:service");
  assert.deepEqual(view.behaviours.map((b) => [b.feature.title, b.status]), [["Add a note", "Temporary solution"], ["Add a note", "Complete"], ["List all notes", "Complete"]]);
  assert.deepEqual([view.status, view.words, view.stack, view.paths, view.modules, view.parent], ["Temporary solution", "Temporary solution", "TypeScript on Node 22", ["service/**"], null, null]);
  assert.deepEqual([view.contracts, viewOf("Part", "part:cli").contracts], [[api], [api]]);
});

test("a part says whether its imports are checked", () => {
  const imports = (id: string, notChecked: string[] | null) => viewOf("Part", id, { ...input, snapshot: { ...input.snapshot, notChecked } }).imports;
  assert.equal(imports("part:cli", ["service"]), "Its imports are checked.");
  assert.equal(imports("part:service", ["service"]), "Its imports are not checked, because it has no code that Maket can read.");
  assert.equal(imports("part:cli", null), "Maket checks its imports when a task is merged.");
  const waiting = { ...input, main: { ...example, parts: [example.parts[1]!] }, snapshot: waitsFor([approval], [], { notChecked: [] }) };
  assert.equal(viewOf("Part", "part:cli", waiting).imports, "Maket checks its imports when a task is merged.");
});

test("a module has its own behaviours and status, and its part shows both", () => {
  const d: Description = {
    ...example, parts: [part("backend"), { ...part("service", "backend"), uses: ["store"] }, part("store", "backend"), part("cli")],
    features: example.features.map((f) => ({ ...f, behaviours: f.behaviours.map((b) => (b.id === "notes.list/1" ? { ...b, parts: ["store"] } : b)) })),
  };
  const i = { ...input, main: d, shown: d, snapshot: { ...input.snapshot, proven: proofsIn(d) } };
  const [backend, store] = [viewOf("Part", "part:backend", i), viewOf("Part", "part:store", i)];
  assert.deepEqual([backend.behaviours.length, backend.status, backend.modules?.boxes.length, backend.modules?.lines.length, backend.contracts.length], [3, "Temporary solution", 2, 1, 1]);
  assert.deepEqual([store.behaviours.length, store.status, store.parent, store.modules, store.file], [1, "Complete", { title: "The backend", to: "#/part/backend" }, null, "maket/description/parts/backend/store/part.md"]);
  assert.equal(viewOf("Feature", "feature:notes.list", i).behaviours[0]!.parts[0]!.part.title, "The store");
});

test("the steps of a page are drawn, with the names of its parts", () => {
  const steps = { ...getProposal, list: [{ id: "a", from: "You", to: "cli", text: "You run it." }] };
  const d = { ...example, features: example.features.map((f) => (f.id === "notes.add" ? { ...f, steps } : f)), contracts: [{ ...example.contracts[0]!, steps: buildTask }] };
  const i = { ...input, main: d, shown: d };
  const { diagram } = viewOf("Feature", "feature:notes.add", i);
  assert.ok(diagram?.kind === "sequence");
  assert.deepEqual(diagram.lanes.map((l) => l.title), ["You", "Command line tool"]);
  assert.equal(viewOf("Contract", "contract:notes-api", i).diagram?.kind, "flow");
});

const [notesPage, addPage, listPage] = example.features;
const proposed: Description = {
  ...example, contracts: [], parts: [...example.parts, part("docs")],
  features: [notesPage!, {
    ...addPage!, contracts: [], steps: getProposal,
    behaviours: [{ ...addPage!.behaviours[0]!, text: "Better." }, ...addPage!.behaviours.slice(1, 3), { id: "notes.add/5", parts: ["docs"], text: "It is new." }],
  }],
};
const waiting: DashboardInput = { ...input, shown: proposed, required: ["notes.add/1", "notes.add/5"], snapshot: waitsFor([approval], [{ kind: "contract-removed", id: "notes-api", breaks: true }], { proven: all }) };

test("while a proposal waits, the page shows the proposal and what changes", () => {
  const view = viewOf("Feature", "feature:notes.add", waiting);
  assert.deepEqual([view.mark, view.diagram?.kind], ["Changed", "sequence"]);
  assert.deepEqual(view.behaviours.map((b) => [textOf(b.text).slice(0, 12), b.mark, b.before === null ? null : textOf(b.before).slice(0, 12)]), [
    ["Better.", "Changed", "If the text "], ["If the text ", null, null], ["notes add <t", null, null], ["It is new.", "New", null], ["A note added", "Removed", null],
  ]);
  assert.deepEqual([viewOf("Part", "part:docs", waiting).mark, viewOf("Part", "part:docs", waiting).behaviours.map((b) => b.mark)], ["New", [null]]);
  // The part did not change itself, but what it does did.
  assert.deepEqual([viewOf("Part", "part:service", waiting).mark, viewOf("Part", "part:service", waiting).behaviours.map((b) => b.mark)], [null, ["Changed", null, "Removed"]]);
  assert.equal(viewOf("Feature", "feature:notes", waiting).mark, null);
});

test("a page that the proposal removes is shown as it is in main", () => {
  const list = viewOf("Feature", "feature:notes.list", waiting);
  assert.deepEqual([list.mark, list.title, list.behaviours.length, list.behaviours[0]!.mark, list.status], ["Removed", listPage!.title, 2, null, "Complete"]);
  const removed = viewOf("Contract", "contract:notes-api", waiting);
  assert.deepEqual([removed.mark, removed.provider, removed.structure.boxes.length], ["Removed", service, 2]);
  // Without a proposal that waits, only what is shown has a page.
  assert.equal(pageView({ ...waiting, snapshot: snapshot() }, "feature:notes.list"), null);
});

test("a proposal that does not wait has its marks too, and each page says what it shows", () => {
  const noticesOf = (s: DashboardInput["snapshot"]) => ["feature:notes.add", "part:docs", "feature:notes.list", "feature:notes"].map((id) => {
    const view = pageView({ ...waiting, snapshot: s }, id);
    return [view?.mark, view?.notice];
  });
  const expected = (version: string) => [
    ["Changed", `This page shows ${version}. The version of the main branch is different.`],
    ["New", `This page is new in ${version}.`],
    ["Removed", `This page shows the version of the main branch. It is removed in ${version}.`],
    [null, null],
  ];
  const during = (step: "reading" | "rewriting" | "ready", round = 1) => noticesOf(inPhase("shaping", { round, proposal: proposalOf({ step }) }));
  assert.deepEqual(during("reading"), expected("proposal 1, which is not ready yet"));
  assert.deepEqual(during("rewriting"), expected("proposal 1, which is not ready yet"));
  assert.deepEqual(during("ready", 2), expected("proposal 1, which will be replaced"));
  assert.deepEqual(during("ready"), expected("proposal 1, which Maket saves now"));
  assert.deepEqual(noticesOf(waiting.snapshot), expected("proposal 1, which waits for your decision"));
});

test("the overview shows its text, its rules and the decisions", () => {
  const d = { ...example, decisions: [{ id: "0001-x", title: "One service", body: "It is **simple**." }] };
  const view = viewOf("Overview", "overview", { ...input, main: d, shown: d });
  assert.deepEqual([view.title, view.file], ["Notes", "maket/description/system.md"]);
  assert.deepEqual(view.text.map((b) => (b.kind === "paragraph" ? textOf(b.text) : b.kind)), ["Save short notes and list them from the terminal.", "A service keeps the notes. A command line tool sends requests to it."]);
  assert.deepEqual(view.rules.map(textOf), [example.system.rules[0]!.text]);
  assert.deepEqual([view.features.map((f) => f.title), view.parts, view.contracts], [["Add a note", "List all notes"], [cli, service], [api]]);
  assert.deepEqual([view.decisions[0]!.title, view.decisions[0]!.text[0]!.kind], ["One service", "paragraph"]);
});

test("a wrong id has no page", () => {
  for (const id of ["feature:nothing", "x", "part:", "feature:__proto__", "", "overview:x", "Feature:notes", "toString"]) assert.equal(pageView(input, id), null, id);
  assert.equal(pageView({ ...input, problems: ["system.md: The title is missing"] }, "overview"), null);
});

/** The example of the mock-up: two apps that must do the same, and a service. */
const plots: Description = {
  ...example, contracts: [], parts: [part("ios"), part("android"), part("service")].map((p, i) => ({ ...p, title: ["iOS app", "Android app", "Service"][i]! })),
  features: [{ ...addPage!, id: "plots", title: "Requests for plots", parent: null, contracts: [], behaviours: [
    { id: "plots/1", parts: ["ios", "android"], text: "The app shows that the garden has received the request." },
    { id: "plots/2", parts: ["ios", "android"], text: "“Ask for this plot” is grey until the person chooses a plot." },
    { id: "plots/3", parts: ["service"], text: "The service refuses a second request of the same person for the same plot." },
  ] }],
};
const plotsInput: DashboardInput = { ...input, main: plots, shown: plots, required: ["plots/1", "plots/2", "plots/3"], snapshot: snapshot({
  proven: ["plots/1@ios", "plots/2@ios", "plots/3@service"], tasks: [task("first", ["plots/1"], "waiting", "android"), task("second", ["plots/2"], "building", "android")],
}) };

test("a behaviour of two parts stands on the page once, with a status for each part", () => {
  const view = viewOf("Feature", "feature:plots", plotsInput);
  const in_ = (title: string, id: string, status: string) => ({ part: { title, to: `#/part/${id}` }, status });
  assert.equal(view.status, "Building");
  assert.deepEqual(view.behaviours.map((b) => [b.number, b.status, b.parts]), [
    ["1", "Building", [in_("iOS app", "ios", "Complete"), in_("Android app", "android", "Planned")]],
    ["2", "Building", [in_("iOS app", "ios", "Complete"), in_("Android app", "android", "Building")]],
    ["3", "Complete", [in_("Service", "service", "Complete")]],
  ]);
});

test("the page of a part shows the status of a behaviour in this part", () => {
  const rows = (id: string) => viewOf("Part", `part:${id}`, plotsInput).behaviours.map((b) => [b.number, b.status, b.parts.map((p) => p.part.title)]);
  assert.deepEqual(rows("ios"), [["1", "Complete", ["iOS app"]], ["2", "Complete", ["iOS app"]]]);
  assert.deepEqual(rows("android"), [["1", "Planned", ["Android app"]], ["2", "Building", ["Android app"]]]);
});

test("a page shows a temporary solution that counts only in one part of a behaviour", () => {
  const i = { ...plotsInput, snapshot: snapshot({ proven: proofsIn(plots), standIns: [{ ...standIn, behaviours: ["plots/1@android"] }] }) };
  const view = viewOf("Feature", "feature:plots", i);
  assert.deepEqual([view.status, view.temporary.map((t) => t.parts), view.behaviours[0]!.parts.map((p) => p.status)], ["Temporary solution", [["Android app"]], ["Complete", "Temporary solution"]]);
});
