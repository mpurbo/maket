import { checkGuide, guideSteps } from "@maket/description";
import type { Description, Followed, GuideResult, Problem, StandIn } from "@maket/contracts";
import type { Shell } from "./effects.ts";
import { notesSection, paragraphs } from "./prompts.ts";

/** One line for each temporary solution. */
const temporaryOf = (s: StandIn): string => [s.title ?? `Used instead of ${s.insteadOf}`, ...(s.effect === undefined ? [] : [`Effect: ${s.effect}`]), `To replace it: ${s.todo}`].map((t) => t.trim().replace(/\.$/, "")).join(". ");

/** What the agent receives that writes the guide. `notes` says why each earlier attempt failed. The text comes from the experiment in docs/experiments/guide.md. */
export const guidePrompt = ({ description: { system, guide }, standIns, notes }: { description: Description; standIns: StandIn[]; notes: string[] }): string => paragraphs(
  "All tasks of this product are built and tested. Write the guide for a person who has never seen it, and who has a clean copy of the project. Read the code, and do not guess.",
  `- \`start\`: everything from the clean copy to the running product, also the installation of packages.
- \`test\`: how the person sees that it works, with a real example.
- \`stop\`: how to end it.`,
  "Each command runs in the folder of the project, in a new shell, on one line, and must work without an answer from the keyboard. `expect` is a short text that the command prints each time, without a time, a path or a random number. Set `stays` for a command that keeps running. Set `person` only when a person must do the step, such as pressing Ctrl+C or typing a password. A program runs every other step after you, in this order.",
  "The product can keep data outside this folder, for example in the home folder. This data stays there after each run. So `expect` must also be right when the product already has data, and no step may delete or change data that the guide did not make. When the product lets a person choose the place of its data, choose a place inside this folder in the steps.",
  ...(guide === undefined ? [] : ["The guide of an earlier request is in maket/description/guide/guide.md. Keep what is still right, and correct what this request has changed."]),
  `## The overview\n\n${[`# ${system.title}`, system.purpose, system.body.trim()].filter((t) => t !== "").join("\n\n")}\n\nThe other pages of the description are in maket/description.`,
  notesSection("Temporary solutions in use", standIns.map(temporaryOf)),
  notesSection("Why earlier attempts failed", notes),
);

/** How much a person and the next agent read of what a command printed. The last lines say most. */
const MAX_PRINTED = 2000;

const printed = (output: string): string => {
  const text = output.trim().slice(-MAX_PRINTED);
  return text === "" ? "It printed nothing." : `It printed:\n${text}`;
};

type Failed = Extract<Followed, { ok: false }>;
const WHY: Record<Exclude<Failed["why"], "other text">, string> = { ended: "ended, but it must keep running", failed: "ended with an error", late: "was not ready in time" };

/** Follows a guide on a clean copy of the project, as a person would. `failed` names the step as the page numbers it. */
export const checkOnCopy = async (s: Pick<Shell, "ports" | "limits">, g: GuideResult): Promise<{ problems: Problem[]; failed?: { step: number; saw: string } }> => {
  const written = checkGuide(g);
  if (written.length > 0) {
    const [first] = written;
    const step = /step (\d+)$/.exec(first!.where)?.[1];
    return { problems: written, ...(step === undefined ? {} : { failed: { step: Number(step), saw: first!.what } }) };
  }
  const steps = guideSteps(g).filter((x) => x.person !== true);
  const { dir } = await s.ports.workspace.cleanCopy();
  const followed = await s.ports.checks.follow({ dir, timeLimitMs: s.limits.commandMs, steps: steps.map((x) => ({ run: x.run!, expect: x.expect ?? null, stays: x.stays === true })) });
  if (followed.ok) return { problems: [] };
  const { number, run, expect } = steps[followed.index]!;
  const { why, output } = followed;
  const isOther = why === "other text";
  return {
    problems: [{ where: `guide, step ${number}`, what: `\`${run}\` ${isOther ? `did not print "${expect}"` : WHY[why]}. ${printed(output)}` }],
    // The text that the guide promises stands beside this.
    failed: { step: number, saw: !isOther ? `The command ${WHY[why]}. ${printed(output)}` : output.trim() === "" ? "The command printed nothing." : output.trim().slice(-MAX_PRINTED) },
  };
};
