import type { ExplicitBadge } from '@dockflow/lib/music-enrichment';

/** Explicit/clean badge from the markers providers and taggers actually
 *  write into titles/albums ("Song (Explicit)", "Album [Clean]"). */
export function explicitBadge(title: string, album = ''): ExplicitBadge {
  const haystack = `${title} ${album}`;
  if (/[([]\s*explicit\s*[)\]]/i.test(haystack) || /\bexplicit version\b/i.test(haystack)) {
    return 'explicit';
  }
  if (/[([]\s*clean\s*[)\]]/i.test(haystack) || /\bclean version\b/i.test(haystack)) {
    return 'clean';
  }
  return null;
}
