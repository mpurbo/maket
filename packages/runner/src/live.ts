import type { Effect, LiveWork } from "@maket/contracts";

/** How many reports are kept for each agent. */
const MAX_REPORTS = 10;

/** What runs now. It is kept in memory only: after a restart it begins again, and nothing of it is in the log. */
export type Live = { begin(e: Effect, at: string): void; report(id: string, text: string, at: string): void; end(id: string): void; all(): LiveWork[] };

export const createLive = (onChange: () => void): Live => {
  const works = new Map<string, LiveWork>();
  return {
    begin: (effect, at) => {
      works.set(effect.id, { effect, since: at, reports: [] });
      onChange();
    },
    report: (id, text, at) => {
      const work = works.get(id);
      if (work === undefined) return;
      works.set(id, { ...work, reports: [...work.reports, { at, text }].slice(-MAX_REPORTS) });
      onChange();
    },
    end: (id) => {
      if (works.delete(id)) onChange();
    },
    all: () => [...works.values()],
  };
};
