import type { Description, StandIn } from "@maket/contracts";
import { notesSection, paragraphs } from "./prompts.ts";

/** One line for each temporary solution. */
const temporaryOf = (s: StandIn): string => [s.title ?? `Used instead of ${s.insteadOf}`, ...(s.effect === undefined ? [] : [`Effect: ${s.effect}`]), `To replace it: ${s.todo}`].map((t) => t.trim().replace(/\.$/, "")).join(". ");

/** What the agent receives that writes the guide. `notes` says why each earlier attempt failed. The text comes from the experiment in docs/experiments/guide.md. */
export const guidePrompt = ({ description: { system }, standIns, notes }: { description: Description; standIns: StandIn[]; notes: string[] }): string => paragraphs(
  "All tasks of this product are built and tested. Write the guide for a person who has never seen it, and who has a clean copy of the project. Read the code, and do not guess.",
  `- \`start\`: everything from the clean copy to the running product, also the installation of packages.
- \`test\`: how the person sees that it works, with a real example.
- \`stop\`: how to end it.`,
  "Each command runs in the folder of the project, in a new shell, on one line, and must work without an answer from the keyboard. `expect` is a short text that the command prints each time, without a time, a path or a random number. Set `stays` for a command that keeps running. Set `person` only when a person must do the step, such as pressing Ctrl+C or typing a password. A program runs every other step after you, in this order.",
  `## The overview\n\n${[`# ${system.title}`, system.purpose, system.body.trim()].filter((t) => t !== "").join("\n\n")}\n\nThe other pages of the description are in maket/description.`,
  notesSection("Temporary solutions in use", standIns.map(temporaryOf)),
  notesSection("Why earlier attempts failed", notes),
);
