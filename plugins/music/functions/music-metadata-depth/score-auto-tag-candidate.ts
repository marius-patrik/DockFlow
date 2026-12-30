import { foldLibraryText } from '@dockflow/lib/fold-library-text';
import type { AutoTagCandidate, AutoTagWanted } from './musicbrainz-autotag';

function similarity(a: string, b: string): number {
  const left = new Set(foldLibraryText(a).split(/\s+/).filter(Boolean));
  const right = new Set(foldLibraryText(b).split(/\s+/).filter(Boolean));
  if (!left.size || !right.size) return 0;
  if (foldLibraryText(a) === foldLibraryText(b)) return 1;
  let shared = 0;
  for (const token of left) if (right.has(token)) shared += 1;
  return shared / Math.max(left.size, right.size);
}

/** Deterministic 0–100 score; an ISRC match dominates everything. */
export function scoreAutoTagCandidate(
  candidate: Omit<AutoTagCandidate, 'score' | 'coverArtUrl'>,
  wanted: AutoTagWanted,
): number {
  if (
    wanted.isrc &&
    candidate.isrcs.some((isrc) => isrc.toUpperCase() === wanted.isrc?.toUpperCase())
  ) {
    return 100;
  }
  const score =
    similarity(candidate.title, wanted.title) * 45 +
    similarity(candidate.artist, wanted.artist) * 35 +
    (wanted.album ? similarity(candidate.album, wanted.album) * 15 : 7) +
    (wanted.year && candidate.year === wanted.year ? 5 : 0);
  return Math.round(Math.max(0, Math.min(99, score)));
}
