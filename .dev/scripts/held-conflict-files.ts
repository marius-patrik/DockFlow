/**
 * Conflict files named by a held reason, in the two shapes the
 * daemon writes: `conflicts: a, b` from a merge attempt and
 * `conflict forecast: CONFLICT (content): Merge conflict in a`
 * (one line per file) from the parallel forecast. Any other
 * reason (preflight, batch error) names no conflict files.
 */
export function heldConflictFiles(reason: string | undefined): string[] {
  if (!reason) return [];
  if (reason.startsWith('conflicts: ')) {
    return reason
      .slice('conflicts: '.length)
      .split(', ')
      .map((f) => f.trim())
      .filter(Boolean);
  }
  return [...reason.matchAll(/Merge conflict in (\S+)/g)].map((m) => m[1] ?? '').filter(Boolean);
}
