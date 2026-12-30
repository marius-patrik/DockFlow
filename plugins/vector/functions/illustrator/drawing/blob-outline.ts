import { fitAnchors } from '../fit-anchors';
import type { Subpath, Vec } from '../model';
import { defaultDrawingOptions } from './default-drawing-options';
import type { DrawingOptions } from './drawing-types';
import { normalizeDrawingOptions } from './normalize-drawing-options';
import { simplifyClosedRing } from './simplify-closed-ring';
import { stylusNibFactor } from './stylus-nib-factor';
import type { StylusSample } from './stylus-types';

/**
 * Blob Brush outline: elliptical nib (size/angle/roundness, pressure
 * variation per sample) swept along the stroke into a filled ring.
 */
export function blobOutline(
  points: Vec[],
  options: Partial<DrawingOptions> = {},
  samples: StylusSample[] = [],
): Subpath {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const angle = ((opts.brushAngle + (samples[0]?.rotation ?? 0)) * Math.PI) / 180;
  const left: Vec[] = [];
  const right: Vec[] = [];
  points.forEach((p, i) => {
    const prev = points[Math.max(0, i - 1)] ?? p;
    const next = points[Math.min(points.length - 1, i + 1)] ?? p;
    const dir = Math.atan2(next.y - prev.y, next.x - prev.x);
    const radius = (opts.brushSize / 2) * stylusNibFactor(opts, samples[i]);
    const minor = radius * (opts.brushRoundness / 100);
    // Ellipse radius in the direction perpendicular to travel.
    const rel = dir + Math.PI / 2 - angle;
    const r =
      (radius * Math.max(minor, 0.01)) /
      Math.hypot(minor * Math.cos(rel), radius * Math.sin(rel) || 0.01);
    const nx = Math.cos(dir + Math.PI / 2);
    const ny = Math.sin(dir + Math.PI / 2);
    left.push({ x: p.x + nx * r, y: p.y + ny * r });
    right.push({ x: p.x - nx * r, y: p.y - ny * r });
  });
  const ring = [...left, ...right.reverse()];
  return {
    closed: true,
    anchors: fitAnchors(simplifyClosedRing(ring, 0.5), true),
  };
}
