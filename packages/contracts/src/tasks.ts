import { z } from "zod";
import { ProblemSchema } from "./description.ts";

/** How often a task, a proposal or a plan is tried. */
export const MAX_ATTEMPTS = 3;

/** The name of a proof. A behaviour is proven in one part, or end to end. */
export const proofOf = (id: string, part: string | null): string => (part === null ? id : `${id}@${part}`);

/** Whether one of the names means this proof. The id of a behaviour means its proofs in all parts. */
export const isNamed = (names: string[], proof: string): boolean => names.some((name) => proof === name || proof.startsWith(`${name}@`));

export const TaskSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  part: z.string().nullable(),
  behaviours: z.array(z.string()),
  paths: z.array(z.string()),
  needs: z.array(z.string()),
  steps: z.int(),
});
export type Task = z.infer<typeof TaskSchema>;

/** `behaviours` holds ids as the agent wrote them. In the state, a name from `proofOf` says that the solution is used only in this part. */
export const StandInSchema = z.strictObject({
  id: z.string(),
  behaviours: z.array(z.string()),
  insteadOf: z.string(),
  todo: z.string(),
  /** Two texts for the owner: what is used, and what it means. Logs of milestone 1 have none. */
  title: z.string().exactOptional(),
  effect: z.string().exactOptional(),
});
export type StandIn = z.infer<typeof StandInSchema>;

/** A package that a task added to a package.json. `file` is the path of that file. */
export const NewPackageSchema = z.strictObject({ name: z.string(), version: z.string(), file: z.string() });
export type NewPackage = z.infer<typeof NewPackageSchema>;

export const VerifyReportSchema = z.strictObject({ ok: z.boolean(), problems: z.array(ProblemSchema), proven: z.array(z.string()) });
export type VerifyReport = z.infer<typeof VerifyReportSchema>;
