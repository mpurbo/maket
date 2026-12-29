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

/** The wait, and when its end is expected. An end that has passed is left out, because the next try comes soon. */
export const waitText = ({ text, until }, now = new Date()) => {
  if (until === null) return text;
  const end = new Date(until);
  if (!(end > now)) return text;
  const time = end.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const day = end.toDateString() === now.toDateString() ? "" : `on ${end.toLocaleDateString("en-GB", { day: "numeric", month: "long" })} `;
  return `${text} This is expected ${day}at ${time}.`;
};

export const signInText = (signIn) => (signIn === null || !signIn.isSoon ? null
  : `The sign-in of the agent ends on ${new Date(signIn.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Sign in again in the account where Maket runs.`);

/** What a contract is, for a person who sees the word for the first time. */
export const CONTRACT = "A contract is what one part offers to other parts, for example an API. The parts use each other only in this way.";
