type Note = { id: string; text: string };

export type Output = { code: number; text: string };

const USAGE = "Usage: notes add <text>, or: notes list";

const add = async (url: string, text: string): Promise<Output> => {
  const response = await fetch(`${url}/notes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
  const body = (await response.json()) as { id?: string; error?: string };
  return response.status === 201 ? { code: 0, text: String(body.id) } : { code: 1, text: body.error ?? `The service answered ${response.status}.` };
};

const list = async (url: string): Promise<Output> => {
  const response = await fetch(`${url}/notes`);
  if (response.status !== 200) return { code: 1, text: `The service answered ${response.status}.` };
  const notes = (await response.json()) as Note[];
  return { code: 0, text: notes.map((note) => `${note.id} ${note.text}`).join("\n") };
};

/** Carries out one command through the notes API of the service at `url`. */
export const notes = async (args: string[], url: string): Promise<Output> => {
  const [command, ...words] = args;
  try {
    if (command === "add") return await add(url, words.join(" "));
    if (command === "list" && words.length === 0) return await list(url);
    return { code: 2, text: USAGE };
  } catch {
    return { code: 1, text: `The notes service can't be reached at ${url}.` };
  }
};
