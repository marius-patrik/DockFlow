import type { SkipMarker } from './video-chapters';

export function exportSkipMarkers(markers: SkipMarker[]): string {
  return JSON.stringify({ version: 1, markers }, null, 2);
}
