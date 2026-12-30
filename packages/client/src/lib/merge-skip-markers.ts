import type { SkipMarker } from './video-chapters';

/**
 * Merge detected (chapter/heuristic) markers with manual edits: a manual
 * marker wins over any detected marker it overlaps, so user corrections
 * are never shadowed by heuristics.
 */
export function mergeSkipMarkers(detected: SkipMarker[], manual: SkipMarker[]): SkipMarker[] {
  const kept = detected.filter(
    (entry) => !manual.some((edit) => edit.startSec < entry.endSec && entry.startSec < edit.endSec),
  );
  return [...kept, ...manual].sort((a, b) => a.startSec - b.startSec);
}
