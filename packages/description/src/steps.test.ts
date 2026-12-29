import assert from "node:assert/strict";
import { test } from "node:test";
import type { FlowStep, SequenceStep, Steps } from "@maket/contracts";
import { checkSteps } from "@maket/description";

const sequence = (...list: SequenceStep[]): Steps => ({ diagram: "sequence", outside: ["You"], list });
const flow = (...list: FlowStep[]): Steps => ({ diagram: "flow", list });
const send = { id: "send", from: "You", to: "cli", text: "You run the command." };
const done = { id: "done", end: "complete", text: "The note is saved." } as const;

const rows: [string, Steps, string[]][] = [
  ["a sequence that can be drawn", sequence(send, { id: "again", back: "send", text: "It starts again." }), []],
  ["a step that acts alone", sequence({ ...send, to: "You" }), []],
  ["a name that does not exist", sequence({ ...send, to: "clii" }), ["The step send names clii, which is neither a part nor a name under outside."]],
  ["an arrow without an end", sequence({ id: "send", from: "You", text: "You run it." }), ["The step send needs from and to, or only back."]],
  ["an arrow that also goes back", sequence(send, { ...send, id: "again", back: "send" }), ["The step again needs from and to, or only back."]],
  ["back to a later step", sequence({ id: "again", back: "send", text: "Again." }, send), ["The step again goes back to send, which is not an earlier step with an arrow."]],
  ["back to a step without an arrow", sequence(send, { id: "again", back: "send", text: "Again." }, { id: "more", back: "again", text: "Once more." }),
    ["The step more goes back to again, which is not an earlier step with an arrow."]],
  ["an id that is used twice", sequence(send, send), ["Two steps have the id send."]],
  ["a flow that can be drawn", flow({ id: "ask", text: "Is the text empty?", yes: "bad", no: "done" }, done, { id: "bad", end: "failed", text: "Nothing is saved." }), []],
  ["a flow that goes back", flow({ id: "a", text: "Start" }, { id: "b", text: "Ready?", yes: "done", no: "a" }, done), []],
  ["a way that leads nowhere", flow({ id: "a", text: "Start", next: "b" }, done), ["The step a leads to b, which does not exist.", "No step leads to done."]],
  ["steps that lead only to each other", flow({ id: "a", text: "Start", next: "done" }, { id: "b", text: "B" }, { id: "c", text: "C", next: "b" }, done), ["No way from the first step leads to b.", "No way from the first step leads to c."]],
  ["yes without no", flow({ id: "a", text: "Ready?", yes: "done" }, done), ["The step a has yes but not no."]],
  ["next beside no", flow({ id: "a", text: "Ready?", no: "done", next: "done" }, done), ["The step a is a question, so it has yes and no, and not next."]],
  ["an end that goes on", flow({ id: "a", text: "Start" }, { ...done, next: "a" }), ["The step done is an end, so nothing follows it."]],
  ["no end", flow({ id: "a", text: "Start" }), ["Nothing follows the step a. Give it an end, or say what is next."]],
  ["a text that does not fit", flow({ id: "a", text: "x".repeat(91) }, done), ["The text of the step a has 91 characters. A box has space for 90."]],
  ["an empty list", flow(), ["There are no steps."]],
];
for (const [name, steps, reasons] of rows) test(name, () => assert.deepEqual(checkSteps(steps, ["cli"]), reasons));
