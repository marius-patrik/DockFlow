import { compileNets, placedPins, type Schematic } from './schematic';
import type { Point } from './schematic-wiring';
import { pointOnSegment } from './schematic-wiring-point-on-segment';

/**
 * Assign (or clear) a highlight colour for a net. The assignment is
 * stored per net name and stamped onto the net's wire stroke colour,
 * so the `.kicad_sch` file carries it too. Width applies likewise.
 */
export function assignNetColor(
  schematic: Schematic,
  netName: string,
  color: string | null,
  width?: number,
): Schematic {
  const net = compileNets(schematic).find((candidate) => candidate.name === netName);
  if (!net) throw new Error(`Net not found: ${netName}`);
  const netColors = { ...schematic.netColors };
  if (color) netColors[netName] = color;
  else delete netColors[netName];
  const labelPoints = schematic.labels
    .filter((label) => net.labels.includes(label.text))
    .map((label): Point => [label.x, label.y]);
  const pinPoints: Point[] = [];
  for (const placed of schematic.symbols) {
    for (const pin of placedPins(schematic, placed)) {
      if (
        net.pins.some(
          (netPin) => netPin.reference === placed.reference && netPin.pin === pin.number,
        )
      ) {
        pinPoints.push([pin.x, pin.y]);
      }
    }
  }
  const anchors = [...labelPoints, ...pinPoints];
  const wires = schematic.wires.map((wire) => {
    if (wire.kind === 'bus') return wire;
    const onNet = anchors.some((anchor) =>
      wire.points.some(
        (point, index) =>
          index > 0 && pointOnSegment(anchor, wire.points[index - 1] as Point, point),
      ),
    );
    if (!onNet) return wire;
    const next = { ...wire };
    if (color) next.color = color;
    else delete next.color;
    if (width !== undefined) {
      if (width > 0) next.width = width;
      else delete next.width;
    }
    return next;
  });
  return { ...schematic, netColors, wires };
}
