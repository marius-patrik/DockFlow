import { fuzzyScore } from './fuzzy-score';

/**
 * Quick-open file ordering (VS Code §18, Ctrl+P): recent editors first.
 * General mechanism — any profile's quick open can order its file
 * candidates this way; the palette wiring feeds it the workspace file
 * list plus the editor MRU (`panelMru`-style, most recent first).
 *
 * Empty query is the resting list: recent editors in MRU order, then
 * every remaining candidate in the caller's order. The active editor is
 * left out — quick open exists to leave it. A typed query fuzzy-matches
 * the path (the basename scores on its own too, so "index.ts" finds
 * `src/index.ts` as an exact name, not a weak path subsequence), drops
 * non-matches, and adds a bounded recency boost decaying with MRU rank:
 * among comparable matches the recent editor wins, but an exact or
 * prefix match still beats a weak-but-recent subsequence, the same
 * bound the palette frecency boost uses. An explicitly typed match for
 * the active editor stays listed. Duplicate candidate ids and duplicate
 * MRU entries keep their first (most recent / caller-first) occurrence;
 * MRU ids with no candidate (closed or deleted files) drop out.
 */

export interface QuickOpenFileEntry<T> {
  item: T;
  /** True when the candidate is in the recent-editors MRU. */
  recent: boolean;
  /** Position in the recent-editors MRU (0 = most recent), else null. */
  recentRank: number | null;
  /** Ranking score, best first; the empty-query resting list scores by recency alone. */
  score: number;
}

export interface QuickOpenOrderOptions {
  /** The editor already focused; omitted from the empty-query list only. */
  activeId?: string | null;
  /** Cap the returned entries; omitted or non-finite means no cap. */
  limit?: number;
}

export function orderQuickOpenFiles<T>(
  items: readonly T[],
  query: string,
  recentEditorIds: readonly string[],
  idOf: (item: T) => string,
  pathOf: (item: T) => string,
  options: QuickOpenOrderOptions = {},
): QuickOpenFileEntry<T>[] {
  const rankById = new Map<string, number>();
  for (const id of recentEditorIds) {
    if (id && !rankById.has(id)) rankById.set(id, rankById.size);
  }

  const seen = new Set<string>();
  const candidates: { item: T; id: string; path: string }[] = [];
  for (const item of items) {
    const id = idOf(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    candidates.push({ item, id, path: pathOf(item) });
  }

  const entry = (candidate: (typeof candidates)[number], score: number): QuickOpenFileEntry<T> => {
    const recentRank = rankById.get(candidate.id) ?? null;
    return { item: candidate.item, recent: recentRank !== null, recentRank, score };
  };

  let ordered: QuickOpenFileEntry<T>[];
  if (!query.trim()) {
    const resting = candidates.filter((candidate) => candidate.id !== options.activeId);
    const recents = resting
      .filter((candidate) => rankById.has(candidate.id))
      .sort((a, b) => (rankById.get(a.id) ?? 0) - (rankById.get(b.id) ?? 0))
      .map((candidate) => entry(candidate, 48 / ((rankById.get(candidate.id) ?? 0) + 1)));
    const rest = resting
      .filter((candidate) => !rankById.has(candidate.id))
      .map((candidate) => entry(candidate, 0));
    ordered = [...recents, ...rest];
  } else {
    ordered = candidates
      .map((candidate) => {
        const pathScore = fuzzyScore(query, candidate.path);
        const cut = Math.max(candidate.path.lastIndexOf('/'), candidate.path.lastIndexOf('\\'));
        const nameScore = fuzzyScore(
          query,
          cut === -1 ? candidate.path : candidate.path.slice(cut + 1),
        );
        const match =
          pathScore === null
            ? nameScore
            : nameScore === null
              ? pathScore
              : Math.max(pathScore, nameScore);
        if (match === null) return null;
        const rank = rankById.get(candidate.id);
        return {
          candidate,
          result: entry(candidate, match + (rank === undefined ? 0 : 48 / (rank + 1))),
        };
      })
      .filter((scored): scored is NonNullable<typeof scored> => scored !== null)
      .sort(
        (a, b) =>
          b.result.score - a.result.score ||
          (a.result.recentRank ?? Number.POSITIVE_INFINITY) -
            (b.result.recentRank ?? Number.POSITIVE_INFINITY) ||
          a.candidate.path.localeCompare(b.candidate.path, undefined, {
            sensitivity: 'base',
            numeric: true,
          }) ||
          a.candidate.id.localeCompare(b.candidate.id),
      )
      .map((scored) => scored.result);
  }

  if (options.limit !== undefined && Number.isFinite(options.limit)) {
    return ordered.slice(0, Math.max(0, Math.floor(options.limit)));
  }
  return ordered;
}
