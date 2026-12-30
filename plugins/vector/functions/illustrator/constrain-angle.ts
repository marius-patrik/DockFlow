import type { Vec } from './model';
import { rad } from './shapes-rad';

/** Shift-constrain a line/arc endpoint to 45° increments (constrain angle). */
export function constrainAngle(start: Vec, end: Vec, baseAngle = 0): Vec {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const step = Math.PI / 4;
  const angle = Math.round((Math.atan2(dy, dx) - rad(baseAngle)) / step) * step + rad(baseAngle);
  return { x: start.x + length * Math.cos(angle), y: start.y + length * Math.sin(angle) };
}
