import type { Ring } from '@dockflow/lib/clipper-boolean';
import type { Point } from './zones';

export const circleRing = (centre: Point, radius: number, segments = 24): Ring =>
  Array.from({ length: segments }, (_, i) => {
    const angle = (i / segments) * Math.PI * 2;
    return [centre[0] + radius * Math.cos(angle), centre[1] + radius * Math.sin(angle)] as Point;
  });
