import type { Description, Task, Toolchain } from "@maket/contracts";

/** What shows in a command that it needs a toolchain, as a word of its own. */
const WORDS: [Toolchain, RegExp][] = [
  ["swift", /(?<![\w-])swift\s+(test|build|run)(?![\w-])/],
  ["simulator", /(?<![\w-])xcodebuild(?![\w-])/],
];

/** The toolchains that these commands need. They decide what the sandbox of an agent allows. */
export const toolchainsOf = (commands: (string | null)[]): Toolchain[] =>
  WORDS.filter(([, word]) => commands.some((command) => command !== null && word.test(command))).map(([toolchain]) => toolchain);

/** The commands that the agent of a task can have to run. An end-to-end task uses every part. */
export const commandsFor = (task: Task, d: Description): (string | null)[] =>
  (task.part === null ? [d.system.endToEnd, ...d.parts] : d.parts.filter((p) => p.id === task.part))
    .flatMap((target) => (target === null ? [] : [target.commands.test, target.commands.check]));
