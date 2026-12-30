import { flattenSubpath, type Subpath, type Vec } from './model';

/** Densify curves/straights so mapped straight edges can bend. */
export function densifySubpaths(subpaths: Subpath[], maxSegment: number): Subpath[] {
  return subpaths.map((sp) => {
    const flat = flattenSubpath(sp, 24);
    const points: Vec[] = [];
    const count = sp.closed ? flat.length : flat.length - 1;
    for (let i = 0; i < count; i++) {
      const a = flat[i];
      const b = flat[(i + 1) % flat.length];
      if (a === undefined || b === undefined) continue;
      points.push(a);
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.min(64, Math.floor(dist / Math.max(maxSegment, 0.5)));
      for (let s = 1; s <= steps; s++) {
        points.push({
          x: a.x + ((b.x - a.x) * s) / (steps + 1),
          y: a.y + ((b.y - a.y) * s) / (steps + 1),
        });
      }
    }
    const lastFlat = flat[flat.length - 1];
    if (!sp.closed && lastFlat) points.push(lastFlat);
    return { closed: sp.closed, anchors: points.map((point) => ({ point })) };
  });
}
