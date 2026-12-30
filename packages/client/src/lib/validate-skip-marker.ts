import type { SkipMarker } from './video-chapters';

export function validateSkipMarker(marker: SkipMarker, durationSec = 0): string[] {
  const errors: string[] = [];
  if (!marker.id?.trim()) errors.push('marker id required');
  if (!Number.isFinite(marker.startSec) || marker.startSec < 0) errors.push('start must be >= 0');
  if (!Number.isFinite(marker.endSec) || marker.endSec <= marker.startSec)
    errors.push('end must be after start');
  if (durationSec > 0 && marker.endSec > durationSec) errors.push('end beyond duration');
  return errors;
}
