import type { SkipMarker } from './video-chapters';

export function removeSkipMarker(markers: SkipMarker[], id: string): SkipMarker[] {
  return markers.filter((entry) => entry.id !== id);
}
