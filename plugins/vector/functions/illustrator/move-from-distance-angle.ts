import type { Vec } from './model';

/** Move dialog maths: distance + angle (degrees, y-down) to dx/dy. */
export const moveFromDistanceAngle = (distance: number, angleDegrees: number): Vec => ({
  x: distance * Math.cos((angleDegrees * Math.PI) / 180),
  y: distance * Math.sin((angleDegrees * Math.PI) / 180),
});
