import type { StrokeStyle, Vec } from './model';

/** Arrowhead polygon at an endpoint, tip on the endpoint, pointing outward. */
export function arrowheadPolygon(
  tip: Vec,
  direction: Vec,
  style: StrokeStyle,
  which: 'start' | 'end',
): Vec[] {
  const kind = which === 'start' ? style.arrowStart : style.arrowEnd;
  if (kind === 'none') return [];
  const len = Math.hypot(direction.x, direction.y) || 1;
  const ux = direction.x / len;
  const uy = direction.y / len;
  const px = -uy;
  const py = ux;
  const size = Math.max(1, style.weight * 3 * (style.arrowScale || 1));
  const base = { x: tip.x - ux * size, y: tip.y - uy * size };
  const half = size / 2;
  if (kind === 'triangle') {
    return [
      tip,
      { x: base.x + px * half, y: base.y + py * half },
      { x: base.x - px * half, y: base.y - py * half },
    ];
  }
  if (kind === 'diamond') {
    const mid = { x: tip.x - ux * half, y: tip.y - uy * half };
    return [
      tip,
      { x: mid.x + px * half, y: mid.y + py * half },
      base,
      { x: mid.x - px * half, y: mid.y - py * half },
    ];
  }
  if (kind === 'bar') {
    const t = Math.max(0.5, style.weight / 2);
    return [
      { x: tip.x + px * half, y: tip.y + py * half },
      { x: tip.x - px * half, y: tip.y - py * half },
      { x: tip.x - ux * t - px * half, y: tip.y - uy * t - py * half },
      { x: tip.x - ux * t + px * half, y: tip.y - uy * t + py * half },
    ];
  }
  // circle
  const centre = { x: tip.x - ux * half, y: tip.y - uy * half };
  return Array.from({ length: 16 }, (_, i) => {
    const angle = (i / 16) * Math.PI * 2;
    return { x: centre.x + Math.cos(angle) * half, y: centre.y + Math.sin(angle) * half };
  });
}
