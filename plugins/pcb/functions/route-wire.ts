import type { Point, RouteMode } from './schematic-wiring';
import { samePoint } from './schematic-wiring-same-point';

/** Point list for a wire drawn from `from` to `to` in the given mode. */
export function routeWire(from: Point, to: Point, mode: RouteMode): Point[] {
  if (samePoint(from, to)) return [from];
  if (mode === 'free') return [from, to];
  if (mode === 'orthogonal') {
    if (from[0] === to[0] || from[1] === to[1]) return [from, to];
    return [from, [to[0], from[1]], to];
  }
  // 45°: diagonal leg covering the smaller delta, then straight.
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  if (dx === 0 || dy === 0 || Math.abs(dx) === Math.abs(dy)) return [from, to];
  const diagonal = Math.min(Math.abs(dx), Math.abs(dy));
  const mid: Point = [from[0] + Math.sign(dx) * diagonal, from[1] + Math.sign(dy) * diagonal];
  return [from, mid, to];
}
