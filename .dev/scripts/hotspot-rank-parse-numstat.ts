import type { Churn } from './hotspot-rank';

/** Parse `git log --numstat --format=commit` output into per-file churn. */
export function parseNumstat(text: string): Map<string, Churn> {
  const churn = new Map<string, Churn>();
  const seenThisCommit = new Set<string>();
  for (const line of text.split('\n')) {
    if (line === 'commit') {
      seenThisCommit.clear();
      continue;
    }
    const match = line.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
    if (!match) continue;
    const [, added, deleted, rawPath] = match;
    // Renames arrive as `old => new` or `dir/{old => new}/file`.
    const filePath = rawPath!
      .replace(/\{[^{}]* => ([^{}]*)\}/, '$1')
      .replace(/^.* => /, '')
      .replace(/\/{2,}/g, '/');
    const entry = churn.get(filePath) ?? { commits: 0, changedLines: 0 };
    if (!seenThisCommit.has(filePath)) {
      entry.commits++;
      seenThisCommit.add(filePath);
    }
    entry.changedLines +=
      (added === '-' ? 0 : Number(added)) + (deleted === '-' ? 0 : Number(deleted));
    churn.set(filePath, entry);
  }
  return churn;
}
