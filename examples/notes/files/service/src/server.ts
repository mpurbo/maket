import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { answer } from "./api.ts";
import type { Store } from "./store.ts";

const parse = (text: string): unknown => {
  try {
    return text === "" ? null : JSON.parse(text);
  } catch {
    return null;
  }
};

/** Serves the notes API on this computer. Port 0 means any free port. */
export const startService = (store: Store, port: number): Promise<{ url: string; close(): Promise<void> }> =>
  new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      let text = "";
      req.setEncoding("utf8").on("data", (chunk: string) => { text += chunk; }).on("end", () => {
        const { status, body } = answer(store, { method: req.method ?? "GET", path: req.url ?? "/", body: parse(text) });
        res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
      });
    });
    server.once("error", reject);
    server.listen(port, "127.0.0.1", () => resolve({
      url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
      close: () => new Promise((closed) => {
        server.close(() => closed());
        server.closeAllConnections();
      }),
    }));
  });
