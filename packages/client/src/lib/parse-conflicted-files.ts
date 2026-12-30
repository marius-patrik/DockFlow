/** Conflicted paths from `git diff --name-only --diff-filter=U` output. */
export function parseConflictedFiles(output: string): string[] {
  return [
    ...new Set(
      output
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    ),
  ].slice(0, 100);
}
