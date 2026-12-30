import { expandBusMembers, isBusName, type Schematic } from './schematic';
import type { Point } from './schematic-wiring';
import { pointOnSegment } from './schematic-wiring-point-on-segment';

/** Bus members carried by bus geometry under a point. */
export function busMembersAt(schematic: Schematic, point: Point): string[] {
  const members = new Set<string>();
  for (const label of schematic.labels) {
    if (!isBusName(label.text, schematic.busAliases)) continue;
    const onBus = schematic.wires.some(
      (wire) =>
        wire.kind === 'bus' &&
        wire.points.some(
          (wirePoint, index) =>
            index > 0 &&
            pointOnSegment([label.x, label.y], wire.points[index - 1] as Point, wirePoint) &&
            pointOnSegment(point, wire.points[index - 1] as Point, wirePoint),
        ),
    );
    if (onBus) {
      for (const member of expandBusMembers(label.text, schematic.busAliases) ?? []) {
        members.add(member);
      }
    }
  }
  return [...members];
}
