import { markerAt } from './marker-at';
import type { BlenderTrack, BlenderTracking } from './scene-types';
import type { StabilizationTransform } from './tracking';

/** Transform that holds the anchor-frame position steady at `frame`. */
export function stabilizationAt(tracking: BlenderTracking, frame: number): StabilizationTransform {
  const s = tracking.stabilization;
  const byId = (id: string) => tracking.tracks.find((t) => t.id === id);
  const trans = byId(s.translationTrackId) ?? tracking.tracks[0];
  let dx = 0;
  let dy = 0;
  if (trans) {
    const anchor = markerAt(trans, s.anchorFrame);
    const current = markerAt(trans, frame);
    if (anchor && current) {
      dx = (anchor.x - current.x) * s.influence;
      dy = (anchor.y - current.y) * s.influence;
    }
  }
  let rotation = 0;
  let scale = 1;
  const rot = byId(s.rotationTrackId);
  const scaleTrack = byId(s.scaleTrackId);
  const pair = (t: BlenderTrack | undefined) => {
    if (!t || !trans || t === trans) return null;
    const a1 = markerAt(trans, s.anchorFrame);
    const a2 = markerAt(t, s.anchorFrame);
    const b1 = markerAt(trans, frame);
    const b2 = markerAt(t, frame);
    if (!a1 || !a2 || !b1 || !b2) return null;
    return { a1, a2, b1, b2 };
  };
  const rp = pair(rot);
  if (rp) {
    const angA = Math.atan2(rp.a2.y - rp.a1.y, rp.a2.x - rp.a1.x);
    const angB = Math.atan2(rp.b2.y - rp.b1.y, rp.b2.x - rp.b1.x);
    rotation = (angA - angB) * s.influence;
  }
  const sp = pair(scaleTrack);
  if (sp) {
    const lenA = Math.hypot(sp.a2.x - sp.a1.x, sp.a2.y - sp.a1.y);
    const lenB = Math.hypot(sp.b2.x - sp.b1.x, sp.b2.y - sp.b1.y);
    if (lenB > 1e-9) scale = 1 + (lenA / lenB - 1) * s.influence;
  }
  const autoscaleFactor = s.autoscale ? 1 + Math.min(0.5, Math.abs(dx) + Math.abs(dy)) * 2 : 1;
  return { dx, dy, rotation, scale, autoscaleFactor };
}
