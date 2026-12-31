import type { Checks } from "@maket/contracts";

/**
 * Runs the commands of the project one after the other, for all tasks and merges. They may use the same port, file or database.
 * A waiting command has not started, so it does not use its time limit.
 */
export const inTurns = (checks: Checks): Checks => {
  let last: Promise<unknown> = Promise.resolve();
  let isStopped = false;
  const inTurn = <T>(job: () => Promise<T>): Promise<T> => {
    const done = last.then(() => {
      if (isStopped) throw new Error("Maket is stopping, so no check starts.");
      return job();
    });
    last = done.catch(() => {});
    return done;
  };
  return {
    run: (input) => inTurn(() => checks.run(input)),
    tests: (input) => inTurn(() => checks.tests(input)),
    // All steps in one turn, because the next step needs what the last one started.
    follow: (input) => inTurn(() => checks.follow(input)),
    stopAll: () => {
      isStopped = true;
      return checks.stopAll();
    },
  };
};
