import { placedPins, type Schematic } from './schematic';
import type { Point, SnapTarget } from './schematic-wiring';
import { segmentProjection } from './schematic-wiring-segment-projection';

/** Nearest connection target within tolerance, pins first on ties. */
export function snapEndpoint(
  schematic: Schematic,
  point: Point,
  tolerance = 2.54,
): SnapTarget | null {
  const candidates: SnapTarget[] = [];
  const consider = (target: Point, kind: SnapTarget['kind'], label: string) => {
    const distance = Math.hypot(point[0] - target[0], point[1] - target[1]);
    if (distance <= tolerance) candidates.push({ point: target, kind, label, distance });
  };
  for (const placed of schematic.symbols) {
    for (const pin of placedPins(schematic, placed)) {
      consider([pin.x, pin.y], 'pin', `${placed.reference} pin ${pin.number}`);
    }
  }
  for (const wire of schematic.wires) {
    wire.points.forEach((wirePoint, index) => {
      if (index === 0 || index === wire.points.length - 1) {
        consider(
          wirePoint,
          'wire-endpoint',
          wire.kind === 'bus' ? 'Bus endpoint' : 'Wire endpoint',
        );
      }
      if (index > 0) {
        const projection = segmentProjection(point, wire.points[index - 1] as Point, wirePoint);
        if (projection.distance <= tolerance) {
          candidates.push({
            point: projection.point,
            kind: 'wire-segment',
            label: wire.kind === 'bus' ? 'Bus' : 'Wire',
            distance: projection.distance,
          });
        }
      }
    });
  }
  for (const label of schematic.labels)
    consider([label.x, label.y], 'label', `Label ${label.text}`);
  for (const junction of schematic.junctions)
    consider([junction.x, junction.y], 'junction', 'Junction');
  const priority = { pin: 0, junction: 1, label: 2, 'wire-endpoint': 3, 'wire-segment': 4 };
  candidates.sort((a, b) => a.distance - b.distance || priority[a.kind] - priority[b.kind]);
  return candidates[0] ?? null;
}
