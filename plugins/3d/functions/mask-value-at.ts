import { markerAt } from './marker-at';
import type { BlenderTracking } from './scene-types';
import type { Point } from './tracking';
import { clamp } from './tracking-clamp';

function pointInPolygon(p: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i] as Point;
    const b = polygon[j] as Point;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** Mask value 0..1 at a normalised point: spline polygon with feather
 * falloff (mean feather distance), layers blended in order. Points
 * parented to tracks offset by the track's motion from its first
 * marker. */
export function maskValueAt(
  tracking: BlenderTracking,
  maskId: string,
  frame: number,
  p: Point,
): number {
  const mask = tracking.masks.find((m) => m.id === maskId) ?? tracking.masks[0];
  if (!mask) return 0;
  let value = 0;
  for (const layer of mask.layers) {
    const keyframed = [...layer.keyframes].sort((a, b) => a.frame - b.frame);
    const source = keyframed.filter((k) => k.frame <= frame).pop()?.points ?? layer.points;
    const polygon = source.map((pt) => {
      if (!pt.parentTrackId) return { x: pt.x, y: pt.y };
      const track = tracking.tracks.find((t) => t.id === pt.parentTrackId);
      const first = track?.markers[0];
      const current = track ? markerAt(track, frame) : null;
      if (!first || !current) return { x: pt.x, y: pt.y };
      return { x: pt.x + current.x - first.x, y: pt.y + current.y - first.y };
    });
    if (polygon.length < 3) continue;
    const feather =
      source.reduce((s, pt) => s + Math.hypot(pt.featherX - pt.x, pt.featherY - pt.y), 0) /
      source.length;
    const inside = pointInPolygon(p, polygon);
    let edge = Infinity;
    for (let i = 0; i < polygon.length; i++)
      edge = Math.min(
        edge,
        distanceToSegment(p, polygon[i] as Point, polygon[(i + 1) % polygon.length] as Point),
      );
    let layerValue: number;
    if (feather < 1e-6) layerValue = inside ? 1 : 0;
    else {
      const signed = inside ? edge : -edge;
      layerValue = clamp(0.5 + signed / (2 * feather), 0, 1);
    }
    if (layer.invert) layerValue = 1 - layerValue;
    layerValue *= layer.opacity;
    if (layer.blend === 'merge') value = Math.max(value, layerValue);
    else if (layer.blend === 'add') value = clamp(value + layerValue, 0, 1);
    else if (layer.blend === 'subtract') value = clamp(value - layerValue, 0, 1);
    else value = value * layerValue;
  }
  return value;
}
