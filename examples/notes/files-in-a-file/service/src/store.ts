import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

export type Note = { id: string; text: string };

export type Store = {
  add(text: string): Note;
  /** All notes, oldest first. */
  all(): Note[];
};

const storeOf = (saved: Note[], save: (notes: Note[]) => void): Store => {
  let notes = saved;
  return {
    add: (text) => {
      const note = { id: String(notes.length + 1), text };
      // A note counts only when it is saved.
      save([...notes, note]);
      notes = [...notes, note];
      return note;
    },
    all: () => [...notes],
  };
};

/** Keeps the notes as JSON in a file. */
export const createFileStore = (file: string): Store =>
  storeOf(existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Note[]) : [], (notes) => {
    // A new file takes the place of the old one, so that an interruption never leaves half a file.
    writeFileSync(`${file}.new`, JSON.stringify(notes));
    renameSync(`${file}.new`, file);
  });

/** Keeps the notes in memory, for tests. */
export const createMemoryStore = (): Store => storeOf([], () => {});
