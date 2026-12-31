/**
 * Lyrics source plan from music.lyricsSources priority: embedded
 * lyrics (already in the library record) and LRCLIB are the sources
 * with a real fetcher; unimplemented sources are skipped in order,
 * never silently substituted ahead of a higher-priority real source.
 */
export function lyricsSourcePlan(
  sources: readonly string[],
  hasEmbedded: boolean,
): 'embedded' | 'lrclib' | null {
  for (const source of sources) {
    if (source === 'embedded' && hasEmbedded) return 'embedded';
    if (source === 'lrclib') return 'lrclib';
  }
  return hasEmbedded ? 'embedded' : null;
}
