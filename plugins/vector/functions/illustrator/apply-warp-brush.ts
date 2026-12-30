import { densifySubpaths } from './densify-subpaths';
import { mapSubpathPoints } from './map-subpath-points';
import type { Subpath, Vec } from './model';
import { seededRandom } from './seeded-random';
import type { WarpBrushTool } from './warp-brush';

/**
 * Warp tool group + Reshape (parity §14): deform path geometry inside
 * the brush radius with smooth falloff. Drag delta drives warp/reshape;
 * the other tools act radially around the brush centre.
 */
export function applyWarpBrush(
  subpaths: Subpath[],
  centre: Vec,
  radius: number,
  tool: WarpBrushTool,
  strength: number,
  delta: Vec,
  seed = 7,
): Subpath[] {
  // Junk-tolerant: a non-finite centre/delta/strength or a
  // non-positive radius leaves the geometry untouched instead of
  // writing NaN anchors (radius 0 made the centre falloff 0/0).
  if (
    !Number.isFinite(centre.x) ||
    !Number.isFinite(centre.y) ||
    !Number.isFinite(delta.x) ||
    !Number.isFinite(delta.y) ||
    !Number.isFinite(strength) ||
    !Number.isFinite(radius) ||
    radius <= 0
  ) {
    return subpaths;
  }
  const random = seededRandom(seed);
  const jitter = new Map<string, number>();
  return mapSubpathPoints(densifySubpaths(subpaths, Math.max(radius / 6, 2)), (p) => {
    const dx = p.x - centre.x;
    const dy = p.y - centre.y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) return p;
    const falloff = (1 - dist / radius) ** 2 * strength;
    switch (tool) {
      case 'warp':
      case 'reshape':
        return { x: p.x + delta.x * falloff, y: p.y + delta.y * falloff };
      case 'twirl': {
        const angle = falloff * 0.9;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        return { x: centre.x + dx * cos - dy * sin, y: centre.y + dx * sin + dy * cos };
      }
      case 'pucker':
        return { x: p.x - dx * falloff * 0.6, y: p.y - dy * falloff * 0.6 };
      case 'bloat':
        return { x: p.x + dx * falloff * 0.6, y: p.y + dy * falloff * 0.6 };
      case 'scallop':
      case 'crystallize': {
        const key = `${Math.round(p.x)},${Math.round(p.y)}`;
        if (!jitter.has(key)) jitter.set(key, random());
        const wave = Math.sin(Math.atan2(dy, dx) * (tool === 'scallop' ? 9 : 7));
        const amount = falloff * radius * 0.18 * wave * (tool === 'crystallize' ? 1.4 : 1);
        const len = dist || 1;
        return { x: p.x + (dx / len) * amount, y: p.y + (dy / len) * amount };
      }
      case 'wrinkle': {
        const key = `${Math.round(p.x)},${Math.round(p.y)}`;
        if (!jitter.has(key)) jitter.set(key, random());
        const amount = (jitter.get(key) ?? 0.5) - 0.5;
        return {
          x: p.x + amount * radius * 0.3 * falloff,
          y: p.y + amount * radius * 0.3 * falloff,
        };
      }
    }
  });
}
