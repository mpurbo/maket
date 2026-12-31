// The texts that need the clock or the numbers of this computer. The command status prints the same ones.

export const dollars = (usd) => usd.toFixed(2);

export const costText = ({ usd, limitUsd, isPlan }) => {
  const used = `Cost: about ${dollars(usd)}`;
  if (limitUsd !== null) return `${used} of ${dollars(limitUsd)} dollars`;
  return `${used} dollars${isPlan ? " at list prices, covered by your plan" : ""}`;
};

const count = (n, what) => `${n} ${what}${n === 1 ? "" : "s"}`;

const duration = (ms) => {
  const all = Math.floor(ms / 60_000);
  const [hours, minutes] = [Math.floor(all / 60), all % 60];
  if (all === 0) return "less than a minute";
  return [...(hours === 0 ? [] : [count(hours, "hour")]), ...(minutes === 0 ? [] : [count(minutes, "minute")])].join(" ");
};

export const timeText = ({ workedMs, stoodStillMs }) =>
  `Time: worked for ${duration(workedMs)}${stoodStillMs < 60_000 ? "" : `, stood still for ${duration(stoodStillMs)}`}`;

const NOT_KNOWN = "Not known yet";
const number = (n) => Math.round(n).toLocaleString("en-GB");
const time = (ms) => (ms === 0 ? "0 minutes" : ms < 60_000 ? "Less than a minute" : duration(ms));

/** The run health as rows: a name, a value, and a sentence that explains it. */
export const healthRows = (health) => {
  const row = (name, value, text) => ({ name, value, text });
  const tokens = (name, n, text) => row(`Tokens: ${name}`, number(n), text);
  const { mergedTasks, firstTime, tokensPerMergedTask, workedMsPerMergedTask, reviews } = health;
  return [
    row("Requests", number(health.requests), "The requests that Maket accepted, also one that is not complete."),
    row("Merged tasks", number(mergedTasks), "The tasks whose code was tested and merged."),
    row("Merged at the first attempt", mergedTasks === 0 ? NOT_KNOWN : `${number(firstTime)} of ${number(mergedTasks)}`, "The other merged tasks needed two or three attempts."),
    row("Tokens for each merged task", tokensPerMergedTask === null ? NOT_KNOWN : number(tokensPerMergedTask), "All tokens, also those for proposals, questions, plans, reviews and guides, divided by the merged tasks."),
    row("Time for each merged task", workedMsPerMergedTask === null ? NOT_KNOWN : time(workedMsPerMergedTask), "The time that Maket worked, divided by the merged tasks."),
    row("Maket worked", time(health.workedMs), "The time in which agents, tests or merges were running."),
    row("Maket stood still", time(health.stoodStillMs), "The time in which a request was open and nothing was running, for example while the computer was asleep."),
    row("Maket waited for you", time(health.waitingForOwnerMs), "The part of the time above in which only you could help."),
    tokens("Proposal", health.tokensByRole.shape, "The agents that write a proposal, also when they write it again."),
    tokens("Reader check", health.tokensByRole.read, "The agents that read the changed pages before you do."),
    tokens("Plan", health.tokensByRole.plan, "The agents that divide a request into tasks."),
    tokens("Build", health.tokensByRole.build, "The agents that write tests and code."),
    tokens("Review", health.tokensByRole.review, "The agents that review a task that another agent built."),
    tokens("Answers", health.tokensByRole.answer, "The agents that answer your questions about a proposal."),
    tokens("Guide", health.tokensByRole.guide, "The agents that write the guide for operating the product."),
    row("Reviews", number(reviews.all), "The reviews that gave a result. A task that touches a risk area gets two."),
    row("Reviews that refused a task", number(reviews.refused), "The task is then built again, with the findings of the review."),
  ];
};

/** The wait, and when its end is expected. An end that has passed is left out, because the next try comes soon. */
export const waitText = ({ text, until }, now = new Date()) => {
  if (until === null) return text;
  const end = new Date(until);
  if (!(end > now)) return text;
  const time = end.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const day = end.toDateString() === now.toDateString() ? "" : `on ${end.toLocaleDateString("en-GB", DAY)} `;
  return `${text} This is expected ${day}at ${time}.`;
};

const DAY = { day: "numeric", month: "long" };

/** When an entry of the conversation was written. The day stands only where it is another one than that of the entry before. */
export const whenText = (at, before) => {
  const [now, earlier] = [new Date(at), before === null ? null : new Date(before)];
  const time = now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return earlier?.toDateString() === now.toDateString() ? time : `${now.toLocaleDateString("en-GB", DAY)}, ${time}`;
};

export const signInText = (signIn) => (signIn === null || !signIn.isSoon ? null
  : `The sign-in of the agent ends on ${new Date(signIn.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Sign in again in the account where Maket runs.`);

/** What stands above the entries of the source document in an approval. The command status prints the same sentences. */
export const coverageText = ({ included, later, dropped, notRequired }) => {
  const others = later.length + dropped.length + notRequired.length;
  const all = included.length + others;
  return {
    title: `Your source document: ${included.length} of ${all} ${all === 1 ? "entry" : "entries"} ${included.length === 1 ? "is" : "are"} in this proposal`,
    hint: others === 0 ? null : others === 1
      ? "Read the other one before you approve. If it is in the wrong group, request changes."
      : `Read the other ${others} before you approve. If one is in the wrong group, request changes.`,
  };
};

/** What happened to the entries of the source document, in one line. */
export const coverageCounts = (rows) => {
  const of = (status) => rows.filter((r) => r.status === status).length;
  const [later, dropped, background] = [of("Later"), of("Dropped"), of("Not a requirement")];
  return `${[
    `${rows.length - later - dropped - background} in the description`, ...(later === 0 ? [] : [`${later} later`]), ...(dropped === 0 ? [] : [`${dropped} dropped`]),
    ...(background === 0 ? [] : [`${background} ${background === 1 ? "not a requirement" : "not requirements"}`]),
  ].join(", ")}.`;
};

/** How long ago a report came. The command status prints the same words. */
export const agoText = (ms) => {
  if (ms < 5000) return "just now";
  return ms < 60_000 ? `${Math.floor(ms / 1000)} seconds ago` : `${count(Math.floor(ms / 60_000), "minute")} ago`;
};

/** What stands at an agent that has reported nothing for 5 minutes, or null. */
export const silentText = (ms, limitMinutes) => (ms < 5 * 60_000 ? null
  : `No report for ${count(Math.floor(ms / 60_000), "minute")}. Maket stops an agent after ${count(limitMinutes, "minute")}.`);

/** How long something has run, as part of a sentence. */
export const workingText = (ms) => `working for ${duration(ms)}`;

/** The two extra answers. The run health shows the same words. */
export const SAYS = { "not-needed": "You didn't need to tell me", "should-have-told": "You should have told me" };

/** What a contract is, for a person who sees the word for the first time. */
export const CONTRACT = "A contract is what one part offers to other parts, for example an API. The parts use each other only in this way.";

/** What stands below a question of the owner that has no answer. The command status prints the same sentences. */
export const ASKED = { open: "An agent writes the answer. You can already decide, or wait for it.", failed: "No agent could answer this. You can ask again." };

/** What stands above the decisions of a proposal. The command status prints the same sentence. */
export const DECISIONS = "The agent asks only about choices that are costly to undo, and makes the other decisions itself. Request changes if you disagree with one.";
