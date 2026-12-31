import { validateSkipMarker } from './validate-skip-marker';
import type { SkipMarker } from './video-chapters';

/** Insert or replace a manual marker by id; invalid markers are refused. */
export function upsertSkipMarker(
  markers: SkipMarker[],
  marker: SkipMarker,
  durationSec = 0,
): { markers: SkipMarker[]; errors: string[] } {
  const errors = validateSkipMarker(marker, durationSec);
  if (errors.length > 0) return { markers, errors };
  const next = markers.filter((entry) => entry.id !== marker.id);
  next.push({ ...marker, source: 'manual', label: marker.label?.trim() || marker.kind });
  next.sort((a, b) => a.startSec - b.startSec);
  return { markers: next, errors: [] };
}
