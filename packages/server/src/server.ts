import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import type { Description, Notifier, Overview, Result } from "@maket/contracts";
import type { Runner } from "@maket/runner";
import { health, overview, trace } from "@maket/views";
import { cookieName, isLocal, sameToken, senderOf } from "./auth.ts";

export type EventNotifier = Notifier & { subscribe(f: (text: string) => void): () => void };

/** A notifier that hands each text to the pages that are open. */
export const createEventNotifier = (): EventNotifier => {
  const subscribers = new Set<(text: string) => void>();
  return {
    notify: async (text) => {
      for (const f of subscribers) f(text);
    },
    subscribe: (f) => {
      const entry = (text: string): void => f(text);
      subscribers.add(entry);
      return () => void subscribers.delete(entry);
    },
  };
};

export type ServerOptions = { runner: Runner; port: number; token: string; publicDir: string; notifications: EventNotifier };

const MAX_BODY = 1024 * 1024;
const TYPES: Record<string, string> = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8" };
const FILE = /^[A-Za-z0-9_-]+\.(html|js|css)$/;

type Answer = { status: number; type: string; body: string; headers?: Record<string, string> };

const json = (status: number, value: unknown): Answer => ({ status, type: "application/json; charset=utf-8", body: JSON.stringify(value) });
const text = (status: number, body: string): Answer => ({ status, type: "text/plain; charset=utf-8", body: `${body}\n` });
const done = json(200, { ok: true });
const notFound = text(404, "There is nothing at this address.");

/** The body as an object, or null when it is too long or not a JSON object. */
const readBody = async (req: IncomingMessage): Promise<Record<string, unknown> | null> => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  try {
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

const decoded = (part: string): string | null => {
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
};

const noPages = (title: string, purpose: string): Description =>
  ({ system: { title, purpose, rules: [], risks: [], endToEnd: null, body: "" }, features: [], parts: [], contracts: [], decisions: [] });

/** The description to show. A project that has none yet, or one that can't be read, still gets a first page. */
const shown = (d: Result<Description>): Description => {
  if (d.ok) return d.value;
  const isEmpty = d.problems.length === 1 && d.problems[0]!.where === "system.md" && d.problems[0]!.what === "The page is missing";
  return isEmpty
    ? noPages("This project has no description yet", "Send a request, and Maket proposes one.")
    : noPages("The description can't be read", d.problems.map((p) => `${p.where}: ${p.what}`).join("\n"));
};

/** A name for a change that no earlier run of this project has used. It becomes a branch and a folder. */
const changeId = (count: number, now: Date): string => `${now.toISOString().replace(/\D/g, "").slice(0, 14)}-${count + 1}`;

export const startServer = async (o: ServerOptions): Promise<{ url: string; close(): Promise<void> }> => {
  const { runner, token, notifications } = o;
  const streams = new Set<ServerResponse>();
  let port = o.port;

  const send = (res: ServerResponse, a: Answer): void => {
    res.writeHead(a.status, {
      "content-type": a.type,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
      ...a.headers,
    });
    res.end(a.body);
  };

  const file = async (name: string): Promise<Answer> => {
    if (!FILE.test(name)) return notFound;
    const body = await readFile(join(o.publicDir, name), "utf8").catch(() => null);
    return body === null ? notFound : { status: 200, type: TYPES[name.split(".").at(-1)!]!, body };
  };

  const stream = (req: IncomingMessage, res: ServerResponse): void => {
    res.writeHead(200, { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" });
    res.write(": connected\n\n");
    const write = (event: string, data: unknown): void => void res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    const stops = [
      runner.subscribe((e) => write("changed", e.seq)),
      notifications.subscribe((message) => write("notify", message)),
    ];
    streams.add(res);
    req.on("close", () => {
      for (const stop of stops) stop();
      streams.delete(res);
    });
  };

  const commandAnswer = (sent: Awaited<ReturnType<Runner["send"]>>): Answer => (sent.ok ? done : json(409, { reason: sent.reason }));

  const api = async (req: IncomingMessage, res: ServerResponse, path: string, by: string): Promise<Answer | null> => {
    const [, , name, rest] = path.split("/");
    const expects = (method: string): Answer | null => (req.method === method ? null : text(405, `This address accepts only ${method}.`));
    const arg = rest === undefined ? null : decoded(rest);
    if (path.split("/").length > 4 || (rest !== undefined && (arg === null || arg === ""))) return notFound;

    if (arg === null) {
      switch (name) {
        case "overview": return expects("GET") ?? json(200, overview(shown((await runner.views()).shown), runner.snapshot()) satisfies Overview);
        case "health": return expects("GET") ?? json(200, health(runner.events(0)));
        case "stream": {
          const refused = expects("GET");
          if (refused === null) stream(req, res);
          return refused;
        }
        case "changes": {
          const refused = expects("POST");
          if (refused !== null) return refused;
          const body = await readBody(req);
          const request = body?.["text"];
          if (typeof request !== "string" || request.trim() === "") return text(400, `The body must be JSON such as { "text": "what you ask for" }.`);
          const count = runner.events(0).filter((e) => e.data.kind === "change-requested").length;
          return commandAnswer(await runner.send({ kind: "change-requested", change: changeId(count, new Date()), text: request, by }));
        }
        case "looked":
          return expects("POST") ?? commandAnswer(await runner.send({ kind: "viewer-looked", by }));
        default: return notFound;
      }
    }
    if (name === "trace") return expects("GET") ?? json(200, trace(runner.events(0), arg));
    if (name === "items") {
      const refused = expects("POST");
      if (refused !== null) return refused;
      const answer = (await readBody(req))?.["answer"];
      if (typeof answer !== "string" || answer === "") return text(400, `The body must be JSON such as { "answer": "one of the options" }.`);
      return commandAnswer(await runner.send({ kind: "item-answered", item: arg, answer, by }));
    }
    return notFound;
  };

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<Answer | null> => {
    if (!isLocal(req, port)) return text(403, "This request does not come from the page of Maket, so it is refused.");
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    const given = url.searchParams.get("token");
    if (req.method === "GET" && url.pathname === "/" && given !== null) {
      if (!sameToken(given, token)) return text(401, "This token is not valid. Open the address that `maket serve` printed.");
      const cookie = `${cookieName(port)}=${token}; HttpOnly; SameSite=Strict; Path=/`;
      return { status: 302, type: "text/plain; charset=utf-8", body: "", headers: { location: "/", "set-cookie": cookie } };
    }
    const by = senderOf(req, port, token);
    if (by === null) return text(401, "Open the address that `maket serve` printed. It holds the token.");
    // The raw path, so that an encoded slash is not a separator.
    const path = (req.url ?? "/").split("?")[0]!;
    if (path.startsWith("/api/")) return api(req, res, path, by);
    if (req.method !== "GET") return text(405, "This address accepts only GET.");
    return file(path === "/" ? "index.html" : path.slice(1));
  };

  const server = createServer((req, res) => {
    handle(req, res).then(
      (answer) => { if (answer !== null) send(res, answer); },
      (e: unknown) => { if (!res.headersSent) send(res, text(500, `Maket could not answer: ${e instanceof Error ? e.message : String(e)}`)); else res.end(); },
    );
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    // Only this computer can reach the address.
    server.listen(o.port, "127.0.0.1", () => resolve());
  });
  port = (server.address() as AddressInfo).port;

  return {
    url: `http://127.0.0.1:${port}`,
    close: async () => {
      for (const res of streams) res.end();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
    },
  };
};
