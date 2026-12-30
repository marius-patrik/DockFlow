import type { BlenderTrack } from './scene-types';
import type { Point } from './tracking';

export function markerAt(track: BlenderTrack, frame: number): Point | null {
  const markers = track.markers;
  if (!markers.length) return null;
  if (frame <= (markers[0]?.frame ?? 0)) return markers[0] as Point;
  const last = markers[markers.length - 1] as BlenderTrack['markers'][number];
  if (frame >= last.frame) return last;
  for (let i = 1; i < markers.length; i++) {
    const b = markers[i] as BlenderTrack['markers'][number];
    if (frame <= b.frame) {
      const a = markers[i - 1] as BlenderTrack['markers'][number];
      const t = (frame - a.frame) / Math.max(1, b.frame - a.frame);
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
  }
  return last;
}
