import { compileNets, placedPins, type Schematic } from './schematic';
import type { NetAtPoint, Point } from './schematic-wiring';
import { pointOnSegment } from './schematic-wiring-point-on-segment';
import { samePoint } from './schematic-wiring-same-point';

/** Hover readout: the net under a wire, label or pin point. */
export function netAtPoint(schematic: Schematic, point: Point): NetAtPoint | null {
  const nets = compileNets(schematic);
  const wireUuids = schematic.wires
    .filter(
      (wire) =>
        wire.kind !== 'bus' &&
        wire.points.some(
          (wirePoint, index) =>
            index > 0 && pointOnSegment(point, wire.points[index - 1] as Point, wirePoint),
        ),
    )
    .map((wire) => wire.uuid);
  const label = schematic.labels.find((candidate) => samePoint([candidate.x, candidate.y], point));
  const pin = schematic.symbols
    .flatMap((placed) =>
      placedPins(schematic, placed).map((placedPin) => ({ placed, pin: placedPin })),
    )
    .find(({ pin: candidate }) => samePoint([candidate.x, candidate.y], point));
  const net =
    (label && nets.find((candidate) => candidate.labels.includes(label.text))) ||
    (pin &&
      nets.find((candidate) =>
        candidate.pins.some(
          (netPin) => netPin.reference === pin.placed.reference && netPin.pin === pin.pin.number,
        ),
      )) ||
    (wireUuids.length
      ? nets.find((candidate) =>
          schematic.labels.some(
            (candidateLabel) =>
              candidate.labels.includes(candidateLabel.text) &&
              schematic.wires.some(
                (wire) =>
                  wireUuids.includes(wire.uuid) &&
                  wire.points.some(
                    (wirePoint, index) =>
                      index > 0 &&
                      pointOnSegment(
                        [candidateLabel.x, candidateLabel.y],
                        wire.points[index - 1] as Point,
                        wirePoint,
                      ),
                  ),
              ),
          ),
        )
      : undefined);
  if (!net) return null;
  return {
    name: net.name,
    pins: net.pins,
    labels: net.labels,
    wireUuids,
    labelUuids: schematic.labels
      .filter((candidate) => net.labels.includes(candidate.text))
      .map((candidate) => candidate.uuid),
    ...(schematic.netColors[net.name] ? { color: schematic.netColors[net.name] } : {}),
  };
}
