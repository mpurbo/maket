/** Counts the time in which the computer was awake. */
export type Awake = { wait(ms: number, signal: AbortSignal): Promise<void>; stop(): void };

type Waiter = { left: number; done(): void };

/**
 * Counts only time in which the computer was awake. It looks at the clock every `tickMs`.
 * A step above `gapMs` was sleep, and counts as one tick.
 */
export const createAwake = ({ now, tickMs = 1000, gapMs = 30_000, onSleep }: {
  now(): number; tickMs?: number; gapMs?: number; onSleep(from: number, until: number): void;
}): Awake => {
  const waiters = new Set<Waiter>();
  let last = now();

  const tick = (): void => {
    const [from, until] = [last, now()];
    last = until;
    const isSleep = until - from > gapMs;
    // A clock that was set back gives a step below 0.
    const passed = isSleep ? tickMs : Math.max(0, until - from);
    for (const waiter of waiters) {
      waiter.left -= passed;
      if (waiter.left <= 0) waiter.done();
    }
    if (isSleep) onSleep(from, until);
  };

  // Only a wait keeps the process alive.
  const timer = setInterval(tick, tickMs).unref();

  return {
    wait: (ms, signal) => new Promise((resolve, reject) => {
      if (signal.aborted) return reject(new DOMException("The wait was ended.", "AbortError"));
      const leave = (): void => {
        waiters.delete(waiter);
        signal.removeEventListener("abort", abort);
        if (waiters.size === 0) timer.unref();
      };
      const abort = (): void => { leave(); reject(new DOMException("The wait was ended.", "AbortError")); };
      const waiter: Waiter = { left: ms, done: () => { leave(); resolve(); } };
      signal.addEventListener("abort", abort, { once: true });
      waiters.add(waiter);
      timer.ref();
    }),
    stop: () => clearInterval(timer),
  };
};
