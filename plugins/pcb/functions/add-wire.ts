import { newUuid, type Schematic, type Wire } from './schematic';
import type { AddWireResult, Point } from './schematic-wiring';
import { pointOnSegment } from './schematic-wiring-point-on-segment';
import { samePoint } from './schematic-wiring-same-point';

function isInterior(point: Point, a: Point, b: Point): boolean {
  return pointOnSegment(point, a, b) && !samePoint(point, a) && !samePoint(point, b);
}

/**
 * Insert a wire or bus. Endpoints landing in the interior of an
 * existing wire (T-join), and existing endpoints landing in the
 * interior of the new wire, gain junction dots automatically.
 */
export function addWire(
  schematic: Schematic,
  points: Point[],
  options: { kind?: 'wire' | 'bus'; color?: string; width?: number } = {},
): AddWireResult {
  const clean = points.filter(
    (point, index) => index === 0 || !samePoint(point, points[index - 1] as Point),
  );
  if (clean.length < 2) throw new Error('A wire needs at least two distinct points');
  const wire: Wire = {
    uuid: newUuid(),
    points: clean,
    ...(options.kind === 'bus' ? { kind: 'bus' as const } : {}),
    ...(options.color ? { color: options.color } : {}),
    ...(options.width ? { width: options.width } : {}),
  };
  const junctionsAdded: Array<{ x: number; y: number }> = [];
  const hasJunction = (point: Point) =>
    schematic.junctions.some((junction) => samePoint([junction.x, junction.y], point)) ||
    junctionsAdded.some((junction) => samePoint([junction.x, junction.y], point));
  const maybeJunction = (point: Point) => {
    if (!hasJunction(point)) junctionsAdded.push({ x: point[0], y: point[1] });
  };
  if (wire.kind !== 'bus') {
    for (const endpoint of [clean[0] as Point, clean[clean.length - 1] as Point]) {
      for (const existing of schematic.wires) {
        if (existing.kind === 'bus') continue;
        for (let i = 1; i < existing.points.length; i++) {
          if (isInterior(endpoint, existing.points[i - 1] as Point, existing.points[i] as Point)) {
            maybeJunction(endpoint);
          }
        }
      }
    }
    for (const existing of schematic.wires) {
      if (existing.kind === 'bus') continue;
      for (const endpoint of [
        existing.points[0] as Point,
        existing.points[existing.points.length - 1] as Point,
      ]) {
        for (let i = 1; i < clean.length; i++) {
          if (isInterior(endpoint, clean[i - 1] as Point, clean[i] as Point))
            maybeJunction(endpoint);
        }
      }
    }
  }
  return {
    wire,
    junctionsAdded,
    schematic: {
      ...schematic,
      wires: [...schematic.wires, wire],
      junctions: [
        ...schematic.junctions,
        ...junctionsAdded.map((junction) => ({ uuid: newUuid(), ...junction })),
      ],
    },
  };
}
