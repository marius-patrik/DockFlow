/** Pop the most recently closed path that is not already open.
 * Returns the path to reopen (null when the stack has none) and the
 * remaining stack with skipped already-open entries dropped. */
export function popClosedFile(
  stack: readonly string[],
  openPaths: ReadonlySet<string>,
): { path: string | null; rest: string[] } {
  const index = stack.findIndex((entry) => !openPaths.has(entry));
  if (index === -1) return { path: null, rest: [] };
  return { path: stack[index] ?? null, rest: stack.slice(index + 1) };
}
