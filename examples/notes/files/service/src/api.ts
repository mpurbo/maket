import type { Store } from "./store.ts";

export type Request = { method: string; path: string; body: unknown };
export type Response = { status: number; body: unknown };

const textOf = (body: unknown): string | null => {
  const text = body !== null && typeof body === "object" && "text" in body ? body.text : null;
  return typeof text === "string" ? text : null;
};

/** Answers one request of the notes API. */
export const answer = (store: Store, request: Request): Response => {
  if (request.path !== "/notes") return { status: 404, body: { error: "There is nothing at this address." } };
  if (request.method === "GET") return { status: 200, body: store.all() };
  if (request.method !== "POST") return { status: 405, body: { error: "Use GET or POST." } };
  const text = textOf(request.body);
  if (text === null || text === "") return { status: 400, body: { error: "The text is empty." } };
  return { status: 201, body: { id: store.add(text).id } };
};
