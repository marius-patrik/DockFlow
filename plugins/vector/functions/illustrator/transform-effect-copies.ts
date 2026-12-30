import type { EffectBounds } from './effects';
import { mapSubpathPoints } from './map-subpath-points';
import type { LiveEffect, Subpath } from './model';
import { seededRandom } from './seeded-random';

/** Cumulative copy geometries for the Transform live effect. */
export function transformEffectCopies(
  subpaths: Subpath[],
  effect: Extract<LiveEffect, { kind: 'transform' }>,
  bounds: EffectBounds,
): Subpath[][] {
  const rp = effect.referencePoint ?? 4;
  const centre = {
    x: bounds.x + (bounds.width * (rp % 3)) / 2,
    y: bounds.y + (bounds.height * Math.floor(rp / 3)) / 2,
  };
  const random = seededRandom(effect.seed);
  const copies: Subpath[][] = [subpaths];
  let current = subpaths;
  for (let i = 0; i < effect.copies; i++) {
    const jitter = effect.random ? 0.5 + random() : 1;
    const angle = (effect.rotate * jitter * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const sx = (effect.scaleX / 100) * (effect.reflectX ? -1 : 1);
    const sy = (effect.scaleY / 100) * (effect.reflectY ? -1 : 1);
    current = mapSubpathPoints(current, (p) => {
      const dx = (p.x - centre.x) * sx;
      const dy = (p.y - centre.y) * sy;
      return {
        x: centre.x + dx * cos - dy * sin + effect.moveX * jitter,
        y: centre.y + dx * sin + dy * cos + effect.moveY * jitter,
      };
    });
    copies.push(current);
  }
  return copies;
}
