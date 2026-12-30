import type { Vec3 } from '../scene-types';

export function circlePositions(center: Vec3, radius: number, segments = 24): Vec3[] {
  return Array.from({ length: segments }, (_, index) => {
    const angle = (index / segments) * Math.PI * 2;
    return [center[0] + Math.cos(angle) * radius, center[1] + Math.sin(angle) * radius, center[2]];
  });
}
