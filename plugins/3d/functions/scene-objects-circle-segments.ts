import type { Vec3 } from './scene-types';

export function circleSegments(
  radius: number,
  plane: 'xy' | 'xz' | 'yz',
  segments = 32,
  centre: Vec3 = [0, 0, 0],
): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const b = ((i + 1) / segments) * Math.PI * 2;
    const at = (t: number): Vec3 => {
      const c = Math.cos(t) * radius;
      const s = Math.sin(t) * radius;
      if (plane === 'xy') return [centre[0] + c, centre[1] + s, centre[2]];
      if (plane === 'xz') return [centre[0] + c, centre[1], centre[2] + s];
      return [centre[0], centre[1] + c, centre[2] + s];
    };
    points.push(at(a), at(b));
  }
  return points;
}
