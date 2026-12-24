import { matchesGlob } from "node:path/posix";

// matchesGlob never lets ** match a name that starts with a dot, but .gitignore belongs to a part like any other file.
const showDots = (path: string): string => path.replace(/(^|[/{,])\./g, "$1\u0001");

/** Whether a path pattern matches a file. */
export const matches = (path: string, pattern: string): boolean =>
  path === pattern || matchesGlob(showDots(path), showDots(pattern));

const goesUp = (pattern: string): boolean => pattern.split(/[/{},]/).includes("..");

/** Whether everything that `pattern` can match is also matched by one of `allowed`. */
export const isInside = (pattern: string, allowed: string[]): boolean =>
  !goesUp(pattern) && allowed.some((a) => matches(pattern, a));
