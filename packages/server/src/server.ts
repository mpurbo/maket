import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { DecisionBodySchema, FeedbackBodySchema, LimitBodySchema, QuestionBodySchema, RequestBodySchema, RetryBodySchema, WITHOUT_GUIDE } from "@maket/contracts";
import type { Description, Notifier, Result } from "@maket/contracts";
import type { Runner } from "@maket/runner";
import { agentsView, conversation, coverageView, dashboard, guideView, health, openRetries, pageView, subjects, trace } from "@maket/views";
import type { DashboardInput } from "@maket/views";
import { cookieName, isLocal, sameToken, senderOf } from "./auth.ts";

export type EventNotifier = Notifier & { subscribe(f: (text: string) => void): () => void };

/** A notifier that hands each text to the dashboards that are open. */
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

export type ServerOptions = {
  runner: Runner;
  port: number;
  token: string;
  publicDir: string;
  notifications: EventNotifier;
  /** The spending limit for a new request, or null. It is read for each request. */
  limitUsd(): Promise<number | null>;
  /** Whether a script plays the agent. */
  isSimulated: boolean;
  /** A message about the start of Maket, for the time before the first request. */
  notice: string | null;
  /** The full paths of the program and of the project, for the commands that the Build Dashboard shows. */
  program: string;
  project: string;
};

const SIGN_IN = "Open the address that the command serve printed in the terminal. It holds the token.";

