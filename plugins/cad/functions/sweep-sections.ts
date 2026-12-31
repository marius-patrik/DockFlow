import { samplePolyline } from './sample-polyline';
import type { Vec3 } from './surfaces';
import { add } from './surfaces-add';
import { dot } from './surfaces-dot';
import { scale } from './surfaces-scale';
import { sub } from './surfaces-sub';

/**
 * Section polylines the kernel lofts: profile offsets from its first
 * point, placed at each path point; rails pin the profile end
 * (rail 0) / start (rail 1) by linear blend along the profile.
 */
export function sweepSections(profile: Vec3[], path: Vec3[], rails: Vec3[][]): Vec3[][] {
  if (profile.length < 2 || path.length < 2) return [];
  const origin = profile[0] as Vec3;
  const offsets = profile.map((p) => sub(p, origin));
  const endOffset = offsets[offsets.length - 1] as Vec3;
  const endLen2 = dot(endOffset, endOffset);
  return path.map((station, index) => {
    const t = path.length > 1 ? index / (path.length - 1) : 0;
    const railEnd = rails[0] ? samplePolyline(rails[0], t) : null;
    const railStart = rails[1] ? samplePolyline(rails[1], t) : null;
    return offsets.map((offset) => {
      const s = endLen2 > 1e-12 ? dot(offset, endOffset) / endLen2 : 0;
      let point = add(station, offset);
      if (railEnd) {
        const target = add(station, endOffset);
        point = add(point, scale(sub(railEnd, target), Math.min(1, Math.max(0, s))));
      }
      if (railStart) {
        point = add(point, scale(sub(railStart, station), 1 - Math.min(1, Math.max(0, s))));
      }
      return point;
    });
  });
}
