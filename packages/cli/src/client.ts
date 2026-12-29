import { projectData, readText, requireFolder } from "./config.ts";

export type Answer = { status: number; body: unknown };

/** Sends requests to the engine that `serve` started for a project. */
export type Client = (method: "GET" | "POST", path: string, body?: unknown) => Promise<Answer>;

export class NotRunning extends Error {
  readonly project: string;
  constructor(project: string) {
    super("Maket does not run for this project.");
    this.project = project;
  }
}

/** The address and the token of the engine. Both are in the data folder of the project. */
const engineOf = async (project: string, env: Record<string, string | undefined>): Promise<{ address: string; token: string }> => {
  await requireFolder(project);
  const data = await projectData(project, env);
  const [address, token] = [await readText(data.addressFile), await readText(data.tokenFile)];
  if (address === null || token === null) throw new NotRunning(project);
  return { address, token };
};

/** Writes the complete address of a page. With the token it works also after a restart of the browser. */
export const pageAddressFor = async (project: string, env: Record<string, string | undefined>): Promise<(to: string) => string> => {
  const { address, token } = await engineOf(project, env);
  return (to) => `${address}/?token=${token}${to}`;
};

export const clientFor = async (project: string, env: Record<string, string | undefined>): Promise<Client> => {
  const { address, token } = await engineOf(project, env);
  return async (method, path, body) => {
    const response = await fetch(`${address}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }).catch(() => {
      // An engine that was killed leaves its address behind.
      throw new NotRunning(project);
    });
    const text = await response.text();
    try {
      return { status: response.status, body: JSON.parse(text) as unknown };
    } catch {
      return { status: response.status, body: text.trim() };
    }
  };
};
