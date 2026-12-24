import { notes } from "./notes.ts";

const { code, text } = await notes(process.argv.slice(2), process.env["NOTES_URL"] ?? "http://127.0.0.1:4318");
if (text !== "") console.log(text);
process.exitCode = code;
