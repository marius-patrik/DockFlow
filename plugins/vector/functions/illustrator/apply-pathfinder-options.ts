import type { PathfinderOptions } from './path-operations';
import type { PathfinderPiece, Ring } from './pathfinder';
import { sanitizeRings } from './sanitize-rings';

function removeCollinear(ring: Ring, epsilon: number): Ring {
  if (ring.length < 4) return ring;
  const kept: Ring = [];
  for (let i = 0; i < ring.length; i++) {
    const prev = ring[(i - 1 + ring.length) % ring.length];
    const point = ring[i];
    const next = ring[(i + 1) % ring.length];
    if (prev === undefined || point === undefined || next === undefined) continue;
    const cross =
      (point[0] - prev[0]) * (next[1] - point[1]) - (point[1] - prev[1]) * (next[0] - point[0]);
    const scale = Math.hypot(next[0] - prev[0], next[1] - prev[1]) || 1;
    if (Math.abs(cross) / scale > epsilon) kept.push(point);
  }
  return kept.length >= 3 ? kept : ring;
}

/**
 * Apply Pathfinder options to boolean pieces. `painted[i]` says
 * whether operand i carries paint for this op (fill for Divide,
 * stroke for Outline); unpainted pieces drop when the option is on.
 */
export function applyPathfinderOptions(
  op: string,
  pieces: PathfinderPiece[],
  options: PathfinderOptions,
  painted: boolean[] = [],
): PathfinderPiece[] {
  const factor = 10 ** options.precision;
  const snap = (value: number) => Math.round(value * factor) / factor;
  const epsilon = 0.5 / factor;
  return pieces.flatMap((piece) => {
    if (
      (op === 'divide' && options.divideRemoveUnpainted && painted[piece.operand] === false) ||
      (op === 'outline' && options.outlineRemoveUnpainted && painted[piece.operand] === false)
    ) {
      return [];
    }
    const rings = sanitizeRings(
      piece.rings.map((ring) => {
        const snapped: Ring = ring.map(([x, y]) => [snap(x), snap(y)]);
        return options.removeRedundantPoints ? removeCollinear(snapped, epsilon) : snapped;
      }),
      epsilon * epsilon,
    );
    return rings.length ? [{ rings, operand: piece.operand }] : [];
  });
}
