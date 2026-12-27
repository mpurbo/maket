import type { Effect } from "@maket/contracts";
import { withoutRepeat } from "./state.ts";
import type { Held, State } from "./state.ts";

/** The next id for a step that is carried out again. Within a request, no id is used twice. */
export const repeated = (s: State, id: string): string => `${withoutRepeat(id)}:r${s.repeats + 1}`;

/** The start of a held session. It continues where it stopped, or begins again when it can't be continued. */
export const continued = (s: State, h: Held): Effect => {
  const { resume, ...request } = h.request;
  if (h.isNew) return h.request;
  // What was missing stays the reason, because the agent may not have read it yet.
  return { ...request, id: repeated(s, request.id), ...(h.session === null ? {} : { resume: { session: h.session, because: resume?.because ?? "interrupted" } }) };
};
