import { startService } from "./server.ts";
import { createMemoryStore } from "./store.ts";

const { url } = await startService(createMemoryStore(), Number(process.env["NOTES_PORT"] ?? 4318));
console.log(`The notes service listens on ${url}`);
