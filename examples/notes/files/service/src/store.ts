export type Note = { id: string; text: string };

export type Store = {
  add(text: string): Note;
  /** All notes, oldest first. */
  all(): Note[];
};

/** Keeps the notes in memory. This is a stand-in for a file store: the notes are lost when the service stops. */
export const createMemoryStore = (): Store => {
  const notes: Note[] = [];
  return {
    add: (text) => {
      const note = { id: String(notes.length + 1), text };
      notes.push(note);
      return note;
    },
    all: () => [...notes],
  };
};