const MAX_BODY = 1024 * 1024;
const TYPES: Record<string, string> = { html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", svg: "image/svg+xml" };
const FILE = /^[A-Za-z0-9_-]+\.(html|js|css|svg)$/;

/** How often a browser is told at most that the agents have done something. */
const AGENTS_MS = 1000;

/** Calls `f` at once, then at most once in `ms`, and always once after the last call. */
const atMostEvery = (ms: number, f: () => void): { call(): void; stop(): void } => {
  let timer: NodeJS.Timeout | null = null;
  let isCalled = false;
  const now = (): void => {
    isCalled = false;
    timer = setTimeout(() => {
      timer = null;
      if (isCalled) now();
    }, ms);
    f();
  };
  return {
    call: () => {
      if (timer === null) now();
      else isCalled = true;
    },
    stop: () => {
      if (timer !== null) clearTimeout(timer);
    },
  };
};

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
  ({ system: { title, purpose, rules: [], risks: [], endToEnd: null, body: "" }, features: [], parts: [], contracts: [], decisions: [], words: { own: [], preferred: [] } });

/** The description to show, and why there is none. A project that has none yet, or one that can't be read, still gets a dashboard. */
const shown = (d: Result<Description>): Pick<DashboardInput, "shown" | "problems"> => {
  if (d.ok) return { shown: d.value, problems: [] };
  const isEmpty = d.problems.length === 1 && d.problems[0]!.where === "system.md" && d.problems[0]!.what === "The page is missing";
  return isEmpty
    ? { shown: noPages("This project has no description yet", "Send a request, and Maket proposes one."), problems: [] }
    : { shown: noPages("The description can't be read", ""), problems: d.problems.map((p) => `${p.where}: ${p.what}`) };
};

/** A name for a request that no earlier run of this project has used. It becomes a branch and a folder. */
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
    const agents = atMostEvery(AGENTS_MS, () => write("agents", null));
    const stops = [
      runner.onLive(agents.call),
      agents.stop,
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

  const currentInput = async (): Promise<DashboardInput> => {
    // All are asked in the same moment, so that the description belongs to the state.
    const [reading, snapshot, events, live] = [runner.views(), runner.snapshot(), runner.events(0), runner.live()];
    const { main, shown: description, required, warnings } = await reading;
    return {
      main: main.ok ? main.value : null, ...shown(description), required, warnings, snapshot, live, sessionMs: runner.sessionMs,
      isSimulated: o.isSimulated, notice: o.notice, program: o.program, project: o.project,
      now: new Date().toISOString(), events, readiness: runner.readiness(),
    };
  };

  const page = async (id: string): Promise<Answer> => {
    const view = pageView(await currentInput(), id);
    return view === null ? text(404, "This page does not exist, or it was removed.") : json(200, view);
  };

  const conversed = async (): Promise<Answer> => {
    const { events, snapshot, shown: d } = await currentInput();
    const view = conversation(events, snapshot, d.system.title);
    return view === null ? text(404, "There is no request yet, so there is no conversation.") : json(200, view);
  };

  const covered = async (): Promise<Answer> => {
    const view = coverageView(await currentInput());
    return view === null ? text(404, "The last request has no source document.") : json(200, view);
  };

  const guided = async (): Promise<Answer> => {
    const view = guideView(await currentInput());
    return view === null ? text(404, "This project has no guide yet. An agent writes it when a request is built.") : json(200, view);
  };

  const requested = async (req: IncomingMessage, by: string): Promise<Answer> => {
    const body = RequestBodySchema.safeParse(await readBody(req));
    if (!body.success || body.data.text.trim() === "") return text(400, `The body must be JSON such as { "text": "what you ask for" }. It can also have a source document: "source": { "name": "requirements.md", "text": "- …" }.`);
    const count = runner.events(0).filter((e) => e.data.kind === "change-requested").length;
    return commandAnswer(await runner.request({ change: changeId(count, new Date()), ...body.data, limitUsd: await o.limitUsd(), by }));
  };

  const decided = async (req: IncomingMessage, by: string): Promise<Answer> => {
    const body = DecisionBodySchema.safeParse(await readBody(req));
    return body.success
      ? commandAnswer(await runner.send({ kind: "decision-sent", ...body.data, by }))
      : text(400, `The body must be JSON such as { "proposal": 1, "answers": { "<question>": "<choice>" }, "verdict": "approved", "text": null }. The verdict can also be "changes-requested", with a text, or null.`);
  };

  const asked = async (req: IncomingMessage, by: string): Promise<Answer> => {
    const body = QuestionBodySchema.safeParse(await readBody(req));
    return body.success
      ? commandAnswer(await runner.send({ kind: "question-asked", ...body.data, by }))
      : text(400, `The body must be JSON such as { "request": "<id>", "proposal": 1, "text": "what you want to know" }.`);
  };

  const said = async (req: IncomingMessage, by: string): Promise<Answer> => {
    const body = FeedbackBodySchema.safeParse(await readBody(req));
    if (!body.success) return text(400, `The body must be JSON such as { "request": "<id>", "about": "proposal:1:approval", "says": "not-needed", "isOn": true }. \`says\` can also be "should-have-told".`);
    // The text comes from what is shown, so that no client can write into the list.
    const subject = subjects(dashboard(await currentInput())).find((s) => s.about === body.data.about && s.says === body.data.says);
    return subject === undefined
      ? json(409, { reason: "This is no longer shown, so nothing was recorded." })
      : commandAnswer(await runner.send({ kind: "feedback-sent", ...body.data, text: subject.text, by }));
  };

  const limited = async (req: IncomingMessage, by: string): Promise<Answer> => {
    const body = LimitBodySchema.safeParse(await readBody(req));
    return body.success
      ? commandAnswer(await runner.send({ kind: "limit-set", ...body.data, by }))
      : text(400, `The body must be JSON such as { "usd": 40 }, with a number above 0, or { "usd": null } for no limit.`);
  };

  const retried = async (req: IncomingMessage, by: string): Promise<Answer> => {
    const body = RetryBodySchema.safeParse(await readBody(req));
    if (!body.success) return text(400, `The body must be JSON such as {} or { "item": "missing:<task>" }. It can also have an answer: { "item": "guide", "answer": "${WITHOUT_GUIDE}" }.`);
    const { item: name, answer = "try again" } = body.data;
    const open = openRetries(runner.snapshot());
    // Without a name, the answer says which item is meant.
    const item = name === undefined ? open.find((i) => i.options.includes(answer)) : open.find((i) => i.id === name);
    if (item !== undefined) return commandAnswer(await runner.send({ kind: "item-answered", item: item.id, answer, by }));
    return json(409, { reason: name !== undefined ? `${name} does not wait to be tried again.` : body.data.answer === undefined ? "There is nothing to try again." : "Nothing waits for this answer." });
  };

  const api = async (req: IncomingMessage, res: ServerResponse, path: string, by: string): Promise<Answer | null> => {
    const [, , name, rest] = path.split("/");
    const expects = (method: string): Answer | null => (req.method === method ? null : text(405, `This address accepts only ${method}.`));
    const arg = rest === undefined ? null : decoded(rest);
    if (path.split("/").length > 4 || (rest !== undefined && (arg === null || arg === ""))) return notFound;

    if (arg === null) {
      switch (name) {
        case "dashboard": return expects("GET") ?? json(200, dashboard(await currentInput()));
        case "agents": return expects("GET") ?? json(200, agentsView(runner.snapshot(), runner.live(), runner.sessionMs));
        case "conversation": return expects("GET") ?? conversed();
        case "coverage": return expects("GET") ?? covered();
        case "guide": return expects("GET") ?? guided();
        case "health": return expects("GET") ?? json(200, health(runner.events(0), new Date().toISOString()));
        case "stream": {
          const refused = expects("GET");
          if (refused === null) stream(req, res);
          return refused;
        }
        case "requests": return expects("POST") ?? requested(req, by);
        case "decisions": return expects("POST") ?? decided(req, by);
        case "questions": return expects("POST") ?? asked(req, by);
        case "feedback": return expects("POST") ?? said(req, by);
        case "retry": return expects("POST") ?? retried(req, by);
        case "limit": return expects("POST") ?? limited(req, by);
        default: return notFound;
      }
    }
    if (name === "page") return expects("GET") ?? page(arg);
    if (name === "trace") return expects("GET") ?? json(200, trace(runner.events(0), arg));
    return notFound;
  };

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<Answer | null> => {
    if (!isLocal(req, port)) return text(403, "This request does not come from the Build Dashboard, so it is refused.");
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    const given = url.searchParams.get("token");
    if (req.method === "GET" && url.pathname === "/" && given !== null) {
      if (!sameToken(given, token)) return text(401, `This token is not valid. ${SIGN_IN}`);
      const cookie = `${cookieName(port)}=${token}; HttpOnly; SameSite=Strict; Path=/`;
      return { status: 302, type: "text/plain; charset=utf-8", body: "", headers: { location: "/", "set-cookie": cookie } };
    }
    const by = senderOf(req, port, token);
    if (by === null) return text(401, SIGN_IN);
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
