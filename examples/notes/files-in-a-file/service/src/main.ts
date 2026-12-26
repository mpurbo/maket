import { startService } from "./server.ts";
import { createFileStore } from "./store.ts";

const { url } = await startService(createFileStore(process.env["NOTES_FILE"] ?? "notes.json"), Number(process.env["NOTES_PORT"] ?? 4318));
console.log(`The notes service listens on ${url}`);
