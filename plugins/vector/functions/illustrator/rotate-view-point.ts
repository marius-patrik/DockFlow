import type { Vec } from './model';
import { clamp } from './view-system-clamp';

/** Rotate a screen point around the viewport centre by the view rotation. */
export function rotateViewPoint(point: Vec, centre: Vec, angleDeg: number): Vec {
  const rad = (clamp(angleDeg, -360, 360) * Math.PI) / 180;
  const dx = point.x - centre.x;
  const dy = point.y - centre.y;
  return {
    x: centre.x + dx * Math.cos(rad) - dy * Math.sin(rad),
    y: centre.y + dx * Math.sin(rad) + dy * Math.cos(rad),
  };
}
