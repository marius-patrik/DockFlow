import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { buildSearchRegex } from './build-search-regex';
import type { WorkspaceSearchOptions } from './search-options';

export interface MatchRange {
  /** 1-based start column (Monaco). */
  startColumn: number;
  /** 1-based end column, exclusive (Monaco). */
  endColumn: number;
}

/** Match ranges on one line, for editor selection + decoration on open. */
export function findMatchRanges(
  lineText: string,
  query: string,
  options: WorkspaceSearchOptions,
): MatchRange[] {
  if (!query) return [];
  let regex: RegExp;
  try {
    regex = buildSearchRegex(query, options);
  } catch (error) {
    ignoreCaughtError(
      'build workspace search regex',
      error,
      'invalid user regex matches nothing; the search UI reports the pattern error',
    );
    return [];
  }
  const ranges: MatchRange[] = [];
  for (const match of lineText.matchAll(regex)) {
    if (match.index === undefined || match[0].length === 0) continue;
    ranges.push({
      startColumn: match.index + 1,
      endColumn: match.index + match[0].length + 1,
    });
    if (ranges.length >= 100) break;
  }
  return ranges;
}
