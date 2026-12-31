// The rules of the buttons under a proposal. This file does not use the document of the browser, so that Node can test it.

/** The selected answers that belong to a question of this decision: [question, choice]. */
const chosenIn = (decision, answers) => decision.questions.flatMap((q) => {
  const choice = q.choices.find((c) => c.name === answers[q.id]);
  return choice === undefined ? [] : [[q, choice]];
});

const answersOf = (chosen) => Object.fromEntries(chosen.map(([q, choice]) => [q.id, choice.name]));

const quoted = (names) => names.map((name) => `“${name}”`).join(" and ");

const BUILD = "Maket then plans, builds and tests, and merges the result into the main branch.";

/** The first button for this decision and these selected answers (question id -> choice). `body` is what it sends. */
export const firstButton = (decision, answers) => {
  const { request, proposal, questions, approval } = decision;
  const chosen = chosenIn(decision, answers);
  const word = questions.length > 1 ? "answers" : "answer";
  const button = (label, effect, verdict, notice = null) =>
    ({ label, isActive: true, effect, notice, body: { request, proposal, answers: answersOf(chosen), verdict, text: null } });

  if (chosen.length < questions.length) {
    // The person must know what the button will do before it can be pressed.
    const isOne = questions.length === 1;
    const effect = [
      isOne ? "Answer the question above first." : "Answer all questions above first.",
      `With the recommended ${word}, this button sends ${isOne ? "it" : "them"} and starts the plan and the build.`,
      `With ${isOne ? "another answer" : "other answers"},${approval === null ? "" : ` it changes to “Send ${word}”, and`} the agent writes a new proposal.`,
    ].join(" ");
    return { label: approval === null ? `Send ${word}` : "Approve", isActive: false, effect, notice: null, body: null };
  }
  const isRecommended = chosen.every(([, choice]) => choice.isRecommended);
  if (approval !== null && isRecommended) {
    return button("Approve", `Sends your ${questions.length === 0 ? "" : `${word} and your `}approval. ${BUILD}`, "approved");
  }
  if (approval !== null) {
    const proposedFor = questions.flatMap((q) => q.choices.filter((c) => c.isRecommended).map((c) => c.name));
    return button(
      `Send ${word}`, "The agent writes a new proposal. Nothing is built before you approve it.", null,
      `This structure was proposed for the ${word} ${quoted(proposedFor)}. With ${quoted(chosen.map(([, c]) => c.name))}, the agent writes a new proposal, and you approve that one.`,
    );
  }
  return button(`Send ${word}`, isRecommended
    ? `Sends your ${word}. ${BUILD}`
    : "The agent writes a new proposal. Maket asks you again only if it changes the structure or has a new question.", null);
};

/** What "Send" in the text field sends, or null when the text is empty. */
export const changesBody = (decision, answers, text) =>
  text.trim() === "" ? null : { request: decision.request, proposal: decision.proposal, answers: answersOf(chosenIn(decision, answers)), verdict: "changes-requested", text };

/** Whether an agent still answers the last question. The next one waits until then. */
export const isAnswering = ({ asked }) => asked.some((q) => q.state === "open");

/** What "Send" sends for a question, or null when the text is empty or an agent still answers the last one. */
export const questionBody = (decision, text) =>
  (text.trim() === "" || isAnswering(decision) ? null : { request: decision.request, proposal: decision.proposal, text });

/** What an extra answer sends, or what takes it back. The server knows the text. */
export const feedbackBody = (request, { about, says, isOn }) => ({ request, about, says, isOn: !isOn });

/** What "Raise limit" sends, or null when the text is not a number above what the request has used. */
export const limitBody = ({ usedUsd }, text) => {
  const usd = Number(text);
  return text.trim() !== "" && Number.isFinite(usd) && usd > usedUsd ? { usd } : null;
};

/** What stands under "Action required". A proposal keeps its buttons when an agent that answers a question can't start, because the owner can still decide. */
export const actionsOf = ({ decision, retries, raise }) => ({ decides: decision !== null, repairs: retries.length > 0 || raise !== null });

/** What the owner is asked now, as one text. A refusal is about this, so it is out of date when this changes. */
export const situationOf = ({ request, decision, retries, raise }) => JSON.stringify([request?.id ?? null, decision?.proposal ?? null, decision?.asked?.at(-1)?.state ?? null, retries.map((r) => r.item), raise?.limitUsd ?? null]);
