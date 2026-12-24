import { createHash, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";

const digest = (text: string): Buffer => createHash("sha256").update(text).digest();

/** Compares in constant time, so that the time of an answer says nothing about the token. */
export const sameToken = (given: string, token: string): boolean => timingSafeEqual(digest(given), digest(token));

/** Cookies of `localhost` are shared by all ports, so each server has its own name. */
export const cookieName = (port: number): string => `maket_${port}`;

const cookieOf = (req: IncomingMessage, name: string): string | null => {
  const pairs = (req.headers.cookie ?? "").split(";").map((pair) => pair.trim().split("="));
  return pairs.find(([key]) => key === name)?.slice(1).join("=") ?? null;
};

/** Who sent the request: the page (cookie), another client (Authorization), or nobody that Maket knows. */
export const senderOf = (req: IncomingMessage, port: number, token: string): "web" | "cli" | null => {
  const header = /^Bearer (.+)$/.exec(req.headers.authorization ?? "")?.[1];
  if (header !== undefined) return sameToken(header, token) ? "cli" : null;
  const cookie = cookieOf(req, cookieName(port));
  return cookie !== null && sameToken(cookie, token) ? "web" : null;
};

/**
 * Whether the request was made for this server by one of its own pages.
 * A page of another website has another `Origin`. A name that such a site points at 127.0.0.1 gives another `Host`.
 */
export const isLocal = (req: IncomingMessage, port: number): boolean => {
  const hosts = [`localhost:${port}`, `127.0.0.1:${port}`];
  const { host, origin } = req.headers;
  return host !== undefined && hosts.includes(host) && (origin === undefined || hosts.map((h) => `http://${h}`).includes(origin));
};
