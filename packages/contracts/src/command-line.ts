const PLAIN = /^[A-Za-z0-9_/.:=@%+,-]+$/;

/** Writes a command so that a person can copy it into a shell. A word with any other character stands between single quotes. */
export const commandLine = (...words: string[]): string =>
  words.map((w) => (PLAIN.test(w) ? w : `'${w.replaceAll("'", `'\\''`)}'`)).join(" ");
